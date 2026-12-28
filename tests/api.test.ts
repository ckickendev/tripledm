// Needs a running dev server: npm run dev. Another address: BASE=http://localhost:4173
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { gzipSync } from "node:zlib";

const BASE = process.env.BASE ?? "http://localhost:5173";
const espresso = JSON.parse(readFileSync(new URL("../public/models/espresso/model.json", import.meta.url), "utf8"));
const PAGE = "<!doctype html><title>t</title><p>hello</p>";

const call = (path: string, { cookie = "", origin = BASE, ...init }: RequestInit & { cookie?: string; origin?: string } = {}) =>
  fetch(BASE + "/api" + path, { ...init, headers: { origin, cookie, ...(typeof init.body === "string" ? { "content-type": "application/json" } : {}) } });
const post = (path: string, body: unknown, cookie = "", origin = BASE) => call(path, { method: "POST", body: JSON.stringify(body), cookie, origin });

async function signIn(name: string) {
  const r = await post("/auth/dev", { name });
  assert.equal(r.status, 200);
  const header = r.headers.get("set-cookie")!;
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Lax/i);
  return header.split(";")[0];
}
const newName = () => "t" + crypto.randomUUID().slice(0, 8);
function form(info: unknown = espresso, file: Uint8Array<ArrayBuffer> = new Uint8Array(gzipSync(PAGE)), rights = "yes") {
  const f = new FormData();
  f.set("info", JSON.stringify(info));
  f.set("rights", rights);
  f.set("file", new Blob([file]), "m.gz");
  return f;
}
const send = (cookie: string, body = form()) => call("/submissions", { method: "POST", body, cookie });

test("a submission stays private until a reviewer approves it", async () => {
  const [author, other, admin] = await Promise.all([signIn(newName()), signIn(newName()), signIn("admin")]);
  const sent = await send(author, form({ ...espresso, evil: "x" }));
  assert.equal(sent.status, 201);
  const { id } = await sent.json();
  const listed = async () => (await (await call("/models")).json()).some((m: { slug: string }) => m.slug === `c-${id}`);

  assert.equal(await listed(), false);
  assert.equal((await call(`/files/${id}`)).status, 404);
  assert.equal((await call(`/files/${id}`, { cookie: other })).status, 404);
  assert.equal((await call(`/files/${id}`, { cookie: author })).status, 200);
  assert.equal((await post(`/guesses/c-${id}`, { guess: "yes" })).status, 404);

  assert.equal((await call("/review", { cookie: author })).status, 403);
  assert.equal((await post(`/review/${id}`, { status: "approved" }, author)).status, 403);
  assert.equal((await post(`/review/${id}`, { status: "approved" })).status, 403);
  assert.equal((await post(`/review/${id}`, { status: "rejected" }, admin)).status, 400);
  assert.equal((await post(`/review/${id}`, { status: "approved" }, admin)).status, 200);

  assert.equal(await listed(), true);
  const file = await call(`/files/${id}`);
  assert.equal(await file.text(), PAGE);
  const policy = file.headers.get("content-security-policy")!;
  assert.match(policy, /sandbox allow-scripts;/);
  assert.doesNotMatch(policy, /allow-same-origin/);
  const mine = await (await call("/submissions/mine", { cookie: author })).json();
  assert.ok(!("evil" in mine[0].model));

  assert.equal((await call(`/submissions/${id}`, { method: "DELETE", cookie: other })).status, 404);
  assert.equal((await call(`/submissions/${id}`, { method: "DELETE", cookie: author })).status, 200);
  assert.equal(await listed(), false);
});

test("bad uploads are refused", async () => {
  const cookie = await signIn(newName());
  assert.equal((await send("")).status, 401);
  assert.equal((await send(cookie, form({ ...espresso, sources: [] }))).status, 400);
  assert.equal((await send(cookie, form(espresso, new TextEncoder().encode("not gzip")))).status, 400);
  assert.equal((await send(cookie, form(espresso, new Uint8Array(gzipSync("just text"))))).status, 400);
  assert.equal((await send(cookie, form(espresso, undefined, "no"))).status, 400);
  const bomb = new Uint8Array(gzipSync("<!doctype html>" + " ".repeat(30_000_000)));
  assert.equal((await send(cookie, form(espresso, bomb))).status, 400);
});

test("other websites and sandboxed models cannot write", async () => {
  for (const origin of ["https://evil.example", "null"]) {
    assert.equal((await post("/guesses/espresso", { guess: "yes" }, "", origin)).status, 403);
  }
});

test("a body that is not an object is refused, not a crash", async () => {
  const admin = await signIn("admin");
  for (const path of ["/guesses/espresso", "/auth/dev", "/requests", "/requests/999999999", "/review/999999999"]) {
    for (const body of [null, 5, "text", []]) assert.equal((await post(path, body, path === "/requests" ? await signIn(newName()) : admin)).status, 400, `${path} ${JSON.stringify(body)}`);
  }
});

test("limits hold when everything is sent at the same time", async () => {
  const [asker, author, admin] = await Promise.all([signIn(newName()), signIn(newName()), signIn("admin")]);
  const count = (list: Response[], status: number) => list.filter((r) => r.status === status).length;

  const asked = await Promise.all(Array.from({ length: 8 }, () => post("/requests", { description: "How does a bicycle stay upright?" }, asker)));
  assert.deepEqual([count(asked, 201), count(asked, 409)], [3, 5]);
  for (const r of asked.filter((r) => r.ok)) {
    assert.equal((await post(`/requests/${(await r.json()).id}`, { status: "rejected", message: "test" }, admin)).status, 200);
  }
  assert.equal((await post("/requests", { description: "How does a bicycle stay upright?" }, asker)).status, 201, "a closed request frees a place");
  const [last] = await (await call("/requests/mine", { cookie: asker })).json();
  await post(`/requests/${last.id}`, { status: "rejected", message: "test" }, admin);

  const sent = await Promise.all(Array.from({ length: 8 }, () => send(author)));
  assert.deepEqual([count(sent, 201), count(sent, 409)], [5, 3]);
  for (const r of sent.filter((r) => r.ok)) await call(`/submissions/${(await r.json()).id}`, { method: "DELETE", cookie: author });
});

test("guesses are counted", async () => {
  const before = await (await call("/guesses/espresso")).json();
  const after = await (await post("/guesses/espresso", { guess: "yes" })).json();
  assert.equal(after.yes, before.yes + 1);
  assert.equal(after.no, before.no);
  assert.equal((await post("/guesses/espresso", { guess: "maybe" })).status, 400);
  assert.equal((await post("/guesses/nothing", { guess: "yes" })).status, 404);
});

test("signing out ends the session", async () => {
  const cookie = await signIn(newName());
  assert.ok((await (await call("/me", { cookie })).json()).user);
  await call("/auth/logout", { method: "POST", cookie });
  assert.equal((await (await call("/me", { cookie })).json()).user, null);
});

test("a failed GitHub sign-in does not create a session", async () => {
  const r = await call("/auth/callback?code=x&state=y", { redirect: "manual" });
  assert.equal(r.status, 302);
  assert.match(r.headers.get("location")!, /signin=failed/);
});

const token = existsSync(new URL("../.dev.vars", import.meta.url)) &&
  /^RUNNER_TOKEN=(.+)$/m.exec(readFileSync(new URL("../.dev.vars", import.meta.url), "utf8"))?.[1].trim();
const run = (path: string, body: unknown, bearer = token) =>
  fetch(`${BASE}/api/runner${path}`, {
    method: "POST", headers: { authorization: `Bearer ${bearer}` },
    body: body instanceof FormData ? body : JSON.stringify(body),
  });

test("a request is built only after approval, and the result waits for review", { skip: !token && "RUNNER_TOKEN is not in .dev.vars" }, async (t) => {
  const [author, other, admin] = await Promise.all([signIn(newName()), signIn(newName()), signIn("admin")]);
  const all = async () => (await (await call("/requests", { cookie: admin })).json()) as { id: number; status: string; message: string; costUsd: number }[];
  if ((await all()).some((r) => r.status === "approved" || r.status === "running")) return t.skip("a real request is in the queue");
  const wish = { description: "How does a bicycle stay upright when it moves?" };

  assert.equal((await post("/requests", wish)).status, 401);
  assert.equal((await post("/requests", { description: "short" }, author)).status, 400);
  assert.equal((await post("/requests", { description: "x".repeat(601) }, author)).status, 400);
  const { id } = await (await post("/requests", wish, author)).json();

  assert.equal((await run("/claim", { visitors: true }, "wrong")).status, 401);
  assert.equal((await (await run("/claim", { visitors: true })).json()).job, null, "not approved yet");
  assert.equal((await call("/requests", { cookie: author })).status, 403);
  assert.equal((await post(`/requests/${id}`, { status: "approved" }, author)).status, 403);
  assert.equal((await post(`/requests/${id}`, { status: "rejected" }, admin)).status, 400);
  assert.equal((await post(`/requests/${id}`, { status: "approved" }, admin)).status, 200);

  assert.equal((await (await run("/claim", { visitors: false })).json()).job, null, "a personal plan may not serve visitors");
  const { job } = await (await run("/claim", { visitors: true })).json();
  assert.deepEqual([job.id, job.attempt, job.description], [id, 1, wish.description]);
  assert.equal((await (await run("/claim", { visitors: true })).json()).job, null, "claimed once");
  assert.equal((await post(`/requests/${id}`, { status: "rejected", message: "no" }, admin)).status, 409);

  assert.equal((await run(`/${id}/1/failed`, { message: "broken", costUsd: 0.5 })).status, 200);
  assert.equal((await post(`/requests/${id}`, { status: "approved" }, admin)).status, 200);
  assert.equal((await (await run("/claim", { visitors: true })).json()).job.attempt, 2);
  assert.equal((await run(`/${id}/1/progress`, { step: "build" })).status, 409, "an old attempt is refused");
  assert.equal((await run(`/${id}/2/progress`, { step: "build" })).status, 200);

  assert.equal((await run(`/${id}/2/done`, form({ ...espresso, sources: [] }))).status, 400);
  const good = form();
  good.set("costUsd", "1.25");
  const done = await run(`/${id}/2/done`, good);
  assert.equal(done.status, 201);
  assert.equal((await run(`/${id}/2/done`, form())).status, 409, "stored once");
  const { submission } = await done.json();
  const row = (await all()).find((r) => r.id === id)!;
  assert.deepEqual([row.status, row.costUsd], ["done", 1.75]);
  assert.equal((await call(`/files/${submission}`)).status, 404, "not public");
  assert.equal((await call(`/files/${submission}`, { cookie: other })).status, 404);
  assert.equal((await call(`/files/${submission}`, { cookie: author })).status, 200);
  assert.equal((await call(`/submissions/${submission}`, { method: "DELETE", cookie: author })).status, 200);
});

test("the way back after sign-in stays on this site", async () => {
  const r = await call("/auth/callback?code=x&state=y", { redirect: "manual", cookie: "after_sign_in=https://evil.example" });
  assert.equal(r.headers.get("location"), "/contribute?signin=failed");
});
