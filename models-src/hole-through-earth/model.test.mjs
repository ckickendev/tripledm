import test from "node:test";
import assert from "node:assert/strict";
import { density, drop, EARTH_MASS, massBelow, place, pull, R, simModel, trip, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const ALL = 1e6; // more than half way round: straight through the centre

test("PREM adds up to the published mass of the Earth, 5.974e24 kg", () => near(EARTH_MASS / 5.974e24, 1, 1e-3, "mass"));

test("trip times through the centre match Klotz (2013) to a few seconds", () => {
  near(drop(pull.real, ALL).tripSec, 38 * 60 + 11, 2, "PREM, 38 min 11 s");
  near(drop(pull.uniform, ALL).tripSec, 42 * 60 + 12, 3, "uniform, 42 min 12 s");
  near(drop(() => 9.8, ALL).tripSec, 38 * 60, 3, "constant pull, 38 min 0 s");
});

test("the pull peaks near 1.09 g at the edge of the core, as in Klotz figure 1", () => {
  let best = 0, at = 0;
  for (let r = 100; r <= R; r += 10) if (pull.real(r) > best) { best = pull.real(r); at = r; }
  near(best / pull.real(R), 1.09, 0.01, "peak"); near(at, 3480, 10, "place");
  near(density(100), 13, 0.2, "13 tonnes per cubic metre in the centre");
});

test("mass below r matches a plain sum over thin shells", () => {
  let sum = 0;
  for (let r = 0.5; r < 5000; r += 1) sum += 4 * Math.PI * (r * 1000) ** 2 * 1000 * density(r) * 1000;
  near(massBelow(5000) / sum, 1, 1e-4, "mass");
});

test("uniform Earth: every straight tunnel takes the same time, pi sqrt(R/g)", () => {
  for (const d of [1000, 6000, 13000, 20000]) near(trip("uniform", d).tripSec, Math.PI * Math.sqrt((R * 1000) / pull.uniform(R)), 0.5, `${d}`);
});

test("constant pull: short tunnels follow Klotz equation 7", () => {
  for (const d of [2000, 5000, 8000]) {
    const a = d / (2 * R), T = Math.PI * Math.sqrt((R * 1000) / 9.8) * (1 - a ** 2 / 16 + (19 / 3072) * a ** 4);
    near(drop(() => 9.8, d).tripSec, T, 1, `${d}`);
  }
});

test("top speed agrees with energy", () => {
  let e = 0;
  for (let r = 0.5; r < R; r++) e += pull.real(r) * 1000;
  near(drop(pull.real, ALL).topKmS, Math.sqrt(2 * e) / 1000, 0.01, "speed");
});

test("real Earth: between 38 and 42.2 minutes, and shorter tunnels are slower", () => {
  let last = Infinity;
  for (let d = 1000; d <= 20000; d += 500) {
    const t = simModel({ groundKm: d }, "real").tripSec;
    assert.ok(t <= last && t >= 38 * 60 && t < 42.2 * 60, `${d} ${t}`);
    last = t;
  }
});

test("the drawn place starts at one mouth, passes the middle and ends at the other", () => {
  for (const v of Object.keys(VARIANTS)) {
    const run = trip(v, 9000);
    near(place(run, 0), run.start, 1e-6, "start"); near(place(run, run.tripSec / 2), 0, 1, "middle"); near(place(run, run.tripSec), -run.start, 1e-6, "end");
    let last = Infinity;
    for (let t = 0; t <= run.tripSec; t += 7) { const s = place(run, t); assert.ok(s <= last + 1e-9, `${v} ${t}`); last = s; }
  }
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const x of [undefined, null, "x", -5, 99999]) {
    const s = simModel({ groundKm: x }, v);
    assert.deepEqual(s, simModel({ groundKm: x }, v));
    for (const n of Object.values(s)) assert.ok(typeof n === "string" || Number.isFinite(n));
  }
});
