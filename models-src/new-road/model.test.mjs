import test from "node:test";
import assert from "node:assert/strict";
import { settle, simModel, VARIANTS, wayTimes } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("the published example: 83 without the new road, 92 with it, 70 for the first driver", () => {
  const s = simModel({ cars: 600 }, "open");
  assert.deepEqual([s.beforeMin, s.afterMin, s.firstMin], [83, 92, 70]);
  assert.deepEqual([s.northCars, s.southCars, s.shortCars], [200, 200, 200]);
  near(s.roads.homeNorth, 40, 1e-9, "node b"); near(s.roads.homeSouth, 52, 1e-9, "node c");
});

test("the paradox starts at 2.58 and ends at 8.89, as published (Pas and Principio 1997)", () => {
  const worse = (d) => { const a = settle(d, true), w = wayTimes(a.north, a.south, a.short); return Math.max(a.short > 0 ? w.short : 0, a.north > 0 ? w.north : 0) - (5.5 * d + 50); };
  near(40 / 15.5, 2.58, 0.005, "lower"); near(40 / 4.5, 8.89, 0.005, "upper");
  assert.ok(worse(2.57) < 0 && worse(2.59) > 0);
  assert.ok(worse(8.88) > 1e-6); near(worse(8.9), 0, 1e-9, "above");
});

test("drivers who switch one by one reach the same traffic", () => {
  // Independent check: start with everybody on the old ways and let small groups move to the quickest way.
  for (const open of [false, true]) for (const d of [1, 2, 3, 4, 6, 8, 9, 12]) {
    const x = { north: d, south: 0, short: 0 }, keys = open ? ["north", "south", "short"] : ["north", "south"];
    for (let step = 0.05; step > 1e-7; step /= 2) for (let n = 0; n < 4000; n++) {
      const w = wayTimes(x.north, x.south, x.short), used = keys.filter((k) => x[k] > 0);
      const from = used.reduce((a, b) => (w[b] > w[a] ? b : a)), to = keys.reduce((a, b) => (w[b] < w[a] ? b : a));
      if (from === to || w[from] - w[to] < 1e-9) break;
      const m = Math.min(step, x[from]); x[from] -= m; x[to] += m;
    }
    const want = settle(d, open);
    for (const k of ["north", "south", "short"]) near(x[k], want[k], 1e-3, `${d} ${open} ${k}`);
  }
});

test("in settled traffic nobody can save time by switching", () => {
  for (const v of Object.keys(VARIANTS)) for (let cars = 100; cars <= 1200; cars += 100) {
    const s = simModel({ cars }, v), w = wayTimes(s.flow.north, s.flow.south, s.flow.short);
    near(s.flow.north + s.flow.south + s.flow.short, cars / 100, 1e-9, "all cars");
    const best = Math.min(w.north, w.south, s.open ? w.short : Infinity);
    for (const k of ["north", "south", "short"]) if (s.flow[k] > 1e-9) near(w[k], best, 1e-9, `${v} ${cars} ${k}`);
  }
});

test("values used in the text", () => {
  const e = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [(i + 1) * 100, simModel({ cars: (i + 1) * 100 }, "open").effect]));
  for (const c of [100, 200]) assert.equal(e[c], "shorter");
  for (const c of [300, 400, 500, 600, 700, 800]) assert.equal(e[c], "longer");
  for (const c of [900, 1000, 1100, 1200]) assert.equal(e[c], "same");
  const s = simModel({ cars: 200 }, "open");
  assert.deepEqual([s.beforeMin, s.afterMin], [61, 52]);
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const k of [undefined, null, "x", -5, 99999, 617.4]) {
    const s = simModel({ cars: k }, v);
    assert.deepEqual(s, simModel({ cars: k }, v));
    for (const x of [s.tripMin, s.change, ...Object.values(s.roads)]) assert.ok(Number.isFinite(x));
  }
});
