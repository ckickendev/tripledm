import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppEnv, User } from "./env.ts";

const SESSION_DAYS = 30;
const SESSION = "session";
const STATE = "oauth_state";
const NEXT = "after_sign_in";
/** Only our own pages, so the sign-in link cannot send people to another website. */
const nextPage = (v: string | undefined) => (v === "/create" ? "/create" : "/contribute");

const isLocal = (c: Context<AppEnv>) => ["localhost", "127.0.0.1"].includes(new URL(c.req.url).hostname);
const devLogin = (c: Context<AppEnv>) => c.env.DEV_LOGIN === "true" && isLocal(c);
const cookieOptions = (c: Context<AppEnv>) =>
  ({ httpOnly: true, sameSite: "Lax", path: "/", secure: !isLocal(c) }) as const;

export const adminIds = (c: Context<AppEnv>) => (c.env.ADMIN_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

const randomToken = () => crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");

async function hash(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function currentUser(c: Context<AppEnv>): Promise<User | null> {
  const token = getCookie(c, SESSION);
  if (!token) return null;
  const row = await c.env.DB.prepare(
    "SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?",
  ).bind(await hash(token), Date.now()).first<{ id: string; name: string }>();
  if (!row) return null;
  if (row.id.startsWith("dev:") && !devLogin(c)) return null;
  return { ...row, admin: adminIds(c).includes(row.id) };
}

async function signIn(c: Context<AppEnv>, id: string, name: string) {
  const token = randomToken();
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO users (id, name) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name").bind(id, name),
    c.env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(Date.now()),
    c.env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
      .bind(await hash(token), id, Date.now() + SESSION_DAYS * 86_400_000),
  ]);
  setCookie(c, SESSION, token, { ...cookieOptions(c), maxAge: SESSION_DAYS * 86_400 });
}

export const auth = new Hono<AppEnv>()
  .get("/me", (c) =>
    c.json({ user: c.var.user, github: Boolean(c.env.GITHUB_CLIENT_ID && c.env.GITHUB_CLIENT_SECRET), dev: devLogin(c) }))

  .get("/auth/github", (c) => {
    if (!c.env.GITHUB_CLIENT_ID) return c.json({ error: "GitHub sign-in is not set up." }, 503);
    const state = randomToken();
    setCookie(c, STATE, state, { ...cookieOptions(c), maxAge: 600 });
    setCookie(c, NEXT, nextPage(c.req.query("next")), { ...cookieOptions(c), maxAge: 600 });
    const url = new URL("https://github.com/login/oauth/authorize");
    // No scope: we only learn the public profile.
    url.search = new URLSearchParams({
      client_id: c.env.GITHUB_CLIENT_ID,
      redirect_uri: new URL("/api/auth/callback", c.req.url).href,
      state,
    }).toString();
    return c.redirect(url.href);
  })

  .get("/auth/callback", async (c) => {
    const expected = getCookie(c, STATE);
    const next = nextPage(getCookie(c, NEXT));
    deleteCookie(c, STATE, { path: "/" });
    deleteCookie(c, NEXT, { path: "/" });
    const { code, state } = c.req.query();
    if (!code || !expected || state !== expected) return c.redirect(`${next}?signin=failed`);
    const answer = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ client_id: c.env.GITHUB_CLIENT_ID, client_secret: c.env.GITHUB_CLIENT_SECRET, code }),
    });
    const { access_token } = (await answer.json().catch(() => ({}))) as { access_token?: string };
    if (!access_token) return c.redirect(`${next}?signin=failed`);
    const profile = await fetch("https://api.github.com/user", {
      headers: { authorization: `Bearer ${access_token}`, accept: "application/vnd.github+json", "user-agent": "tripledm" },
    });
    if (!profile.ok) return c.redirect(`${next}?signin=failed`);
    const { id, login } = (await profile.json()) as { id: number; login: string };
    // The number never changes. A login name can be renamed and taken by someone else.
    await signIn(c, `github:${id}`, login);
    return c.redirect(next);
  })

  .post("/auth/dev", async (c) => {
    if (!devLogin(c)) return c.json({ error: "Not found" }, 404);
    const { name } = (await c.req.json().catch(() => ({}))) as { name?: unknown };
    if (typeof name !== "string" || !/^[a-z0-9-]{1,39}$/i.test(name)) {
      return c.json({ error: "Use letters, numbers and hyphens." }, 400);
    }
    await signIn(c, `dev:${name.toLowerCase()}`, name);
    return c.json({ ok: true });
  })

  .post("/auth/logout", async (c) => {
    const token = getCookie(c, SESSION);
    if (token) await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await hash(token)).run();
    deleteCookie(c, SESSION, { path: "/" });
    return c.json({ ok: true });
  });
