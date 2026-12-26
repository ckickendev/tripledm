import test from "node:test";
import assert from "node:assert/strict";
import { peck, simModel, STIFFNESS, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const M = 30 / 477, K = 13000;

test("a stiff head comes close to the published hit (1700 m/s2 and 3.7 ms)", () => {
  const p = peck(1000);
  near(p.jolt, 1700, 170, "peak jolt"); near(p.stopMs, 3.7, 0.5, "time to stop");
});

test("depth of a stiff head follows from energy alone", () => {
  // Half M v^2 + push x depth = half K depth^2
  const depth = (30 + Math.sqrt(30 ** 2 + K * M * 3.8 ** 2)) / K;
  near(peck(1000).depth, depth * 1000, 0.05, "depth mm");
});

test("the hit matches a separate Runge-Kutta run", () => {
  for (const stiff of [15, 20, 50, 200]) {
    const k = stiff * 1000, mb = 0.006, mc = M - mb, dt = 2e-6;
    const f = ([xb, xc, vb, vc]) => { const s = k * (xc - xb); return [vb, vc, (s - K * xb) / mb, (30 - s) / mc]; };
    let y = [0, 0, 3.8, 3.8], held = false, deep = 0, jolt = 0;
    for (let i = 0; i < 6000 && (y[3] > 0 || !held); i++) {
      const g = (z) => { const d = f(z); if (held) d[0] = d[2] = 0; return d; };
      const add = (z, d, h) => z.map((v, j) => v + h * d[j]);
      const a = g(y), b = g(add(y, a, dt / 2)), c = g(add(y, b, dt / 2)), e = g(add(y, c, dt));
      y = y.map((v, j) => v + (dt / 6) * (a[j] + 2 * b[j] + 2 * c[j] + e[j]));
      if (held && k * (y[1] - y[0]) > K * y[0]) held = false;        // pushed on again
      else if (!held && y[2] <= 0) { held = true; y[2] = 0; }        // crushed wood holds the beak
      deep = Math.max(deep, y[0]); jolt = Math.max(jolt, -g(y)[3]);
      if (held && y[3] <= 0) break;
    }
    const p = peck(stiff);
    near(p.depth, deep * 1000, 0.05, `depth at ${stiff}`); near(p.jolt / jolt, 1, 0.01, `jolt at ${stiff}`);
  }
});

test("same findings as the paper", () => {
  const push = STIFFNESS.map((stiff) => simModel({ stiff }, "push")), hole = STIFFNESS.map((stiff) => simModel({ stiff }, "hole"));
  for (let i = 1; i < push.length; i++) assert.ok(push[i].depthMm > push[i - 1].depthMm, "a stiffer head goes deeper");
  for (const s of hole) {
    near(s.depthMm, 10.9, 0.05, "equal holes");
    assert.ok(s.joltPct >= 92 && s.joltPct <= 103, `little gain at equal depth: ${s.joltPct}`);
  }
  for (let i = 1; i < hole.length; i++) assert.ok(hole[i].energyPct <= hole[i - 1].energyPct, "a stiffer head needs less energy");
  // Below 1.5 mm of squeeze the paper calls the gain variable. Here it is about zero.
  for (const s of push.filter((s) => s.squeezeMm < 1.5)) assert.ok(s.joltPct >= 99);
});

test("the main result holds for other beak masses", () => {
  for (const beak of [0.004, 0.005, 0.007, 0.008, 0.01]) {
    const a = peck(1000, 3.8, beak), b = peck(15, 3.8, beak);
    assert.ok(b.depth < 0.9 * a.depth && b.jolt < a.jolt, `${beak}`);
    near(b.jolt / a.jolt, 0.83, 0.15, "jolt share");
  }
});

test("values used in the text", () => {
  const a = simModel({ stiff: 1000 }, "push"), b = simModel({ stiff: 15 }, "push"), c = simModel({ stiff: 15 }, "hole");
  assert.deepEqual([a.depthMm, a.jolt, a.stopMs], [10.9, 1859, 4.1]);
  assert.deepEqual([b.depthPct, b.joltPct, b.energyPct], [84, 83, 100]);
  assert.deepEqual([c.depthPct, c.joltPct, c.energyPct], [100, 95, 127]);
  assert.deepEqual(STIFFNESS.map((stiff) => simModel({ stiff }, "push").depthMm >= 10.8), [false, false, false, false, false, true, true]);
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const k of [undefined, null, "x", -5, 9999, 17.4]) {
    const s = simModel({ stiff: k }, v);
    assert.deepEqual(s, simModel({ stiff: k }, v));
    assert.ok(Number.isFinite(s.depthMm) && Number.isFinite(s.jolt) && s.path.flat().every(Number.isFinite));
  }
});
