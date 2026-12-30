#!/usr/bin/env node
// Standalone HTML Studio builder for "ddr5-ram" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "ddr5-ram.html");

// A silent request must not pick up a previously generated narration file.
const voicePath = join(HERE, "voice.json");
const evidence = JSON.parse(readFileSync(join(HERE, "evidence.json"), "utf8"));
const muted = process.argv.includes("--no-voice") || (false && !process.argv.includes("--voice"));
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
  title: (evidence.draft === true ? "Draft · " : "") + "Who Answers When Your PC Asks Its RAM?",
  shortTitle: "Computer Memory",
  about: "A 16 GB DDR5-6400 stick with a clock driver, and how it answers eight reads",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "ddr5-ram",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "ddr5", label: "DDR5: two halves", defaults: { rate: 6400, sideA: 4 } },
    { name: "wide", label: "What if: no split", defaults: { rate: 6400, sideA: 4 } },
    { name: "half", label: "Half a stick", defaults: { rate: 6400, sideA: 4 } },
  ],
  controls: [
    { id: "rate", label: "Speed of the stick", min: 4800, max: 9200, step: 400, unit: " MT/s" },
    { id: "sideA", label: "Reads for half A (of 8)", min: 0, max: 8, step: 1, unit: "" },
  ],
  telemetry: [
    { id: "timeText", label: "Time for 8 reads", formatSrc: "(s) => s.timeText" },
    { id: "speedText", label: "Useful speed", formatSrc: "(s) => s.speedText" },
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
