import test from "node:test";
import assert from "node:assert/strict";
import { BOX, createBox, RUNS, SHAKES, shakeRun, simModel, SIZES, SWEEPS, VARIANTS } from "./model.mjs";

const runs = new Map();
function run(size, start, seed) { const key = `${size}${start}${seed}`; if (!runs.has(key)) runs.set(key, shakeRun(size, start, seed)); return runs.get(key); }
const reach = (rows) => rows.findIndex((h) => h >= 0.9), end = (rows) => rows.at(-1);
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 101); // none of them is the shown run

test("the stored runs are the real runs", () => {
  for (const [key, rows] of Object.entries(RUNS)) { const [start, size] = key.split(":"); assert.deepEqual(shakeRun(Number(size), start).map((h) => Math.round(h * 100)), rows, key); }
});
test("no piece goes through another one or through a wall, and none is lost", () => {
  for (const size of [1, 4]) {
    const b = createBox(size, "bottom", 3);
    for (let s = 0; s < 30; s++) { b.lift(); for (let k = 0; k < SWEEPS; k++) b.sweep(); }
    for (let i = 0; i < b.n; i++) {
      assert.ok(b.x[i] >= b.r[i] && b.x[i] <= BOX - b.r[i] && b.y[i] >= b.r[i], `${i} is in the box`);
      for (let j = 0; j < i; j++) assert.ok(Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j]) >= b.r[i] + b.r[j] - 1e-9, `${i} and ${j}`);
    }
  }
});
test("20 different rows of random numbers: pieces 3 and 4 times wider always reach the top, in 39 to 78 shakes", () => {
  for (const size of [3, 4]) for (const seed of SEEDS) { const n = reach(run(size, "bottom", seed)); assert.ok(n >= 39 && n <= 78, `${size} ${seed}: ${n}`); }
});
test("a piece of the same size stays low, and wider ones climb faster on average", () => {
  const mean = SIZES.map((size) => SEEDS.reduce((a, seed) => a + end(run(size, "bottom", seed)), 0) / SEEDS.length);
  assert.ok(mean[0] < 0.15, `same size ${mean[0]}`);
  assert.ok(mean[1] > 0.3 && mean[2] > mean[1] + 0.2 && mean[3] > 0.97 && mean[4] > 0.97, mean.join(" "));
});
test("a wide piece that starts on top stays there", () => {
  for (const size of [2, 3, 4]) for (const seed of SEEDS) assert.ok(Math.min(...run(size, "top", seed)) > 0.85, `${size} ${seed}`);
});
test("twice as many small moves per shake also bring it up", () => {
  const b = createBox(3, "bottom", 5); let n = 0;
  while (b.level() < 0.9 && n < 200) { b.lift(); for (let k = 0; k < SWEEPS * 2; k++) b.sweep(); n++; }
  assert.ok(n < 200, `${n}`);
});
test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const size of [undefined, null, "x", -5, 999, ...SIZES]) {
    const s = simModel({ size }, v);
    assert.deepEqual(s, simModel({ size }, v)); assert.ok(s.shakes <= SHAKES);
    for (const n of Object.values(s)) assert.ok(typeof n === "string" || Number.isFinite(n));
  }
});
