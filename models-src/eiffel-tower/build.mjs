#!/usr/bin/env node
// Standalone HTML Studio builder for "eiffel-tower" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "eiffel-tower.html");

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
title: (evidence.draft === true ? "Draft · " : "") + "The Iron Tower Lighter Than the Air Around It",
  shortTitle: "Eiffel Tower",
  about: "The Eiffel Tower, the air around it and the heat of the sun",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "eiffel-tower",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "tube", label: "Round tube", defaults: { temp: 10, sun: 0 } },
    { name: "box", label: "Square box", defaults: { temp: 10, sun: 0 } },
    { name: "sun", label: "Sun on one side", defaults: { temp: 10, sun: 0 } },
  ],
  controls: [
    { id: "temp", label: "Air temperature", min: -10, max: 40, step: 5, unit: " °C" },
    { id: "sun", label: "Sunny side is warmer by", min: 0, max: 20, step: 1, unit: " °C" },
  ],
  telemetry: [
    { id: "volumeText", label: "Space inside", formatSrc: "(s) => s.volumeText" },
    { id: "leanText", label: "Top moves by", formatSrc: "(s) => s.leanText" },
    { id: "growText", label: "Height changes by", formatSrc: "(s) => s.growText" },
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
