import test from "node:test";
import assert from "node:assert/strict";
import { G, HEAVY, height, hit, simModel, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("matches equation 13 of Bartz with no gap", () => {
  for (const heavy of HEAVY) for (const e of [0.5, 0.75, 0.816, 1]) {
    const mu = 1 / heavy;
    if (e * e + 2 * e > mu) near(height(hit(1, heavy, e).small), ((e * e + 2 * e - mu) / (1 + mu)) ** 2, 1e-12, `${heavy} ${e}`);
  }
});
test("the ideal limit is three times the speed and nine times the height", () => {
  near(hit(1, 1e9, 1).small, 3, 1e-6, "speed"); near(height(hit(1, 1e9, 1).small), 9, 1e-5, "height");
  assert.ok(simModel({ heavy: 100, bounce: 100 }).topM < 9);
});
test("momentum is kept and the hit keeps the chosen bounciness", () => {
  for (const heavy of HEAVY) for (const e of [0.5, 0.75, 1]) {
    const a = hit(1, heavy, e), mu = 1 / heavy;
    near(a.big + mu * a.small, e - mu, 1e-12, "momentum"); near(a.small - a.big, e * (e + 1), 1e-12, "restitution");
    assert.ok(a.big ** 2 + mu * a.small ** 2 <= 1 + mu + 1e-12, "energy never grows");
  }
});
test("near the measured 3 m for a tennis ball on a basketball (10 times heavier, 1 m)", () => {
  near(simModel({ heavy: 10, bounce: 75 }).topM, 3, 0.3, "3 m");
});
test("equal balls do not work, and alone the small ball never beats the drop", () => {
  assert.equal(simModel({ heavy: 1, bounce: 75 }).higher, 0);
  for (let b = 50; b <= 100; b += 5) assert.equal(simModel({ bounce: b }, "alone").higher, 0);
});

/** Bartz, equations 16 to 18 and 21: both balls are damped springs and may touch at the same time. */
function springs(mu, e, delay) {
  const root = Math.log(1 / e), pair = mu / (1 + mu);
  // damping that gives this restitution, by bisection on the free bounce of one contact with reduced mass m
  const free = (m, z) => { let x = 0, v = -1; const dt = 2e-4; for (let n = 0; n < 4e5; n++) { const f = Math.max(0, -x - 2 * z * v); v += (f / m) * dt; x += v * dt; if (n > 2 && (f === 0 || x > 0)) return v; } return v; };
  const damp = (m) => { let lo = 0, hi = Math.sqrt(m); for (let i = 0; i < 24; i++) { const z = (lo + hi) / 2; if (free(m, z) > e) lo = z; else hi = z; } return (lo + hi) / 2; };
  const zf = damp(1), zp = damp(pair), g = 1e-4, H = 1, vi = Math.sqrt(2 * g * H), contact = Math.PI; // time unit sqrt(m1/k)
  const gap = delay * contact * vi;
  let x1 = 0, x2 = gap, v1 = -vi, v2 = -vi, top = -1; const dt = 5e-4;
  for (let n = 0; n < 6e7; n++) {
    const f01 = Math.max(0, -x1 - 2 * zf * v1) * (x1 < 0 ? 1 : 0), f12 = Math.max(0, x1 - x2 - 2 * zp * (v2 - v1)) * (x2 < x1 ? 1 : 0);
    v1 += (-g + f01 - f12) * dt; v2 += (-g + f12 / mu) * dt; x1 += v1 * dt; x2 += v2 * dt;
    if (v2 > 0 && x2 > x1 + 0.02 && x1 > 0) { top = x2 + v2 * v2 / (2 * g); break; }
  }
  void root;
  return top / H;
}
test("a full spring model agrees within 6 percent when the balls touch one after the other", () => {
  for (const [heavy, e] of [[10, 0.75], [20, 0.8], [5, 0.9]]) {
    const simple = height(hit(1, heavy, e).small), full = springs(1 / heavy, e, 1.0);
    near(full / simple, 1, 0.06, `${heavy} ${e}`);
  }
});
test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const x of [undefined, null, "x", -5, 999]) {
    const s = simModel({ heavy: x, bounce: x }, v);
    assert.deepEqual(s, simModel({ heavy: x, bounce: x }, v));
    for (const n of Object.values(s)) assert.ok(typeof n === "string" || Number.isFinite(n));
  }
  assert.ok(G > 9);
});
