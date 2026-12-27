#!/usr/bin/env node
// Standalone HTML Studio builder for "stacked-balls" (3D Physical CAD Studio).
//
//   node build.mjs [--out <page.html>] [--mode interactive|studio] [--voice|--no-voice]
//
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { VISUALIZE_DIR, fromVisualize } from "../visualize.mjs";
import { STEPS } from "./steps.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const { studioPage } = await fromVisualize("src/studio/director.mjs");
const { buildMode } = await fromVisualize("scripts/lib/presentation.mjs");
const REPO_ROOT = VISUALIZE_DIR;
const { buildSync } = createRequire(join(VISUALIZE_DIR, "package.json"))("esbuild");

const outArg = process.argv.indexOf("--out");
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "stacked-balls.html");

// A silent request must not pick up a previously generated narration file.
const voicePath = join(HERE, "voice.json");
const evidence = JSON.parse(readFileSync(join(HERE, "evidence.json"), "utf8"));
const muted = process.argv.includes("--no-voice") || !process.argv.includes("--voice");
const VOICE = !muted && existsSync(voicePath) ? JSON.parse(readFileSync(voicePath, "utf8")) : null;

const modelSrc = readFileSync(join(HERE, "model.mjs"), "utf8");

const bundleRes = buildSync({
  entryPoints: [join(HERE, "scene.mjs")],
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  target: ["es2022"],
  minify: true,
  alias: { "visualize-engine": join(VISUALIZE_DIR, "src/studio/engine-a.ts") },
  nodePaths: [join(REPO_ROOT, "node_modules")],
});
const engineBundle = bundleRes.outputFiles[0].text;

const html = studioPage({
  title: (evidence.draft === true ? "Draft · " : "") + "The Little Ball That Beats Its Own Drop",
  shortTitle: "Stacked Balls",
  about: "Two balls, dropped together from one meter",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "stacked-balls",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "stack", label: "On top of the big ball", defaults: { stacked: 1, heavy: 10, bounce: 75 } },
    { name: "alone", label: "Small ball alone", defaults: { stacked: 0, heavy: 10, bounce: 75 } },
  ],
  controls: [
    { id: "heavy", label: "Big ball is heavier by", values: [1, 2, 3, 5, 10, 20, 50, 100], unit: " x" },
    { id: "bounce", label: "Bounciness", min: 50, max: 100, step: 5, unit: " %" },
  ],
  telemetry: [
    { id: "topText", label: "Small ball reaches", formatSrc: "(s) => s.topText" },
    { id: "bigText", label: "Big ball after the hit", formatSrc: "(s) => s.bigText" },
  ],
  evidence: evidence.draft === true ? null : evidence,
  steps: STEPS,
  voice: VOICE,
  modelSrc,
  engineBundle,
});

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`Built ${out} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
