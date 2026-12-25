// Checks a finished model. The agent runs it inside the container, and the runner runs it again outside.
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { isHtmlPage, MAX_GZIP_BYTES, MAX_HTML_BYTES, validateModel, type ModelInfo } from "../shared/model.ts";

/** Fields that the runner fills in, so the agent cannot claim an author, a licence or a review. */
export type Fixed = Pick<ModelInfo, "author" | "license" | "reviewNote">;

function read(folder: string, name: string, max: number) {
  const path = join(folder, name);
  // lstat: a link could point at a file outside the container.
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat?.isFile()) throw new Error(`${name} is missing or is not a normal file`);
  if (stat.size > max) throw new Error(`${name} is over ${max} bytes`);
  return readFileSync(path);
}

export function checkOutput(folder: string, fixed: Fixed) {
  const html = read(folder, "model.html", MAX_HTML_BYTES);
  const info = { ...JSON.parse(read(folder, "info.json", 100_000).toString("utf8")), ...fixed };
  const errors = validateModel(info);
  if (!isHtmlPage(html.toString("utf8"))) errors.push("model.html must be one HTML page");
  const gzip = gzipSync(html, { level: 9 });
  if (gzip.byteLength > MAX_GZIP_BYTES) errors.push(`model.html is ${gzip.byteLength} bytes after gzip, the limit is ${MAX_GZIP_BYTES}`);
  if (errors.length) throw new Error(errors.join("; "));
  return { info: info as ModelInfo, gzip: new Uint8Array(gzip) };
}

if (import.meta.main) {
  try {
    checkOutput(process.argv[2] ?? "/job/out", { author: "Runner", license: "MIT", reviewNote: "Draft" });
    console.log("The output follows the rules.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
