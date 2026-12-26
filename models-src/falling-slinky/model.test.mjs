import test from "node:test";
import assert from "node:assert/strict";
import { collapseTime, fall, firstTopSpeed, hangingLength, HZ, simModel, spring, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const G = 9.81;

test("the formulas give the numbers printed by Cross and Wheatland (2012)", () => {
  near(collapseTime(spring("metal", 100)), 0.27, 0.005, "table II, slinky A");
  near(collapseTime(spring("plastic", 100)), 0.27, 0.005, "table II, slinky B");
  const typical = { m: 0.2, k: 0.84, l1: 0.06, xi1: 0.9 };
  near(collapseTime(typical), 0.24, 0.005, "typical slinky, section III B");
  near(firstTopSpeed(typical), 4.5, 0.05, "typical first speed of the top");
  near(hangingLength(typical), 1, 0.01, "typical hanging length");
});

test("the hanging length matches the two measured Slinkies (table I)", () => {
  near(fall("metal", 100).length, 1.26, 0.03, "metal");
  near(fall("plastic", 100).length, 1.14, 0.03, "plastic");
});

test("metal Slinky at rest has about ten closed turns at the bottom (table III)", () => {
  const y = fall("metal", 100).frames[0], pitch = VARIANTS.metal.l1 / VARIANTS.metal.N;
  let closed = 0;
  for (let i = 1; i < y.length; i++) if (y[i - 1] - y[i] <= pitch * 1.01) closed++;
  assert.ok(closed >= 9 && closed <= 11, `${closed}`);
});

test("the turn-by-turn run agrees with the published collapse time", () => {
  for (const v of Object.keys(VARIANTS)) for (const p of [70, 100, 150, 300]) {
    const wait = fall(v, p).waitSec, tc = collapseTime(spring(v, p));
    assert.ok(wait >= tc - 0.005 && wait <= tc + 0.025, `${v} ${p}: ${wait} vs ${tc}`);
  }
});

test("the bottom does not move while the wave is on its way", () => {
  for (const v of Object.keys(VARIANTS)) {
    const r = fall(v, 100), half = Math.floor((r.waitSec * HZ) / 2);
    assert.ok(Math.abs(r.bottom[half] - r.bottom[0]) < 1e-5, v);
    assert.ok(r.top[0] - r.top[half] > 0.4, `${v} top is far down`);
  }
});

test("the top starts at the published speed, faster than a ball", () => {
  const r = fall("metal", 100);
  near(((r.top[10] - r.top[15]) * HZ) / 5, firstTopSpeed(spring("metal", 100)), 0.15, "speed");
});

test("the balance point falls exactly like a ball, so momentum is right", () => {
  for (const v of Object.keys(VARIANTS)) for (const p of [70, 100, 300]) {
    const r = fall(v, p);
    r.centre.forEach((c, i) => near(r.centre[0] - c, (G / 2) * (i / HZ) ** 2, 2e-4, `${v} ${p} ${i}`));
  }
});

test("the wait gets shorter with a stiffer spring but never disappears", () => {
  for (const v of Object.keys(VARIANTS)) {
    let last = Infinity;
    for (let p = 70; p <= 300; p += 10) {
      const w = fall(v, p).waitSec;
      assert.ok(w < last && w > 0.1, `${v} ${p} ${w}`);
      last = w;
    }
  }
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"])
    for (const x of [undefined, null, "x", -5, 999, 104]) {
      const s = simModel({ stiffPct: x, slowBy: x }, v);
      assert.deepEqual(s, simModel({ stiffPct: x, slowBy: x }, v));
      for (const n of Object.values(s)) assert.ok(typeof n === "string" || Number.isFinite(n));
    }
});
