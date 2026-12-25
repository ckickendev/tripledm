import { Hono, type Context } from "hono";
import repoModels from "virtual:repo-models";
import type { AppEnv } from "./env.ts";

async function modelExists(c: Context<AppEnv>, slug: string) {
  if (repoModels.some((m) => m.slug === slug)) return true;
  const id = /^c-(\d{1,9})$/.exec(slug)?.[1];
  return Boolean(id && (await c.env.DB.prepare("SELECT 1 AS x FROM submissions WHERE id = ? AND status = 'approved'").bind(Number(id)).first()));
}

const totals = async (c: Context<AppEnv>, slug: string) =>
  (await c.env.DB.prepare("SELECT yes, no FROM guesses WHERE slug = ?").bind(slug).first<{ yes: number; no: number }>()) ?? { yes: 0, no: 0 };

export const guesses = new Hono<AppEnv>()
  .get("/guesses/:slug", async (c) => c.json(await totals(c, c.req.param("slug"))))
  .post("/guesses/:slug", async (c) => {
    // The address is only a short-lived rate-limit key. It is never stored.
    const key = c.req.header("cf-connecting-ip") ?? "local";
    if (!(await c.env.GUESS_LIMIT.limit({ key })).success) return c.json({ error: "Too many requests." }, 429);
    const slug = c.req.param("slug");
    const { guess } = (await c.req.json().catch(() => ({}))) as { guess?: unknown };
    if (guess !== "yes" && guess !== "no") return c.json({ error: "Guess yes or no." }, 400);
    if (!(await modelExists(c, slug))) return c.json({ error: "Not found" }, 404);
    await c.env.DB.prepare(`INSERT INTO guesses (slug, ${guess}) VALUES (?, 1) ON CONFLICT (slug) DO UPDATE SET ${guess} = ${guess} + 1`).bind(slug).run();
    return c.json(await totals(c, slug));
  });
