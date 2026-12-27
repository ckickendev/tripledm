import test from "node:test";
import assert from "node:assert/strict";
import { ALPHA, arch, BETA, G, grow, MEASURED, simModel, steady, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("the published steady state: rise and speed for a level pot", () => {
  const s = steady(2, ALPHA, BETA, 0);
  near(s.rise / 2, 0.12 / 0.77, 1e-9, "ratio"); near(s.speed ** 2, (2 * G) / 0.77, 1e-9, "speed");
});
test("agrees with the measured ratio 0.14 and with every measured point within 20 percent", () => {
  near(steady(3).rise / 3, 0.14, 0.005, "ratio");
  for (const [drop, rise] of MEASURED) near(steady(drop).rise / rise, 1, 0.2, `${drop} m`);
  const fit = MEASURED.reduce((a, [x, y]) => a + x * y, 0) / MEASURED.reduce((a, [x]) => a + x * x, 0);
  near(fit, 0.14, 0.005, "the points read from the figure give the published fit");
});
test("agrees with another lab: 16 cm and 4.2 m/s for a drop of 1.23 m", () => {
  near(steady(1.23).rise, 0.16, 0.03, "rise"); near(steady(1.23).speed, 4.2, 0.4, "speed");
});
test("no push means no fountain, and energy is never made", () => {
  assert.equal(simModel({ drop: 3 }, "loose").riseCm, 0); assert.ok(ALPHA + BETA < 0.5);
  assert.ok(steady(3).speed ** 2 / 2 < G * 3);
});
test("the arch passes through the pile, its top and the floor", () => {
  const { a, b, c, w } = steady(3), y = (x) => c - a * Math.cosh((x - b) / a);
  near(y(0), 0, 1e-9, "start"); near(y(b), steady(3).rise, 1e-9, "top"); near(y(w), -3, 1e-6, "floor");
  near(arch(steady(3).rise, 3).w, w, 1e-9, "same arch");
});
test("growing from rest ends in the steady state", () => {
  for (const drop of [1, 3]) {
    const last = grow(drop, ALPHA, BETA, 12).at(-1), s = steady(drop, ALPHA, BETA, 0);
    near(last[1] / s.rise, 1, 0.02, "rise"); near(last[2] / s.speed, 1, 0.01, "up"); near(last[3] / s.speed, 1, 0.01, "down");
  }
});
test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const drop of [undefined, null, "x", -5, 999]) {
    const s = simModel({ drop }, v);
    assert.deepEqual(s, simModel({ drop }, v));
    for (const n of Object.values(s)) assert.ok(typeof n === "string" || Number.isFinite(n));
  }
});
