import { Hono, type Context } from "hono";
import { isHtmlPage, MAX_GZIP_BYTES, MAX_HTML_BYTES, pickSubmission, validateModel, type ModelInfo } from "../shared/model.ts";
import type { AppEnv } from "./env.ts";

type Row = { id: number; user_id: string; user_name: string; status: string; info: string; review_message: string; created_at: string };

const COLUMNS = `s.id, s.user_id, u.name AS user_name, s.status, s.info, s.review_message, s.created_at
  FROM submissions s JOIN users u ON u.id = s.user_id`;

const toModel = (row: { id: number; info: string }) => ({
  ...(JSON.parse(row.info) as ModelInfo),
  slug: `c-${row.id}`,
  file: `/api/files/${row.id}`,
  poster: null,
  card: null,
});
const toSubmission = (row: Row) => ({
  id: row.id, by: row.user_name, status: row.status, message: row.review_message, createdAt: row.created_at, model: toModel(row),
});

/** Unpacks the upload and stops early, so a small file cannot expand without limit. */
async function readHtml(gzip: ArrayBuffer): Promise<string | null> {
  const reader = new Response(gzip).body!.pipeThrough(new DecompressionStream("gzip")).getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let html = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return html + decoder.decode();
      size += value.byteLength;
      if (size > MAX_HTML_BYTES) {
        await reader.cancel();
        return null;
      }
      html += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  }
}

type Upload = { form: FormData; info: ModelInfo; gzip: ArrayBuffer };

/** Reads and checks a model sent by the form or by the runner. */
export async function readUpload(c: Context<AppEnv>): Promise<Upload | { error: string; status: 400 | 413 }> {
  if (Number(c.req.header("content-length") ?? Infinity) > MAX_GZIP_BYTES + 100_000) return { error: "The model file is too big.", status: 413 };
  const form = await c.req.formData().catch(() => null);
  const file = form?.get("file") as unknown;
  let info: unknown = null;
  try {
    info = JSON.parse(String(form?.get("info")));
  } catch {}
  const errors = validateModel(info);
  if (form?.get("rights") !== "yes") errors.push("confirm that you may share this model");
  let gzip: ArrayBuffer | null = null;
  if (!(file instanceof Blob) || file.size > MAX_GZIP_BYTES) errors.push("the model file is missing or too big");
  else {
    gzip = await file.arrayBuffer();
    if (!isHtmlPage(await readHtml(gzip))) errors.push("the model must be one HTML file, 10 MB at most");
  }
  if (errors.length || !gzip || !form) return { error: errors.join("; "), status: 400 };
  return { form, info: info as ModelInfo, gzip };
}

export async function storeSubmission(c: Context<AppEnv>, userId: string, { info, gzip }: Upload) {
  const row = await c.env.DB.prepare("INSERT INTO submissions (user_id, info, html_gzip) VALUES (?, ?, ?) RETURNING id")
    .bind(userId, JSON.stringify(pickSubmission(info)), gzip).first<{ id: number }>();
  return row!.id;
}

// Submitted pages are untrusted code. "sandbox" without allow-same-origin gives them
// no access to our cookies or API, even when someone opens the address directly.
const FILE_POLICY = [
  "sandbox allow-scripts",
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval' blob:",
  "worker-src blob:",
  "style-src 'unsafe-inline'",
  "font-src data:",
  "img-src data: blob:",
  "media-src data: blob:",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
].join("; ");

export const submissions = new Hono<AppEnv>()
  .get("/models", async (c) => {
    const { results } = await c.env.DB.prepare("SELECT id, info FROM submissions WHERE status = 'approved' ORDER BY id DESC LIMIT 200")
      .all<{ id: number; info: string }>();
    return c.json(results.map(toModel));
  })

  .get("/files/:id{[0-9]+}", async (c) => {
    const row = await c.env.DB.prepare("SELECT user_id, status, html_gzip FROM submissions WHERE id = ?")
      .bind(Number(c.req.param("id"))).first<{ user_id: string; status: string; html_gzip: number[] }>();
    const user = c.var.user;
    if (!row || (row.status !== "approved" && !user?.admin && row.user_id !== user?.id)) return c.json({ error: "Not found" }, 404);
    const html = await readHtml(new Uint8Array(row.html_gzip).buffer);
    return c.body(html ?? "", 200, {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": FILE_POLICY,
      "x-content-type-options": "nosniff",
      "cache-control": row.status === "approved" ? "public, max-age=300" : "private, no-store",
    });
  })

  .get("/submissions/mine", async (c) => {
    if (!c.var.user) return c.json({ error: "Sign in first." }, 401);
    const { results } = await c.env.DB.prepare(`SELECT ${COLUMNS} WHERE s.user_id = ? ORDER BY s.id DESC LIMIT 50`).bind(c.var.user.id).all<Row>();
    return c.json(results.map(toSubmission));
  })

  .post("/submissions", async (c) => {
    const user = c.var.user;
    if (!user) return c.json({ error: "Sign in first." }, 401);
    if (!(await c.env.WRITE_LIMIT.limit({ key: user.id })).success) return c.json({ error: "Too many requests. Wait a minute." }, 429);
    const upload = await readUpload(c);
    if ("error" in upload) return c.json({ error: upload.error }, upload.status);

    const waiting = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM submissions WHERE user_id = ? AND status = 'pending'").bind(user.id).first<number>("n");
    if ((waiting ?? 0) >= 5) return c.json({ error: "You already have 5 models waiting for review." }, 409);
    return c.json({ id: await storeSubmission(c, user.id, upload) }, 201);
  })

  .delete("/submissions/:id{[0-9]+}", async (c) => {
    if (!c.var.user) return c.json({ error: "Sign in first." }, 401);
    const { meta } = await c.env.DB.prepare("DELETE FROM submissions WHERE id = ? AND user_id = ?").bind(Number(c.req.param("id")), c.var.user.id).run();
    return meta.changes ? c.json({ ok: true }) : c.json({ error: "Not found" }, 404);
  })

  .get("/review", async (c) => {
    if (!c.var.user?.admin) return c.json({ error: "Reviewers only." }, 403);
    const { results } = await c.env.DB.prepare(`SELECT ${COLUMNS} ORDER BY s.status = 'pending' DESC, s.id DESC LIMIT 100`).all<Row>();
    return c.json(results.map(toSubmission));
  })

  .post("/review/:id{[0-9]+}", async (c) => {
    const user = c.var.user;
    if (!user?.admin) return c.json({ error: "Reviewers only." }, 403);
    const body = (await c.req.json().catch(() => ({}))) as { status?: unknown; message?: unknown };
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 1000) : "";
    if (body.status !== "approved" && body.status !== "rejected") return c.json({ error: "Choose approve or reject." }, 400);
    if (body.status === "rejected" && !message) return c.json({ error: "Say what needs to change." }, 400);
    const { meta } = await c.env.DB.prepare("UPDATE submissions SET status = ?, review_message = ?, reviewed_by = ? WHERE id = ?")
      .bind(body.status, message, user.id, Number(c.req.param("id"))).run();
    return meta.changes ? c.json({ ok: true }) : c.json({ error: "Not found" }, 404);
  });
