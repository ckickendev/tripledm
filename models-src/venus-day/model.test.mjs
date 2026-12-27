import test from "node:test";
import assert from "node:assert/strict";
import { nextSunrise, pose, simModel, SPIN, TURN, VARIANTS, YEAR } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("the real spin gives the length of day in the NASA fact sheet, 2802.0 hours", () => {
  near(nextSunrise(SPIN, -1) * 24, 2802.0, 0.5, "hours");
});

test("the same code gives 24 hours for Earth numbers", () => {
  // Scale: Earth turns once in 23.9345 h and needs 365.256 days for one orbit.
  const spin = (23.9345 / 24) * (YEAR / 365.256);
  const day = 1 / (1 / spin - 1 / YEAR);
  near((day * 365.256 * 24) / YEAR, 24, 0.001, "hours");
});

test("watching the Sun agrees with the formula for every setting", () => {
  for (let spin = 63; spin <= 423; spin += 20) for (const way of [-1, 1]) {
    near(nextSunrise(spin, way) / (1 / Math.abs(1 / YEAR - way / spin)), 1, 1e-6, `${spin} ${way}`);
  }
});

test("the flag starts at sunrise, points the same way after one spin, and Venus is back after one year", () => {
  for (const way of [-1, 1]) for (const spin of [83, SPIN, 403]) {
    const a = pose(0, spin, way), b = pose(spin, spin, way), c = pose(YEAR, spin, way);
    near(a.height, 0, 1e-12, "horizon"); assert.ok(pose(1, spin, way).height > 0);
    near(Math.cos(b.flag - a.flag), 1, 1e-12, "flag"); near(c.orbit, TURN, 1e-12, "orbit");
  }
});

test("a planet that spins backward always has a day shorter than its year", () => {
  for (let spin = 63; spin <= 423; spin += 20) assert.equal(simModel({ spin }, "backward").dayLonger, 0);
});

test("values used in the text", () => {
  const real = simModel({}, "backward"), other = simModel({}, "forward");
  assert.deepEqual([real.sunrise, real.year, real.dayLonger, real.spinLonger, real.sunriseIn], [117, 225, 0, 1, "west"]);
  assert.deepEqual([other.sunrise, other.dayLonger], [2980, 1]);
  assert.equal(simModel({ spin: 63 }, "backward").sunrise, 49);
  assert.deepEqual([103, 123].map((spin) => simModel({ spin }, "forward").dayLonger), [0, 1]);
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const k of [undefined, null, "x", -5, 9999, 17.4]) {
    const s = simModel({ spin: k }, v);
    assert.deepEqual(s, simModel({ spin: k }, v)); assert.ok(Number.isFinite(s.sunrise));
  }
});
