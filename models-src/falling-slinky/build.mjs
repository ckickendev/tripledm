#!/usr/bin/env node
// Standalone HTML Studio builder for "falling-slinky" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "falling-slinky.html");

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
  title: (evidence.draft === true ? "Draft · " : "") + "The Slinky That Forgets to Fall",
  shortTitle: "Falling Slinky",
  about: "Two measured Slinkies, let go at the top in slow motion",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "falling-slinky",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "metal", label: "Metal Slinky", defaults: { metal: 1, stiffPct: 100, slowBy: 20 } },
    { name: "plastic", label: "Plastic Slinky", defaults: { metal: 0, stiffPct: 100, slowBy: 20 } },
  ],
  controls: [
    { id: "stiffPct", label: "Stiffness", min: 70, max: 300, step: 10, unit: "%" },
    { id: "slowBy", label: "Slow motion", min: 1, max: 40, step: 1, values: [1, 5, 10, 20, 40], unit: "×" },
  ],
  telemetry: [
    { id: "waitSec", label: "Bottom waits", formatSrc: "(s) => `${s.waitSec} s`" },
    { id: "ballCm", label: "Ball falls meanwhile", formatSrc: "(s) => `${s.ballCm} cm`" },
    { id: "lengthCm", label: "Hanging length", formatSrc: "(s) => `${s.lengthCm} cm`" },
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
