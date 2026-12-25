import { Hono } from "hono";
import { auth, currentUser } from "./auth.ts";
import type { AppEnv } from "./env.ts";
import { guesses } from "./guesses.ts";
import { requests, runner } from "./requests.ts";
import { submissions } from "./submissions.ts";

const app = new Hono<AppEnv>().basePath("/api");

// Before the origin check: the runner is a program, not a page, and has its own token.
app.route("/runner", runner);

app.use(async (c, next) => {
  // Other websites, and sandboxed models (origin "null"), may not change anything here.
  if (!["GET", "HEAD"].includes(c.req.method) && c.req.header("origin") !== new URL(c.req.url).origin) {
    return c.json({ error: "Wrong origin." }, 403);
  }
  c.set("user", await currentUser(c));
  await next();
});
app.route("/", auth).route("/", guesses).route("/", submissions).route("/", requests);
app.notFound((c) => c.json({ error: "Not found" }, 404));
app.onError((error, c) => {
  console.error(error);
  return c.json({ error: "Something went wrong." }, 500);
});

export default app;
