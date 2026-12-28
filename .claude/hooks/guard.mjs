// Before Edit or Write: blocks files that must not be changed by hand. Exit 2 blocks and tells Claude why.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const input = JSON.parse(readFileSync(0, "utf8"));
const target = input.tool_input?.file_path;
if (!target) process.exit(0);
const file = relative(root, resolve(input.cwd ?? root, target)).replaceAll("\\", "/");

function block(reason) {
  console.error(`${file}: ${reason}`);
  process.exit(2);
}

if (/^(dist|\.wrangler)\//i.test(file)) block("this is generated. Change the source and build again.");

const slug = /^public\/models\/([^/]+)\/model\.html$/i.exec(file)?.[1];
if (slug && existsSync(join(root, "models-src", slug))) {
  block(`this is built from models-src/${slug}/. Edit that, then use /rebuild-model ${slug}.`);
}

if (/^migrations\/.+\.sql$/i.test(file)) {
  const committed = spawnSync("git", ["cat-file", "-e", `HEAD:${file}`], { cwd: root, stdio: "ignore" }).status === 0;
  if (committed) block("this migration is committed and may already be applied. Add a new numbered file.");
}
