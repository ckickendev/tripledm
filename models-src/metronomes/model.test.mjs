import test from "node:test";
import assert from "node:assert/strict";
import { BETA, COUNT, integrate, MU, OMEGA, simModel, spread, THETA0, VARIANTS } from "./model.mjs";

const DEG = Math.PI / 180, near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const lag = (s) => { const p = Math.atan2(-s[2], s[0]) - Math.atan2(-s[3], s[1]); return Math.atan2(Math.sin(p), Math.cos(p)); };
const pair = (delta, more = {}) => integrate({ beta: BETA, pace: [delta, -delta], start: [0, 60 * DEG], seconds: 240, ...more });

test("one metronome alone swings about 45 degrees to each side, as measured in the paper", () => {
  const s = integrate({ beta: 0, pace: [0], start: [0], seconds: 100 }).slice(-100);
  near(Math.max(...s.map((q) => Math.abs(q[0]))) / DEG, 45, 1, "degrees");
});

test("the coupled equations are solved: the base force fits the movement of all pendulums", () => {
  // Put the stored path back into Eq. 6 with accelerations from differences.
  const h = 0.01, rate = OMEGA / h, beta = 0.02, l = integrate({ beta, pace: [0.01, -0.02, 0], start: [0, 1, 2.5], seconds: 40 / rate, rate, h });
  for (let j = 5; j < 35; j++) {
    const at = (i) => (l[j + 1][i] - 2 * l[j][i] + l[j - 1][i]) / (h * h), sum = (q) => Math.sin(q[0]) + Math.sin(q[1]) + Math.sin(q[2]);
    const S = (sum(l[j + 1]) - 2 * sum(l[j]) + sum(l[j - 1])) / (h * h);
    [0.01, -0.02, 0].forEach((p, i) => {
      const t = l[j][i], w = l[j][3 + i];
      near(at(i) + (1 + p) * Math.sin(t) + MU * ((t / THETA0) ** 2 - 1) * w - beta * Math.cos(t) * S, 0, 1e-4, "rest");
    });
  }
});

test("two metronomes started almost opposite fall into step within tens of seconds, as measured", () => {
  const g = integrate({ beta: BETA, pace: [0, 0], start: [0, 175 * DEG], seconds: 60 }).map(spread);
  assert.ok(g[0] > 0.27 && g[10 * 25] > 0.2 && g[40 * 25] < 0.01);
});

test("the small lag of a slower metronome follows Eq. 32 of the paper", () => {
  for (const d of [0.002, 0.005]) {
    const s = pair(d).slice(-400).map(lag), mean = s.reduce((a, b) => a + b, 0) / s.length;
    near(mean / ((MU * d) / (BETA * (THETA0 ** 2 / 2 + BETA))), 1, 0.08, "lag");
  }
});

test("two metronomes stop agreeing near the limit in the paper, 1.5 x 0.025", () => {
  const wide = (d) => { const s = pair(d, { seconds: 400 }).slice(-2500).map(lag); return Math.max(...s) - Math.min(...s); };
  assert.ok(wide(0.036) < 0.1); assert.ok(wide(0.045) > 6);
});

test("a ten times heavier base still leads to the same step, only later, and seven metronomes agree too", () => {
  const slow = integrate({ beta: BETA / 10, pace: [5e-5, -5e-5], start: [0, 150 * DEG], seconds: 200 }).map(spread);
  assert.ok(slow[100 * 25] < 0.05);
  const seven = integrate({ beta: (BETA * 2) / 7, pace: [0, 1, -1, 0.5, -0.5, 0.2, -0.3].map((p) => p / 1000), start: [0, 50, 110, 160, -150, -100, -40].map((a) => a * DEG), seconds: 240 });
  assert.ok(spread(seven.at(-1)) < 0.01);
});

test("a smaller time step gives the same result", () => {
  const a = integrate({ beta: 0.0044, pace: [0, 0.002, -0.003, 0, 0.001], start: [0, 2, 4, 1, 5] }), b = integrate({ beta: 0.0044, pace: [0, 0.002, -0.003, 0, 0.001], start: [0, 2, 4, 1, 5], h: 0.02 });
  a.at(-1).forEach((v, i) => near(v, b.at(-1)[i], 2e-4, "state"));
});

test("a fixed base never brings them together", () => {
  for (let differ = 0; differ <= 6; differ += 0.5) assert.equal(simModel({ differ }, "fixed").together, 0);
});

test("values used in the text", () => {
  const s = simModel({}, "free");
  assert.deepEqual([s.together, s.togetherAt, s.startGap, s.endGap], [1, 34, 0.42, 0.02]);
  assert.deepEqual([s.baseMax, simModel({ loose: 150 }).baseMax], [1.2, 1.8]);
  assert.deepEqual([simModel({ loose: 150 }).togetherAt, simModel({ loose: 30 }).together, simModel({ differ: 6 }).together], [34, 0, 0]);
  assert.equal(simModel({}, "fixed").endGap, 0.19);
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const k of [undefined, null, "x", -5, 999, 17.4]) {
    const s = simModel({ loose: k, differ: k }, v);
    assert.deepEqual(s, simModel({ loose: k, differ: k }, v)); assert.ok(s.angles.every((a) => a.length === COUNT && a.every(Number.isFinite)));
  }
});
