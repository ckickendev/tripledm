#!/usr/bin/env node
// Standalone HTML Studio builder for "trick-dice" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "trick-dice.html");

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
title: (evidence.draft === true ? "Draft · " : "") + "Four Dice Without a Best One",
  shortTitle: "Trick Dice",
  about: "Four special dice that beat each other in a ring",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "trick-dice",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "red", label: "Red", defaults: { rolls: 100, game: 1 } },
    { name: "blue", label: "Blue", defaults: { rolls: 100, game: 1 } },
    { name: "green", label: "Green", defaults: { rolls: 100, game: 1 } },
    { name: "gold", label: "Gold", defaults: { rolls: 100, game: 1 } },
  ],
  controls: [
    { id: "rolls", label: "Rolls", values: [10, 50, 100, 500, 1000], unit: "" },
    { id: "game", label: "Game", min: 1, max: 20, step: 1, unit: "" },
  ],
  telemetry: [
    { id: "yourName", label: "Your die", formatSrc: "(s) => s.yourName" },
    { id: "myName", label: "My die", formatSrc: "(s) => s.myName" },
    { id: "myWins", label: "I win", formatSrc: "(s) => `${s.myWins} of ${s.rolls}`" },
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
