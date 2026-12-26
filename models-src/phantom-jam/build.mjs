#!/usr/bin/env node
// Standalone HTML Studio builder for "phantom-jam" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "phantom-jam.html");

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
  title: (evidence.draft === true ? "Draft · " : "") + "The Phantom Traffic Jam",
  shortTitle: "Phantom Jam",
  about: "A ring road with no crash, no lights and no narrow part",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "phantom-jam",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "tested", label: "Drivers as in the test", defaults: { tested: 1, cars: 30, nudgeCm: 50 } },
    { name: "quick", label: "What if: quicker drivers", defaults: { tested: 0, cars: 30, nudgeCm: 50 } },
  ],
  controls: [
    { id: "cars", label: "Cars on the ring", min: 10, max: 40, step: 1, unit: " cars" },
    { id: "nudgeCm", label: "One car out of place by", values: [10, 50, 100], unit: " cm" },
  ],
  telemetry: [
    { id: "jamText", label: "First car stops", formatSrc: "(s) => s.jamText" },
    { id: "slowKmh", label: "Slowest, last minute", formatSrc: "(s) => `${s.slowKmh} km/h`" },
    { id: "fastKmh", label: "Fastest, last minute", formatSrc: "(s) => `${s.fastKmh} km/h`" },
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
