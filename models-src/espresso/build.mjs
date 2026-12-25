#!/usr/bin/env node
// Standalone HTML Studio builder for "espresso-machine" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "espresso-machine.html");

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
  title: (evidence.draft === true ? "Draft · " : "") + "How an Espresso Machine Works",
  about: "Cutaway heat-exchanger machine with a live coffee bed",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "espresso-machine",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "reference", label: "Reference grind", defaults: { grindPct: 100, pressureBar: 9 } },
    { name: "finer", label: "Finer grind", defaults: { grindPct: 70, pressureBar: 9 } },
  ],
  controls: [
    { id: "pressureBar", label: "Pressure", min: 1, max: 12, step: 1, unit: " bar" },
    { id: "grindPct", label: "Grind size", min: 65, max: 135, step: 5, unit: "%" },
  ],
  telemetry: [
    { id: "pressureBar", label: "Pressure", formatSrc: "(s) => `${s.pressureBar} bar`" },
    { id: "flowGps", label: "Settled flow", formatSrc: "(s) => `${s.flowGps.toFixed(2)} g/s`" },
    { id: "cupGrams", label: "Cup, 20 s", formatSrc: "(s) => `${s.cupGrams.toFixed(1)} g`" },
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
