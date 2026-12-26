#!/usr/bin/env node
// Standalone HTML Studio builder for "space-wingnut" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "space-wingnut.html");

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
  title: (evidence.draft === true ? "Draft · " : "") + "The Wingnut That Flips by Itself",
  shortTitle: "Space Wingnut",
  about: "A free wingnut, with no air and nothing touching it",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "space-wingnut",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "thread", label: "Around the hole", defaults: { axisNo: 2, tiltDeg: 1, turns: 1 } },
    { name: "wings", label: "Along the wings", defaults: { axisNo: 0, tiltDeg: 1, turns: 1 } },
    { name: "flat", label: "Like a propeller", defaults: { axisNo: 1, tiltDeg: 1, turns: 1 } },
  ],
  controls: [
    { id: "tiltDeg", label: "Starting wobble", min: 0.1, max: 5, step: 0.1, values: [0.1, 0.2, 0.5, 1, 2, 5], unit: "°" },
    { id: "turns", label: "Turns per second", min: 0.5, max: 3, step: 0.5 },
  ],
  telemetry: [
    { id: "everySec", label: "Flips over", formatSrc: "(s) => s.everySec > 0 ? `every ${s.everySec} s` : 'never'" },
    { id: "flips", label: "Flips in 20 s", formatSrc: "(s) => `${s.flips}`" },
    { id: "mostDeg", label: "Biggest tilt", formatSrc: "(s) => `${s.mostDeg}°`" },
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
