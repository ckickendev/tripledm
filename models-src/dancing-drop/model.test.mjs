import test from "node:test";
import assert from "node:assert/strict";
import { BOIL, CURVE, JUMP, life, MAX, MIN, PEAK, PEAK_AT, radius, rule, simModel, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("the pieces of the measured curve join and always go to the right", () => {
  for (let i = 1; i < CURVE.length; i++) { near(CURVE[i][0], CURVE[i - 1][6], 1e-9, "x"); near(CURVE[i][1], CURVE[i - 1][7], 1e-9, "y"); }
  for (let t = MIN; t < MAX; t++) assert.ok(Math.abs(life(t + 0.01) - life(t)) < 0.8, `no break at ${t}`);
});
test("agrees with the words of the essay", () => {
  for (let t = 170; t <= 195; t += 5) assert.ok(life(t) < 15, "vaporizes within seconds");
  near(PEAK_AT, 200, 20, "peak at about 200"); assert.ok(PEAK > 60, "survives for over a minute");
  for (let t = 230; t <= 360; t += 10) assert.ok(life(t) < PEAK, "even hotter plates: not quite as long");
});
test("a hotter plate can be slower: 220 degrees lasts several times longer than 190", () => {
  assert.ok(simModel({ temp: 220 }, "cool").lead > 60); assert.ok(simModel({ temp: 220 }, "hot").lead > 25);
  assert.ok(simModel({ temp: 180 }, "cool").lead < 0);
});
test("the published scaling rule follows the falling part of the curve within 25 percent", () => {
  for (let t = 220; t <= 360; t += 5) near(rule(t) / life(t), 1, 0.25, `${t}`);
  assert.equal(BOIL, 100);
});
test("the floating drop shrinks to nothing exactly at the end", () => {
  assert.equal(radius(0, 70), 1); near(radius(35, 70), 0.5, 1e-12, "half"); assert.equal(radius(70, 70), 0); assert.equal(radius(99, 70), 0);
});
test("only plates beyond the jump float a drop", () => {
  for (let t = MIN; t <= MAX; t += 5) assert.equal(simModel({ temp: t }).floats, t >= JUMP ? 1 : 0);
});
test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const temp of [undefined, null, "x", -5, 999]) {
    const s = simModel({ temp }, v);
    assert.deepEqual(s, simModel({ temp }, v));
    for (const n of Object.values(s)) assert.ok(typeof n === "string" || Number.isFinite(n));
  }
});
