#!/usr/bin/env node
// Standalone HTML Studio builder for "sat-circle" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "sat-circle.html");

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
title: (evidence.draft === true ? "Draft · " : "") + "The Circle That Turns Once More",
  shortTitle: "The Extra Turn",
  about: "Small circle that rolls around a bigger one or along a line",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "sat-circle",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "around", label: "Around the circle", defaults: { ratio: 3 } },
    { name: "line", label: "Along a line", defaults: { ratio: 3 } },
    { name: "slide", label: "Around, no rolling", defaults: { ratio: 3 } },
  ],
  controls: [
    { id: "ratio", label: "Big circle is wider", min: 1, max: 5, step: 0.5, unit: " times" },
  ],
  telemetry: [
    { id: "turns", label: "Full trip", formatSrc: "(s) => `${s.turns} turn${s.turns === 1 ? '' : 's'}`" },
    { id: "rolled", label: "From the length", formatSrc: "(s) => `${s.rolled}`" },
    { id: "extra", label: "From going around", formatSrc: "(s) => `${s.extra}`" },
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
