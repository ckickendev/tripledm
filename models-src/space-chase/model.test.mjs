import test from "node:test";
import assert from "node:assert/strict";
import { fly, GAP, LAPS, LAP_S, MU, ORBIT, simModel, SPEED, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const W = (2 * Math.PI) / LAP_S;

test("energy and angular momentum stay the same after the burn", () => {
  for (const dv of [-0.06, -0.02, 0, 0.03, 0.06]) {
    const p = fly(dv), E = ([, r, vx, vy]) => (vx * vx + vy * vy) / 2 - MU / r, H = ([, , vx, vy, x, y]) => x * vy - y * vx;
    for (const s of p) { near(E(s) / E(p[0]), 1, 1e-9, "energy"); near(H(s) / H(p[0]), 1, 1e-9, "momentum"); }
  }
});

test("one lap takes the time given by Kepler's third law", () => {
  for (const dv of [-0.06, 0, 0.06]) {
    const p = fly(dv, 20), v = SPEED + dv, a = 1 / (2 / ORBIT - v * v / MU), T = 2 * Math.PI * Math.sqrt(a ** 3 / MU);
    const step = LAP_S / 180, i = p.findIndex((s) => s[0] >= 2 * Math.PI), f = (2 * Math.PI - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
    near((i - 1 + f) * step, T, 0.05, "seconds");
  }
});

test("the far side of the orbit is higher after speeding up and lower after slowing down", () => {
  for (const [v, k] of [["faster", 1], ["slower", -1]]) for (const burn of [20, 60]) {
    const s = simModel({ burn }, v), r = s.path.slice(0, 181).map((p) => p[1]), far = k > 0 ? Math.max(...r) : Math.min(...r);
    near(far - 6378, s.farSideKm, 1, "height"); assert.ok(k * (s.farSideKm - 400) > 0);
  }
});

test("small burns drift by three times the speed change, as in the paper (Clohessy-Wiltshire)", () => {
  for (const k of [-1, 1]) {
    const dv = k * 0.001, p = fly(dv), drift = (p.at(-1)[0] - 2 * Math.PI * LAPS) * ORBIT;
    near(drift / (-3 * dv * LAP_S * LAPS), 1, 0.005, "drift");
    // Close to the burn: x = (4 / w) dv sin(wt) - 3 dv t
    for (const i of [20, 60, 120]) { const t = (i / 180) * LAP_S; near((p[i][0] - W * t) * ORBIT, (4 / W) * dv * Math.sin(W * t) - 3 * dv * t, 0.02, `sample ${i}`); }
  }
});

test("more speed always means a larger gap, less speed a smaller one", () => {
  let last = GAP;
  for (let burn = 5; burn <= 60; burn += 5) { const s = simModel({ burn }, "faster"); assert.ok(s.gapKm > last); last = s.gapKm; }
  last = GAP;
  for (let burn = 5; burn <= 60; burn += 5) { const s = simModel({ burn }, "slower"); assert.ok(s.gapKm < last); last = s.gapKm; }
});

test("values used in the text", () => {
  const up = simModel({ burn: 60 }, "faster"), down = simModel({ burn: 40 }, "slower"), none = simModel({ burn: 0 }, "faster");
  assert.deepEqual([none.gapKm, none.lapMin], [2000, 92.6]);
  assert.deepEqual([up.gapKm, up.lapMin, up.farSideKm, up.firstGainKm], [5090, 94.8, 616, 25]);
  assert.deepEqual([down.nearKm, down.lapMin, down.farSideKm, down.meets], [19, 91.1, 260, 1]);
  near(up.ahead.indexOf(Math.min(...up.ahead.slice(0, 90))) / 180 * LAP_S / 60, 10.7, 0.6, "minutes of getting closer");
  assert.deepEqual([...Array(13)].map((_, i) => i * 5).filter((burn) => simModel({ burn }, "slower").meets), [40, 60]);
  assert.ok([...Array(13)].every((_, i) => !simModel({ burn: i * 5 }, "faster").meets));
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const k of [undefined, null, "x", -5, 999, 17.4]) {
    const s = simModel({ burn: k }, v);
    assert.deepEqual(s, simModel({ burn: k }, v)); assert.ok(s.path.flat().every(Number.isFinite));
  }
});
