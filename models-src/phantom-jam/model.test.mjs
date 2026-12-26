import test from "node:test";
import assert from "node:assert/strict";
import { A, B, breaksDown, drive, H0, HZ, jamSpeed, LENGTH, run, SECONDS, simModel, V0, VARIANTS, wish } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const REACT = VARIANTS.tested.react;

test("mean gap and top speed match the paper: 10.7 m with 30 cars, about 10.4 m/s", () => {
  near(LENGTH / 30, 10.7, 0.05, "gap");
  near(wish(100), A + V0, 1e-6, "top speed");
  assert.equal(wish(H0), V0);
});

test("the change comes between 25 and 28 cars, as in the test of 2013", () => {
  for (let n = 10; n <= 27; n++) assert.equal(breaksDown(n, REACT), false, `${n}`);
  for (let n = 28; n <= 40; n++) assert.equal(breaksDown(n, REACT), true, `${n}`);
});

test("the calculated drive agrees with the published rule for every number of cars and every nudge", () => {
  for (const v of Object.keys(VARIANTS)) for (let cars = 10; cars <= 40; cars++) for (const nudgeCm of [10, 50, 100])
    assert.equal(simModel({ cars, nudgeCm }, v).jam === 1, breaksDown(cars, VARIANTS[v].react), `${v} ${cars} ${nudgeCm}`);
});

test("27 cars calm down and 28 cars jam, also when the drive is much longer", () => {
  const end = (n) => drive(n, 100, REACT, 1500).speeds.at(-1);
  assert.ok(Math.max(...end(27)) - Math.min(...end(27)) < 0.05);
  assert.ok(Math.max(...end(28)) - Math.min(...end(28)) > 9);
});

test("jam cars stand still, free cars drive near 10.2 m/s, as at the two cusps in table 4", () => {
  const last = run("tested", 30, 50).speeds.slice(-60 * HZ).flatMap((s) => [...s]);
  near(Math.min(...last), 0, 0.4, "slow"); near(Math.max(...last), 10.2, 0.2, "fast");
});

test("the jam moves backward, a little slower than the measured 5.5 to 6.3 m/s", () => {
  for (const n of [30, 34, 40]) near(jamSpeed(run("tested", n, 50)), -4.5, 0.4, `${n}`);
});

test("cars never touch and never overtake, and smaller time steps change nothing", () => {
  for (const n of [28, 30, 34, 40]) for (const x of run("tested", n, 100).places)
    for (let i = 0; i < n; i++) assert.ok((i + 1 < n ? x[i + 1] : x[0] + LENGTH) - x[i] > 3.885);
  const a = run("tested", 30, 50).places[40 * HZ];
  // an independent, plain Euler run with steps of 0.5 ms
  const N = 30, x = Array.from({ length: N }, (_, i) => (i * LENGTH) / N), v = x.map(() => wish(LENGTH / N));
  x[0] -= 0.5;
  for (let n = 0; n < 80000; n++) {
    const acc = x.map((e, i) => REACT * (5.5 * Math.tanh(0.37 * ((i + 1 < N ? x[i + 1] : x[0] + LENGTH) - e - 9.1)) + 4.9 - v[i]));
    for (let i = 0; i < N; i++) { x[i] += v[i] * 0.0005; v[i] += acc[i] * 0.0005; }
  }
  for (let i = 0; i < N; i++) near(a[i], x[i], 0.1, `car ${i}`);
});

test("on its first way round, the dip in speed grows from car to car at 30 cars and shrinks at 25", () => {
  const dip = (n, back) => { const r = run("tested", n, 50), i = n - back; let m = 99; for (let k = 0; k < 27 * HZ; k++) m = Math.min(m, r.speeds[k][i]); return r.speeds[0][i] - m; };
  assert.ok(dip(30, 15) > dip(30, 10) && dip(30, 10) > dip(30, 5));
  assert.ok(dip(25, 15) < dip(25, 10) && dip(25, 10) < dip(25, 5));
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const x of [undefined, null, "x", -5, 999]) {
    const s = simModel({ cars: x, nudgeCm: x }, v);
    assert.deepEqual(s, simModel({ cars: x, nudgeCm: x }, v));
    for (const n of Object.values(s)) assert.ok(typeof n === "string" || Number.isFinite(n));
  }
  assert.equal(run("tested", 30, 50).places.length, SECONDS * HZ + 1);
});
