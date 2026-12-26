#!/usr/bin/env node
// Standalone HTML Studio builder for "hole-through-earth" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "hole-through-earth.html");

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
  title: (evidence.draft === true ? "Draft · " : "") + "Jump into a Hole Through the Earth",
  shortTitle: "Hole Through Earth",
  about: "A straight tunnel with no air, through the measured Earth",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "hole-through-earth",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "real", label: "Real Earth", defaults: { real: 1, groundKm: 20000 } },
    { name: "uniform", label: "Same density everywhere", defaults: { real: 0, groundKm: 20000 } },
  ],
  controls: [
    { id: "groundKm", label: "Distance over the ground", min: 1000, max: 20000, step: 500, unit: " km" },
  ],
  telemetry: [
    { id: "tripText", label: "Trip", formatSrc: "(s) => s.tripText" },
    { id: "topKmS", label: "Top speed", formatSrc: "(s) => `${s.topKmS} km/s`" },
    { id: "tunnelKm", label: "Tunnel", formatSrc: "(s) => `${s.tunnelKm} km`" },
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
