import test from "node:test";
import assert from "node:assert/strict";
import { G, LENGTH, shake, simModel, speedNeeded, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const W0 = Math.sqrt(G / LENGTH);

/** Exact test of the small-lean equation: size of the one-period map. Below 2 means stable. */
function trace(m, omega) {   // m = amplitude / length, omega = shake rate / natural rate, no drag
  const T = (2 * Math.PI) / omega, n = 4000, h = T / n, f = (t, x) => (1 - m * omega * omega * Math.cos(omega * t)) * x;
  let sum = 0;
  for (const start of [[1, 0], [0, 1]]) {
    let [x, v] = start;
    for (let i = 0; i < n; i++) {
      const t = i * h, a1 = f(t, x), v2 = v + (h / 2) * a1, a2 = f(t + h / 2, x + (h / 2) * v), v3 = v + (h / 2) * a2;
      const a3 = f(t + h / 2, x + (h / 2) * v2), v4 = v + h * a3, a4 = f(t + h, x + h * v3);
      x += (h / 6) * (v + 2 * v2 + 2 * v3 + v4); v += (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
    }
    sum += start[0] ? x : v;
  }
  return Math.abs(sum);
}
/** Smallest shake size, as a share of the length, that keeps the full equation up. */
function limit(omega, leanDeg, length = LENGTH, seconds = 20) {
  let lo = 0.3 * Math.SQRT2 / omega, hi = 1.6 * Math.SQRT2 / omega;
  const hz = (omega * Math.sqrt(G / length)) / (2 * Math.PI);
  for (let i = 0; i < 11; i++) { const m = (lo + hi) / 2; if (shake({ amp: m * length, hz, leanDeg, length, drag: 0, seconds }).fallS) lo = m; else hi = m; }
  return hi;
}

test("a tiny lean needs A w = sqrt(2 g L), the published rule", () => {
  for (const omega of [10, 14, 20, 30]) near(limit(omega, 0.5) * omega, Math.SQRT2, 0.03, `rate ${omega}`);
});

test("Butikov's examples: 0.690 L stands and 0.675 L falls at 2.236 times the natural rate", () => {
  assert.ok(trace(0.690, 2.236) < 2); assert.ok(trace(0.675, 2.236) > 2);
  const hz = (2.236 * W0) / (2 * Math.PI), go = (m) => shake({ amp: m * LENGTH, hz, leanDeg: 0.05, drag: 0.6, seconds: 12 }).fallS;
  assert.equal(go(0.690), 0); assert.ok(go(0.675) > 0);
});

test("Butikov's example: 20 cm and 100 Hz need more than 3.2 mm", () => {
  near(speedNeeded(0, 0.2) / (2 * Math.PI * 100) * 1000, 3.2, 0.06, "mm");
  assert.ok(shake({ amp: 0.0030, hz: 100, leanDeg: 1, length: 0.2, seconds: 4, drag: 0 }).fallS > 0);
  assert.equal(shake({ amp: 0.0034, hz: 100, leanDeg: 1, length: 0.2, seconds: 4, drag: 0 }).fallS, 0);
});

test("the largest lean follows cos(lean) = 2 g L / (A w)^2", () => {
  // Released from rest at the top of a shake, the slow angle starts A / L * sin(lean) lower, so the shake is kept small.
  for (const lean of [30, 45, 60]) near(limit(60, lean) * 60, Math.SQRT2 / Math.sqrt(Math.cos(lean * Math.PI / 180)), 0.06, `lean ${lean}`);
});

test("lower limit of the Wooster experiment, 25.9 per second natural rate", () => {
  // The report confirms size = 1.414 / rate for rates from about 4 to 10, in its reduced units.
  const length = G / 25.9 ** 2;
  for (const omega of [5, 7, 10]) near(limit(omega, 1, length, 8) / (Math.SQRT2 / omega), 1, 0.08, `rate ${omega}`);
});

test("two seconds are enough to tell, and finer steps agree", () => {
  for (const v of Object.values(VARIANTS)) for (let sizeMm = 5; sizeMm <= 30; sizeMm += 5) for (let hz = 0; hz <= 60; hz += 4) {
    const p = { amp: sizeMm / 1000, hz, leanDeg: v.leanDeg }, a = shake(p).fallS;
    assert.equal(a > 0, shake({ ...p, seconds: 8 }).fallS > 0, `${sizeMm} mm ${hz} Hz`);
    assert.equal(a > 0, shake({ ...p, parts: 40 }).fallS > 0);
  }
});

test("values used in the text", () => {
  const f = (sizeMm, hz, v = "small") => simModel({ sizeMm, hz }, v);
  assert.equal(f(10, 0).outcome, "falls"); assert.equal(f(10, 30).outcome, "stands");
  assert.equal(f(10, 16).outcome, "falls"); near(f(10, 16).baseSpeed, 1.01, 0.001, "speed");
  near(speedNeeded(0), 1.4, 0.005, "needed"); near(f(10, 30).baseSpeed, 1.88, 0.001, "speed");
  assert.deepEqual([22, 24].map((h) => f(10, h).outcome), ["falls", "stands"]);
  assert.deepEqual([24, 26].map((h) => f(10, h, "big").outcome), ["falls", "stands"]);
  assert.deepEqual([44, 46].map((h) => f(5, h).outcome), ["falls", "stands"]);
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const k of [undefined, null, "x", -5, 999, 17.4]) {
    const s = simModel({ sizeMm: k, hz: k }, v);
    assert.deepEqual(s, simModel({ sizeMm: k, hz: k }, v)); assert.ok(s.path.every(Number.isFinite));
  }
});
