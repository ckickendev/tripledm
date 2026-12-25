import test from "node:test";
import assert from "node:assert/strict";
import { characteristic, ride, simModel, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("published eigenvalues (Meijaard et al. 2007, table 2) are roots of these equations", () => {
  const roots = [
    [0, [3.13164324790656, 0]], [0, [5.53094371765393, 0]],
    [4.29238253634111, [0, 3.43503384866144]], [6.02426201538837, [0, 0]],
    [5, [-0.32286642900409, 0]], [5, [-14.07838969279822, 0]], [5, [-0.77534188219585, 4.46486771378823]],
    [4, [0.41325331521125, 3.07910818603206]], [8, [0.14327879765713, 0]],
  ];
  for (const [v, x] of roots) {
    const scale = Math.hypot(...characteristic(v, [x[0] + 0.1, x[1]]));
    assert.ok(Math.hypot(...characteristic(v, x)) < 1e-9 * Math.max(1, scale) * 100, `v=${v} x=${x}`);
  }
});

test("with locked steering the bike is an inverted pendulum: speed changes nothing", () => {
  const w = Math.sqrt((9.81 * 80.95) / 80.81722);
  const path = ride(5, false);
  near(path.lean[30], (40 / w) * Math.sinh(w * 0.5), 1e-3, "closed form at 0.5 s");
  assert.deepEqual(ride(0, false).lean, ride(10, false).lean);
  for (let k = 0; k <= 36; k++) assert.equal(simModel({ speedKmh: k }, "locked").outcome, "falls");
});

test("free steering falls below 16, recovers 16 to 21, tips slowly from 22 km/h", () => {
  for (let k = 0; k <= 36; k++)
    assert.equal(simModel({ speedKmh: k }, "free").outcome, k < 16 ? "falls" : k <= 21 ? "recovers" : "drifts", `${k}`);
});

test("the simulated ride agrees with the label", () => {
  for (let k = 0; k <= 36; k++) {
    const s = simModel({ speedKmh: k }, "free");
    const late = Math.max(...s.path.lean.slice(-120).map(Math.abs));
    if (s.outcome === "falls") assert.ok(s.fallSec > 0, `${k} falls`);
    else assert.equal(s.fallSec, -1, `${k} does not fall in 10 s`);
    if (s.outcome === "recovers") assert.ok(late < s.peakLean * 0.35, `${k} settles`);
  }
  const fast = simModel({ speedKmh: 30 }, "free").path.lean;
  assert.ok(fast[600] > fast[300] && fast[300] > fast[120]);
});

test("a push to the right first turns the front wheel to the right", () => {
  for (let k = 1; k <= 36; k++) assert.ok(simModel({ speedKmh: k }, "free").path.steer[12] > 0, `${k}`);
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"])
    for (const k of [undefined, null, "x", -5, 999, 17.4]) {
      const s = simModel({ speedKmh: k }, v);
      assert.deepEqual(s, simModel({ speedKmh: k }, v));
      for (const x of [s.speedMs, s.fallSec, s.peakLean, s.leanAt5, ...s.path.lean, ...s.path.steer, ...s.path.turn]) assert.ok(Number.isFinite(x));
    }
});
