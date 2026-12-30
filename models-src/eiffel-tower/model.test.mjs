import test from "node:test";
import assert from "node:assert/strict";
import { airColumn, BASE, BASE_VARIANT, FLOORS, groundArea, halfWidth, HEIGHT, IRON_T, LEAN, PANELS, simModel, TOTAL_T, VARIANTS, EXPANSION } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("air has the published density, and gets thinner with height", () => {
  near(airColumn(15, 1), 0.001225, 2e-6, "standard air at 15 degrees");
  near(airColumn(20, 1), 0.0012041, 2e-6, "air at 20 degrees");
  assert.ok(airColumn(15) < 0.001225 * HEIGHT && airColumn(15) > 0.001225 * HEIGHT * 0.97);
});

test("the published box of 324 x 125 x 125 m holds 6,200 tonnes of air", () => {
  // The published number uses the density at the ground for the whole box. Air gets thinner, so the model is 1 to 3 % lower.
  near(airColumn(15, 1) * 324 * BASE * BASE, 6200, 10, "tonnes at ground density");
  const ratio = (airColumn(15, 324) * BASE * BASE) / 6200;
  assert.ok(ratio > 0.97 && ratio < 0.99, `ratio ${ratio}`);
});

test("the tube goes through the corners of the square, so it is pi / 2 times larger than the box", () => {
  near(groundArea("tube") / groundArea("box"), Math.PI / 2, 1e-12, "ratio");
  near(Math.sqrt(groundArea("tube") / Math.PI), Math.hypot(BASE / 2, BASE / 2), 1e-9, "radius");
});

test("the answer holds at every temperature, also for a tube of only 300 m", () => {
  for (let temp = -10; temp <= 40; temp += 5) {
    assert.equal(simModel({ temp }, "tube").heavier, "air");
    assert.equal(simModel({ temp }, "box").heavier, "iron");
    assert.ok(airColumn(temp, 300) * groundArea("tube") > IRON_T, `300 m at ${temp}`);
  }
});

test("with floors, lifts and everything else the tower can be heavier than the air", () => {
  assert.ok(simModel({ temp: 20 }, "tube").air < TOTAL_T);
});

test("the skyline meets the published widths and angles", () => {
  // Eiffel's book gives 31.70 m. The table starts at the top panel, not at the floor, so the heights differ by some cm.
  near(2 * halfWidth(FLOORS[1]) / 31.7, 1, 0.01, "width at the second floor");
  near(2 * halfWidth(FLOORS[2]), 10, 1e-9, "width at the third floor");
  near((Math.atan2(43.578 - 33.697, 22) * 180) / Math.PI, 90 - 65.81, 0.02, "slope of the legs");
  assert.equal(PANELS.length, 30);
  near(PANELS.at(-1)[0], 269.776, 1e-9, "sum of the panels");
});

test("a believable difference moves the top by the 15 cm measured in August 1894", () => {
  // Nobody published the difference between the sides. The test only asks that it is not absurd: 5 to 20 degrees.
  assert.ok(simModel({ sun: 5 }, "sun").lean < 15 && simModel({ sun: 20 }, "sun").lean > 15);
  assert.equal(simModel({ sun: 0 }, "sun").lean, 0);
});

test("the lean agrees with a second way to calculate it", () => {
  // Virtual work: every slice turns the part above it, so its turn counts times the height above.
  let sum = 0;
  const n = 20000, h = 276 / n;
  for (let i = 0; i < n; i++) { const z = (i + 0.5) * h; sum += ((276 - z) * EXPANSION * h) / (2 * halfWidth(z)); }
  near(LEAN[276] / sum, 1, 0.002, "ratio");
  // A tower with straight walls 10 m apart would lean by expansion x height^2 / (2 x width).
  assert.ok(sum < (EXPANSION * 276 ** 2) / 20, "wide legs make it stiffer");
});

test("the challenge can be solved, and only in a small range", () => {
  const ok = (sun) => { const s = simModel({ sun }, "sun"); return s.lean >= 14 && s.lean <= 16; };
  assert.deepEqual([...Array(21).keys()].filter(ok), [12, 13]);
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const k of [undefined, null, "x", -99, 999, 2.2]) {
    const s = simModel({ temp: k, sun: k }, v);
    assert.deepEqual(s, simModel({ temp: k, sun: k }, v));
    assert.ok(["air", "lean", "grow", "volume", "cube"].every((f) => Number.isFinite(s[f])));
  }
  assert.equal(simModel({}, "nope").way, VARIANTS[BASE_VARIANT].way);
});
