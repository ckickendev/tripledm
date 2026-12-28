// When Claude finishes a turn: if code changed, runs types and tests. Exit 2 sends the failure back to Claude.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
// Already continuing because of this hook: do not loop.
if (JSON.parse(readFileSync(0, "utf8")).stop_hook_active) process.exit(0);
if (!existsSync(join(root, "node_modules"))) process.exit(0);

const git = spawnSync("git", ["status", "--porcelain", "-uall", "--no-renames"], { cwd: root, encoding: "utf8" });
const changed = (git.stdout ?? "").split("\n").map((line) => line.slice(3)).filter(Boolean);
const failures = [];

function run(command) {
  const r = spawnSync(command, { cwd: root, encoding: "utf8", shell: true, timeout: 60_000 });
  if (r.status !== 0) failures.push(`${command} failed:\n${`${r.stdout}${r.stderr}`.trim().slice(-3000)}`);
}

if (changed.some((f) => /^(src|worker|shared|runner|tests)\/|^public\/models\/.+\.json$|^(vite\.config\.ts|tsconfig\.json|package(-lock)?\.json)$/.test(f))) {
  run("npm run -s typecheck");
  run("npm test --silent");
}
const slugs = new Set(changed.map((f) => /^models-src\/([a-z0-9-]+)\//.exec(f)?.[1]).filter(Boolean));
for (const slug of slugs) {
  const test = `models-src/${slug}/model.test.mjs`;
  if (existsSync(join(root, test))) run(`node --test ${test}`);
}

if (failures.length) {
  console.error(`${failures.join("\n\n")}\n\nFix this if your change caused it. If not, tell the owner.`);
  process.exit(2);
}
