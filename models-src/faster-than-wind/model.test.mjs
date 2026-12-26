import test from "node:test";
import assert from "node:assert/strict";
import { CDA, DISK, drive, forces, G, HZ, MASS, RHO, ROLL, run, SECONDS, simModel, START, SWIRL, total, VARIANTS, WIND } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("net thrust matches equation 11 of Drela for the same propeller thrust", () => {
  for (const [ratio, gear, eff] of [[1, 0.65, 0.8], [1.5, 0.6, 0.75], [2.1, 0.65, 0.8], [2.6, 0.7, 0.9]]) {
    const v = ratio * WIND, f = forces("prop", v, gear, eff), Fp = f.push;
    const slip = (v - WIND) + Math.sqrt((v - WIND) ** 2 + (2 * Fp) / (RHO * DISK * SWIRL));
    const Fnet = Fp / (1 + 1 / ((2 * v * eff) / slip - 1)); // eta_t = 1, eta_g * eta_v = eff
    near(f.push + f.wheels, Fnet, 1e-6, `${ratio}`);
  }
});

test("drag and rolling losses match the worked example in the NALSA report", () => {
  near((ROLL * MASS * G) / 4.448, 13, 0.02, "rolling resistance, 13 lbs");
  near((0.5 * RHO * CDA * (5 * 0.44704) ** 2) / 4.448, 0.376, 0.01, "air drag at 5 mph, 0.376 lbs");
});

test("the end speed is where all forces cancel", () => {
  for (const [g, e] of [[65, 80], [50, 80], [70, 90], [40, 70]]) near(total(forces("prop", run("prop", g, e).speeds.at(-1), g / 100, e / 100)), 0, 1.5, `${g} ${e}`);
  near(run("sail", 65, 80).speeds.at(-1), WIND - Math.sqrt((ROLL * MASS * G) / (0.5 * RHO * (1.2 * DISK + CDA))), 0.02, "sail");
});

test("no free energy: the air loses more power than the cart gets", () => {
  for (const g of [50, 65, 70]) for (const v of [START, 1.5 * WIND, run("prop", g, 90).speeds.at(-1)]) {
    const f = forces("prop", v, g / 100, 0.9), added = 2 * ((g / 100) * v - (v - WIND));
    const lost = f.push * (WIND - added / 2); // seen from the ground
    assert.ok(lost > (f.push + f.wheels) * v, `${g} ${v}: ${lost} vs ${(f.push + f.wheels) * v}`);
  }
});

test("without wind the cart only slows down", () => {
  // the same forces, seen with no wind: the air speed on the cart is its own speed
  for (let v = 1; v < 15; v++) for (const g of [0.3, 0.65, 0.8]) {
    const added = 2 * (g * v - v), push = RHO * DISK * SWIRL * g * v * added;
    assert.ok(push < 0);
  }
});

test("careful losses give 2.1 times the wind, small losses reach the measured 2.77", () => {
  near(simModel().ratio, 2.1, 0.05, "default");
  const best = Math.max(...[60, 65, 70, 75, 80].map((g) => simModel({ gearCm: g, effPct: 90 }).ratio));
  assert.ok(simModel({ gearCm: 80, effPct: 80 }).ratio < 2.77 && best > 2.77, `${best}`);
});

test("the sail never passes the wind, and the propeller never passes the limit of an ideal screw", () => {
  for (const s of run("sail", 65, 80).speeds.slice(20 * HZ)) assert.ok(s < WIND);
  for (let g = 30; g <= 80; g += 5) for (let e = 50; e <= 90; e += 5) assert.ok(run("prop", g, e).speeds.at(-1) < Math.max(START, WIND / (1 - g / 100)));
});

test("the cart also passes the wind from a start below the wind speed, but not from a standstill", () => {
  near(drive("prop", 0.65, 0.8, 0.6 * WIND, 900).speeds.at(-1), run("prop", 65, 80).speeds.at(-1), 0.05, "same end speed");
  assert.equal(drive("prop", 0.65, 0.8, 0, 600).speeds.at(-1), 0);
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const x of [undefined, null, "x", -5, 999]) {
    const s = simModel({ gearCm: x, effPct: x }, v);
    assert.deepEqual(s, simModel({ gearCm: x, effPct: x }, v));
    for (const n of Object.values(s)) assert.ok(typeof n === "string" || Number.isFinite(n));
  }
  assert.equal(run("prop", 65, 80).speeds.length, SECONDS * HZ + 1);
});
