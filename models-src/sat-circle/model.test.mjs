import test from "node:test";
import assert from "node:assert/strict";
import { roll, simModel, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const TAU = 2 * Math.PI;

test("the exam question gives four turns, and equal coins give two", () => {
  assert.equal(simModel({ ratio: 3 }, "around").turns, 4);
  assert.equal(simModel({ ratio: 1 }, "around").turns, 2);
});

test("published rule: ratio + 1 around, ratio along a line, 1 without rolling", () => {
  for (let ratio = 1; ratio <= 5; ratio += 0.5) {
    assert.equal(simModel({ ratio }, "around").turns, ratio + 1);
    assert.equal(simModel({ ratio }, "line").turns, ratio);
    assert.equal(simModel({ ratio }, "slide").turns, 1);
  }
});

test("the touching point of the small circle does not slip", () => {
  for (const ratio of [1, 3, 5]) {
    const p = roll(ratio, "around", 20000);
    for (let i = 500; i < 20000; i += 500) {
      const [ax, ay, a] = p[i - 1], [bx, by, b] = p[i], t = ((i - 0.5) / 20000) * TAU;
      // Speed of the touching point = speed of the centre + spin x arm. Clockwise spin, arm points at the big circle.
      const dx = bx - ax, dy = by - ay, d = b - a, armX = -Math.sin(t), armY = -Math.cos(t);
      near(dx + d * armY, 0, 1e-7, "x"); near(dy - d * armX, 0, 1e-7, "y");
    }
  }
});

test("a many-sided shape gives the same extra turn (corner by corner)", () => {
  // Along each side the circle turns side / radius. At each corner it pivots by the outer angle.
  for (const sides of [3, 4, 60]) {
    const edge = 3 * TAU;
    near((edge + sides * (TAU / sides)) / TAU, simModel({ ratio: 3 }, "around").turns, 1e-9, `${sides} sides`);
  }
});

test("the arrow really points up four times during the lap", () => {
  const p = roll(3, "around"); let ups = 0;
  for (let i = 1; i < p.length; i++) if (Math.floor(p[i][2] / TAU + 1e-6) > Math.floor(p[i - 1][2] / TAU + 1e-6)) ups++;
  assert.equal(ups, 4);
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const k of [undefined, null, "x", -5, 999, 2.2]) {
    const s = simModel({ ratio: k }, v);
    assert.deepEqual(s, simModel({ ratio: k }, v)); assert.ok(s.path.flat().every(Number.isFinite));
  }
});
