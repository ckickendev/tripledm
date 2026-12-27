#!/usr/bin/env node
// Standalone HTML Studio builder for "space-chase" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "space-chase.html");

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
title: (evidence.draft === true ? "Draft · " : "") + "Chasing a Friend in Orbit",
  shortTitle: "Space Chase",
  about: "Two ships in one orbit around Earth, and one short push of the engine",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "space-chase",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "faster", label: "Speed up", defaults: { sign: 1, burn: 20 } },
    { name: "slower", label: "Slow down", defaults: { sign: -1, burn: 20 } },
  ],
  controls: [
    { id: "burn", label: "Size of the push", min: 0, max: 60, step: 5, unit: " m/s" },
  ],
  telemetry: [
    { id: "gapKm", label: "After 3 trips", formatSrc: "(s) => s.gapKm >= 0 ? `${s.gapKm} km behind` : `${-s.gapKm} km in front`" },
    { id: "lapMin", label: "One trip", formatSrc: "(s) => `${s.lapMin.toFixed(1)} min`" },
    { id: "nearKm", label: "Closest", formatSrc: "(s) => s.meets ? `${s.nearKm} km, caught` : `${s.nearKm} km`" },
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
