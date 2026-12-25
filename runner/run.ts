// Takes approved requests from the website and builds them, one at a time, in a Docker container.
// Start it with: npm run runner
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";
import type { Job, Step } from "../shared/request.ts";
import { checkOutput } from "./check.ts";
import { BRIEF_SCHEMA, BRIEF_SYSTEM, briefPrompt, buildPrompt, type Brief } from "./prompts.ts";

const env = process.env;
const SITE = env.SITE ?? "http://localhost:5173";
const IMAGE = env.RUNNER_IMAGE ?? "tripledm-runner";
const MODEL = env.MODEL ?? "claude-opus-5-6";
const MAX_USD = Number(env.MAX_USD ?? 10);
const MAX_MINUTES = Number(env.MAX_MINUTES ?? 90);
const JOBS = join(import.meta.dirname, "jobs");

// Anthropic does not allow a Claude plan to serve other people, so visitors' requests need an API key.
const visitors = Boolean(env.ANTHROPIC_API_KEY);
const secret = visitors ? "ANTHROPIC_API_KEY" : "CLAUDE_CODE_OAUTH_TOKEN";

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}
if (!env.RUNNER_TOKEN) stop("RUNNER_TOKEN is missing. See runner/README.md.");
if (!env[secret]) stop("Set ANTHROPIC_API_KEY or CLAUDE_CODE_OAUTH_TOKEN in runner/.env. See runner/README.md.");
if (!(MAX_USD > 0) || !(MAX_MINUTES > 0)) stop("MAX_USD and MAX_MINUTES must be numbers above 0.");
if (spawnSync("docker", ["image", "inspect", IMAGE], { stdio: "ignore" }).status !== 0) {
  stop(`Docker is not running, or the image "${IMAGE}" does not exist. Start Docker, then run: npm run runner:image`);
}

async function call(path: string, body: unknown): Promise<Response> {
  const form = body instanceof FormData;
  return fetch(`${SITE}/api/runner${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.RUNNER_TOKEN}`, ...(form ? {} : { "content-type": "application/json" }) },
    body: form ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
}

type Result = { is_error: boolean; subtype: string; result?: string; total_cost_usd?: number; structured_output?: unknown };
let container = "";
let cost = 0;

/** Runs one agent in a new container and returns its last result. */
async function agent(name: string, prompt: string, flags: string[], minutes: number, out: string | null, onCommand: (command: string) => void) {
  container = name;
  const child = spawn("docker", [
    "run", "--rm", "--interactive", "--init", "--name", name,
    "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--memory", "6g", "--pids-limit", "1024",
    // Keep the agent away from programs on this computer, such as the local website.
    "--add-host", "host.docker.internal:127.0.0.1", "--add-host", "gateway.docker.internal:127.0.0.1",
    "--env", secret, // the name only: Docker reads the value from our environment, so it is not in the command line
    ...(out ? ["--mount", `type=bind,source=${out},target=/job/out`] : []),
    IMAGE, "claude", "-p", "--output-format", "stream-json", "--verbose", "--model", MODEL,
    "--strict-mcp-config", "--no-session-persistence", "--permission-mode", "dontAsk", "--permission-prompts", "none", ...flags,
  ], { stdio: ["pipe", "pipe", "pipe"], env });

  const late = setTimeout(() => spawn("docker", ["kill", name], { stdio: "ignore" }), minutes * 60_000);
  let stderr = "";
  let last: Result | null = null;
  child.stderr.on("data", (d) => { stderr = (stderr + d).slice(-2000); });
  child.stdin.on("error", () => {}); // the container can end before it has read everything
  child.stdin.end(prompt);
  const closed = new Promise<number | null>((resolve, reject) => child.once("error", reject).once("close", resolve));
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      let event;
      try { event = JSON.parse(line); } catch { continue; }
      if (event.type === "result") last = event;
      if (event.type === "assistant") {
        for (const part of event.message?.content ?? []) {
          if (part.type === "tool_use") onCommand(`${part.name} ${part.input?.command ?? part.input?.file_path ?? ""}`);
        }
      }
    }
    const code = await closed;
    cost += last?.total_cost_usd ?? 0;
    if (!last) throw new Error(`The agent stopped without an answer (exit ${code}). ${stderr.trim()}`);
    if (last.is_error) throw new Error(`The agent stopped: ${last.subtype}. ${last.result ?? ""}`);
    return last;
  } finally {
    clearTimeout(late);
    container = "";
  }
}

/** Guesses the step from what the agent runs. It only moves forward. */
function stepOf(command: string): Step | null {
  if (/check-studio|\/job\/out/.test(command)) return "check";
  if (/model\.mjs|scene\.mjs|build\.mjs|model\.test/.test(command)) return "build";
  return null;
}

/** A failure that the visitor may read. Other errors stay in this terminal. */
class Declined extends Error {}

async function build(job: Job) {
  const base = `/${job.id}/${job.attempt}`;
  const name = `tripledm-${job.id}-${job.attempt}`;
  const folder = join(JOBS, `${job.id}-${job.attempt}`);
  const out = join(folder, "out");
  mkdirSync(out, { recursive: true, mode: 0o777 });
  cost = 0;
  const progress = (body: { step?: Step; brief?: string }) =>
    call(`${base}/progress`, body).catch((e) => console.error("  Could not report progress:", e.message));
  const alive = setInterval(() => progress({}), 60_000);

  try {
    console.log(`Request ${job.id} from ${job.by}: ${job.description}`);
    const plan = await agent(`${name}-plan`, briefPrompt(job.description),
      ["--tools", "", "--system-prompt", BRIEF_SYSTEM, "--json-schema", JSON.stringify(BRIEF_SCHEMA), "--max-budget-usd", "1"], 5, null, () => {});
    const brief = plan.structured_output as Brief | undefined;
    if (!brief) throw new Error("The plan is missing.");
    if (brief.decision === "decline") throw new Declined(`This cannot be built: ${brief.reason}`);
    const prompt = buildPrompt(brief);
    writeFileSync(join(folder, "prompt.txt"), prompt);
    console.log(`  Plan: ${brief.title}. ${brief.question}`);
    await progress({ step: "research", brief: prompt });

    const order: Step[] = ["research", "build", "check"];
    let at = 0;
    const tools = "Bash,Read,Write,Edit,Skill,WebSearch,WebFetch"; // no Agent: reviewers would multiply the cost
    await agent(name, prompt, ["--tools", tools, "--allowedTools", tools, "--max-budget-usd", String(Math.max(MAX_USD - cost, 0.01))], MAX_MINUTES, out, (command) => {
      const next = order.indexOf(stepOf(command) ?? "research");
      if (next > at) {
        at = next;
        console.log(`  Step: ${order[at]}`);
        progress({ step: order[at] });
      }
    });

    await progress({ step: "save" });
    const { info, gzip } = checkOutput(out, {
      author: `Claude, asked by ${job.by}`,
      license: "MIT",
      reviewNote: "An AI agent built this model from a visitor’s description. It ran its own automatic checks. No second AI and no human expert has reviewed the facts.",
    });
    const form = new FormData();
    form.set("info", JSON.stringify(info));
    form.set("rights", "yes");
    form.set("costUsd", String(cost));
    form.set("file", new Blob([gzip]), "model.html.gz");
    const answer = await call(`${base}/done`, form);
    if (!answer.ok) throw new Error(`The website refused the model: ${await answer.text()}`);
    console.log(`  Done. Estimated cost: $${cost.toFixed(2)}. It is waiting on the Review page.`);
  } catch (error) {
    console.error("  Failed:", error instanceof Error ? error.message : error);
    const message = error instanceof Declined ? error.message : "The agent could not finish this model.";
    await call(`${base}/failed`, { message, costUsd: cost }).catch((e) => console.error("  Could not report the failure:", e.message));
  } finally {
    clearInterval(alive);
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    if (container) spawnSync("docker", ["kill", container], { stdio: "ignore" });
    process.exit(130);
  });
}

console.log(`Waiting for approved requests from ${SITE}. Limit: about $${MAX_USD} each. Press Ctrl+C to stop.`);
console.log(visitors ? "Using the API key. Visitors' requests are included." : "Using your own Claude plan. Only the owner's own requests are built.");
for (;;) {
  try {
    const answer = await call("/claim", { visitors });
    if (answer.status === 401 || answer.status === 503) stop(`The website refused the runner: ${await answer.text()}`);
    const { job } = (await answer.json()) as { job: Job | null };
    if (job) await build(job);
    else if (env.ONCE) break;
    else await sleep(5_000);
  } catch (error) {
    console.error("Cannot reach the website:", error instanceof Error ? error.message : error);
    await sleep(15_000);
  }
}
