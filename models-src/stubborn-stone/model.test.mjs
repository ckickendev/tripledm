import test from "node:test";
import assert from "node:assert/strict";
import { advance, begin, contact, energy, follow, formula, rocking, simModel, SKEWS, stone, UNIT, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("the published times: 112 units in the stubborn way, 810 in the smooth way (figure 5)", () => {
  near(follow(1.72, 1).back / UNIT, 112, 1, "stubborn"); near(follow(1.72, -1).back / UNIT, 810, 4, "smooth");
});
test("the published rocking speeds 1.44 and 0.602 and directions -17 and 88 degrees", () => {
  const { pitch, roll } = rocking(stone(1.72)), deg = (d) => (Math.atan2(d[1], d[0]) * 180) / Math.PI;
  near(Math.sqrt(pitch.w2), 1.44, 0.005, "pitch"); near(Math.sqrt(roll.w2), 0.602, 0.001, "roll");
  near(deg(pitch.dir), -17, 0.5, "pitch way"); near(deg(roll.dir), 88, 0.5, "roll way");
});
test("energy is kept through the whole film, also with strong shaking", () => {
  for (const skew of [1.72, 5]) for (const way of [1, -1]) {
    const k = stone(skew); let s = begin(k, way); const start = energy(k, s);
    for (let i = 0; i < 30000; i++) s = advance(k, s, 0.04);
    near(energy(k, s), start, 2e-6, `${skew} ${way}`);
    near(Math.hypot(s[3], s[4], s[5]), 1, 1e-6, "up stays one long");
    near(s[3] * s[6] + s[4] * s[7] + s[5] * s[8], 0, 1e-6, "level stays level");
  }
});
test("a finer time step gives the same turn", () => {
  const k = stone(1.72), turn = (dt) => { let s = begin(k, 1), t = 0; while (s[0] * s[3] + s[1] * s[4] + s[2] * s[5] > 0) { s = advance(k, s, dt); t += dt; } return t; };
  near(turn(0.04), turn(0.01), 0.1, "time");
});
test("close to the formula of Garcia and Hubbard for a small skew", () => {
  for (const skew of [0.5, 1, 1.72, 2.5]) near(follow(skew, 1).back / UNIT / formula(skew, 1), 1, 0.05, `${skew}`);
  near(follow(1.72, -1).back / UNIT / formula(1.72, -1), 1, 0.05, "smooth");
});
test("a straight weight never turns the stone back", () => {
  for (const way of [1, -1]) { const f = follow(0, way); assert.equal(f.back, null); for (const [, n] of f.rows) near(Math.abs(n), 30, 0.5, "spin"); }
});
test("the contact point lies on the shape and below the stone", () => {
  const k = stone(1.72); assert.deepEqual(contact(k, [0, 0, -1]).map((v) => v + 0), [0, 0, 1]);
  const r = contact(k, [0.02, 0.05, -Math.sqrt(1 - 0.0029)]); assert.ok(r[2] < 1 && r[2] > 0.9);
});
test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const skew of [undefined, null, "x", -5, 999, ...SKEWS]) {
    const s = simModel({ skew }, v);
    assert.deepEqual(s, simModel({ skew }, v));
    for (const n of Object.values(s)) assert.ok(typeof n === "string" || Number.isFinite(n));
  }
});
test("left means against the clock, seen from above", () => {
  const k = stone(1.72); let s = begin(k, 1), last = null, sum = 0;
  for (let i = 0; i < 500; i++) { // where the long way of the stone points in the room (x right, z to the viewer)
    const x = s[7], z = s[8] * s[3] - s[6] * s[5], a = Math.atan2(-z, x);
    if (last !== null) sum += Math.atan2(Math.sin(a - last), Math.cos(a - last));
    last = a; s = advance(k, s, 0.04);
  }
  near(sum, 0.1 * 500 * 0.04, 0.15, "angle turned to the left");
});
