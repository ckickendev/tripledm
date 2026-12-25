// Finds the Visualize skill, which holds the 3D engine and the page builder.
// Set VISUALIZE_DIR if it is not in the usual Claude Code skills folder.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const VISUALIZE_DIR = resolve(process.env.VISUALIZE_DIR ?? join(homedir(), ".claude", "skills", "visualize"));
if (!existsSync(join(VISUALIZE_DIR, "package.json"))) {
  throw new Error(`Visualize was not found in ${VISUALIZE_DIR}. Install it, or set VISUALIZE_DIR.`);
}

export const fromVisualize = (path) => import(pathToFileURL(join(VISUALIZE_DIR, path)).href);
