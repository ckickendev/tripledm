#!/usr/bin/env node
// Standalone HTML Studio builder for "ddr4-ram" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "ddr4-ram.html");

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
  title: (evidence.draft === true ? "Draft · " : "") + "The RAM Stick That Is Slower Than Its Label",
  shortTitle: "Inside Memory",
  about: "Cutaway of an 8 GB DDR4-3200 stick, its 16 banks and its 1T1C cell",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "ddr4-ram",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "ddr4", label: "DDR4 (2 edges, 8 chips)", defaults: { busClock: 1600 } },
    { name: "sdr", label: "One clock edge (SDR)", defaults: { busClock: 1600 } },
    { name: "onechip", label: "One chip only (8-bit)", defaults: { busClock: 1600 } },
  ],
  controls: [
    { id: "busClock", label: "Bus clock", min: 800, max: 1600, step: 100, unit: " MHz" },
  ],
  telemetry: [
    { id: "transferRate", label: "Pin rate", formatSrc: "(s) => `${s.transferRate} MT/s`" },
    { id: "coreClock", label: "Cell core", formatSrc: "(s) => `${s.coreClock} MHz`" },
    { id: "bandwidthGBs", label: "Bandwidth", formatSrc: "(s) => `${s.bandwidthGBs.toFixed(1)} GB/s`" },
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
