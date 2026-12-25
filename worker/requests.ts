import { Hono, type Context } from "hono";
import { isStep, MAX_DESCRIPTION, MIN_DESCRIPTION, type Job, type ModelRequest } from "../shared/request.ts";
import { adminIds } from "./auth.ts";
import type { AppEnv } from "./env.ts";
import { readUpload, storeSubmission } from "./submissions.ts";

const COLUMNS = `r.id, u.name AS "by", r.description, r.status, r.step, r.message, r.brief, r.cost_usd AS costUsd,
  r.submission_id AS submissionId, r.created_at AS createdAt FROM requests r JOIN users u ON u.id = r.user_id`;
const LOST_AFTER = 10 * 60_000;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const json = async (c: Context<AppEnv>) => (await c.req.json().catch(() => ({}))) as Record<string, unknown>;

/** A runner that stopped must not leave its request "running" for ever. It is not retried by itself, because each try costs money. */
const markLost = (c: Context<AppEnv>) =>
  c.env.DB.prepare("UPDATE requests SET status = 'failed', step = '', message = 'The build stopped before it finished.' WHERE status = 'running' AND seen_at < ?")
    .bind(Date.now() - LOST_AFTER).run();

export const requests = new Hono<AppEnv>()
  .post("/requests", async (c) => {
    const user = c.var.user;
    if (!user) return c.json({ error: "Sign in first." }, 401);
    if (!(await c.env.WRITE_LIMIT.limit({ key: user.id })).success) return c.json({ error: "Too many requests. Wait a minute." }, 429);
    const { description } = await json(c);
    const wish = typeof description === "string" ? description.trim() : "";
    if (wish.length < MIN_DESCRIPTION || wish.length > MAX_DESCRIPTION) {
      return c.json({ error: `Describe the model in ${MIN_DESCRIPTION} to ${MAX_DESCRIPTION} characters.` }, 400);
    }
    const open = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM requests WHERE user_id = ? AND status IN ('waiting', 'approved', 'running')")
      .bind(user.id).first<number>("n");
    if ((open ?? 0) >= 3) return c.json({ error: "You already have 3 open requests." }, 409);
    // The owner's own request needs no second click.
    const row = await c.env.DB.prepare("INSERT INTO requests (user_id, description, status) VALUES (?, ?, ?) RETURNING id")
      .bind(user.id, wish, user.admin ? "approved" : "waiting").first<{ id: number }>();
    return c.json({ id: row!.id }, 201);
  })

  .get("/requests/mine", async (c) => {
    if (!c.var.user) return c.json({ error: "Sign in first." }, 401);
    await markLost(c);
    const { results } = await c.env.DB.prepare(`SELECT ${COLUMNS} WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 20`).bind(c.var.user.id).all<ModelRequest>();
    return c.json(results);
  })

  .get("/requests", async (c) => {
    if (!c.var.user?.admin) return c.json({ error: "Reviewers only." }, 403);
    await markLost(c);
    const { results } = await c.env.DB.prepare(`SELECT ${COLUMNS} ORDER BY r.status = 'waiting' DESC, r.id DESC LIMIT 50`).all<ModelRequest>();
    return c.json(results);
  })

  .post("/requests/:id{[0-9]+}", async (c) => {
    if (!c.var.user?.admin) return c.json({ error: "Reviewers only." }, 403);
    const body = await json(c);
    const message = text(body.message, 500);
    if (body.status !== "approved" && body.status !== "rejected") return c.json({ error: "Choose approve or reject." }, 400);
    if (body.status === "rejected" && !message) return c.json({ error: "Say why." }, 400);
    const { meta } = await c.env.DB.prepare("UPDATE requests SET status = ?, message = ? WHERE id = ? AND status IN ('waiting', 'approved', 'failed', 'rejected')")
      .bind(body.status, message, Number(c.req.param("id"))).run();
    return meta.changes ? c.json({ ok: true }) : c.json({ error: "This request is already running or finished." }, 409);
  });

const sha256 = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function same(a: string, b: string) {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  return x.reduce((diff, byte, i) => diff | (byte ^ y[i]), 0) === 0;
}

/** For runner/run.ts only. It signs in with RUNNER_TOKEN and never uses cookies. */
export const runner = new Hono<AppEnv>()
  .use(async (c, next) => {
    const secret = c.env.RUNNER_TOKEN ?? "";
    if (secret.length < 32) return c.json({ error: "RUNNER_TOKEN is not set up." }, 503);
    if (!(await same(c.req.header("authorization") ?? "", `Bearer ${secret}`))) return c.json({ error: "Wrong runner token." }, 401);
    await next();
  })

  .post("/claim", async (c) => {
    await markLost(c);
    // Without an API key, the runner uses the owner's own Claude plan. That plan may not serve other people.
    const { visitors } = await json(c);
    const admins = adminIds(c);
    const mine = visitors === true ? "" : `AND user_id IN (${admins.map(() => "?").join(",") || "NULL"})`;
    const row = await c.env.DB.prepare(`UPDATE requests SET status = 'running', step = 'brief', message = '', attempt = attempt + 1, seen_at = ?
      WHERE id = (SELECT id FROM requests WHERE status = 'approved' ${mine} ORDER BY id LIMIT 1) AND status = 'approved'
      RETURNING id, attempt, description, (SELECT name FROM users WHERE id = user_id) AS "by"`)
      .bind(Date.now(), ...(mine ? admins : [])).first<Job>();
    return c.json({ job: row ?? null });
  })

  .post("/:id{[0-9]+}/:attempt{[0-9]+}/progress", async (c) => {
    const body = await json(c);
    const { meta } = await c.env.DB.prepare(`UPDATE requests SET seen_at = ?, step = COALESCE(?, step), brief = COALESCE(?, brief)
      WHERE id = ? AND attempt = ? AND status = 'running'`)
      .bind(Date.now(), isStep(body.step) ? body.step : null, text(body.brief, 8000) || null, Number(c.req.param("id")), Number(c.req.param("attempt"))).run();
    return meta.changes ? c.json({ ok: true }) : c.json({ error: "This attempt is over." }, 409);
  })

  .post("/:id{[0-9]+}/:attempt{[0-9]+}/failed", async (c) => {
    const body = await json(c);
    const cost = typeof body.costUsd === "number" && body.costUsd >= 0 ? body.costUsd : 0;
    const { meta } = await c.env.DB.prepare(`UPDATE requests SET status = 'failed', step = '', message = ?, cost_usd = COALESCE(cost_usd, 0) + ?
      WHERE id = ? AND attempt = ? AND status = 'running'`)
      .bind(text(body.message, 500) || "The build failed.", cost, Number(c.req.param("id")), Number(c.req.param("attempt"))).run();
    return meta.changes ? c.json({ ok: true }) : c.json({ error: "This attempt is over." }, 409);
  })

  .post("/:id{[0-9]+}/:attempt{[0-9]+}/done", async (c) => {
    const [id, attempt] = [Number(c.req.param("id")), Number(c.req.param("attempt"))];
    const upload = await readUpload(c);
    if ("error" in upload) return c.json({ error: upload.error }, upload.status);
    const cost = Math.max(0, Number(upload.form.get("costUsd")) || 0);
    // Closing the request first means a repeated call cannot store the model twice.
    const row = await c.env.DB.prepare(`UPDATE requests SET status = 'done', step = '', cost_usd = COALESCE(cost_usd, 0) + ?
      WHERE id = ? AND attempt = ? AND status = 'running' RETURNING user_id`).bind(cost, id, attempt).first<{ user_id: string }>();
    if (!row) return c.json({ error: "This attempt is over." }, 409);
    try {
      const submission = await storeSubmission(c, row.user_id, upload);
      await c.env.DB.prepare("UPDATE requests SET submission_id = ? WHERE id = ?").bind(submission, id).run();
      return c.json({ submission }, 201);
    } catch (error) {
      await c.env.DB.prepare("UPDATE requests SET status = 'failed', message = 'The finished model could not be saved.' WHERE id = ?").bind(id).run();
      throw error;
    }
  });
