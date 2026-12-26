#!/usr/bin/env node
// Standalone HTML Studio builder for "hundred-prisoners" (3D Physical CAD Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(HERE, "dist", "hundred-prisoners.html");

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
title: (evidence.draft === true ? "Draft · " : "") + "100 Prisoners and One Trick",
  shortTitle: "100 Prisoners",
  about: "100 boxes in random order, 50 tries for each prisoner",
  hint: "Drag to orbit · Scroll to zoom",
  sceneId: "hundred-prisoners",
  engine: "A",
  mode: buildMode(process.argv, "interactive"),
  muted,
  themeDefault: "light",
  variants: [
    { name: "follow", label: "Follow the slips", defaults: { follow: 1, shuffleNo: 29, limit: 50 } },
    { name: "random", label: "Open at random", defaults: { follow: 0, shuffleNo: 29, limit: 50 } },
  ],
  controls: [
    { id: "shuffleNo", label: "Shuffle", min: 1, max: 100, step: 1, unit: "" },
    { id: "limit", label: "Boxes each may open", min: 10, max: 100, step: 10, unit: "" },
  ],
  telemetry: [
    { id: "result", label: "This shuffle", formatSrc: "(s) => s.result" },
    { id: "chanceText", label: "Chance", formatSrc: "(s) => s.chanceText" },
    { id: "wins", label: "Wins in 10,000", formatSrc: "(s) => s.wins.toLocaleString('en-US')" },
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
