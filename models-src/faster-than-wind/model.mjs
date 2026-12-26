// Single source of truth for "faster-than-wind": a cart that rolls straight downwind, with no motor and no battery.
// Forces: Drela (2009), "Dead-Downwind Faster Than The Wind Analysis", equations 1 to 11, for a cart on wheels (no wheel slip).
// Size, weight and drag: the report on the Blackbird record that Cavallaro sent to NALSA (2010).
// Own simplification: the propeller works like a screw. For each metre of road it moves "gear" metres through the air
// that passes its disk. That fixes the thrust, which Drela leaves open.
// Embedded verbatim into the HTML by build.mjs, and imported by scene.mjs for the run.

const MPH = 0.44704, FT = 0.3048, LB = 0.45359;
export const WIND = 10 * MPH;                 // m/s, the wind in the record run
export const START = 11 * MPH;                // helpers let go of the cart at this speed
export const RHO = 1.2, G = 9.81;             // air density, gravity
export const DISK = Math.PI * ((17.5 * FT) / 2) ** 2; // propeller 17.5 feet across
export const MASS = 650 * LB, ROLL = 0.02, CDA = 0.3 * 20 * FT ** 2;
export const SWIRL = 0.95;                    // Drela, equation 12
const SAIL_CD = 1.2;                          // drag of a flat plate, for the cart with a sail as big as the disk
export const SECONDS = 240, HZ = 10;

export const VARIANTS = { prop: { label: "Propeller cart", prop: 1 }, sail: { label: "Sail cart", prop: 0 } };
export const BASE_VARIANT = "prop";

/** Forces along the road in newton at cart speed v (m/s). Positive pushes the cart forwards. */
export function forces(name, v, gear, eff) {
  const head = v - WIND; // air speed felt on the cart: negative is wind from behind, positive is wind from ahead
  const drag = -0.5 * RHO * CDA * head * Math.abs(head), roll = v > 0 ? -ROLL * MASS * G : 0;
  if (name === "sail") return { push: -0.5 * RHO * SAIL_CD * DISK * head * Math.abs(head), wheels: 0, drag, roll };
  const disk = gear * v, extra = 2 * (disk - head); // air speed at the disk, and speed added to the air
  const push = RHO * DISK * SWIRL * disk * extra;
  const wheels = push > 0 ? (-push * gear) / eff : -push * gear * eff; // the wheels pay for the shaft power, losses included
  return { push, wheels, drag, roll };
}
export const total = (f) => f.push + f.wheels + f.drag + f.roll;

export function drive(name, gear, eff, start = START, seconds = SECONDS) {
  const speeds = [start], places = [0], dt = 1 / HZ / 5;
  let v = start, x = 0;
  const acc = (s) => total(forces(name, s, gear, eff)) / MASS;
  for (let n = 1; n <= seconds * HZ * 5; n++) {
    const mid = Math.max(0, v + (acc(v) * dt) / 2), next = Math.max(0, v + acc(mid) * dt);
    x += ((v + next) / 2) * dt; v = next;
    if (n % 5 === 0) { speeds.push(v); places.push(x); }
  }
  return { speeds, places };
}
const runs = {};
export const run = (name, gearCm, effPct) => (runs[`${name}:${gearCm}:${effPct}`] ||= drive(name, gearCm / 100, effPct / 100));

export function simModel(params = {}, variant = BASE_VARIANT) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT;
  const num = (x, d) => (x !== null && Number.isFinite(Number(x)) ? Number(x) : d);
  const snap = (x, lo, hi) => Math.max(lo, Math.min(hi, Math.round(x / 5) * 5));
  const gearCm = snap(num(params.gearCm, 65), 30, 80), effPct = snap(num(params.effPct, 80), 50, 90);
  const v = run(name, gearCm, effPct).speeds.at(-1), kmh = Math.round(v * 3.6), ratio = Number((v / WIND).toFixed(1));
  return {
    variant: name, prop: VARIANTS[name].prop, gearCm, effPct, windKmh: Math.round(WIND * 3.6), endKmh: kmh, ratio,
    faster: v > WIND * 1.01 ? 1 : 0, feltKmh: Math.round((v - WIND) * 3.6),
    feltText: v < 0.1 ? "cart stopped" : v > WIND ? `${Math.round((v - WIND) * 3.6)} km/h from ahead` : `${Math.round((WIND - v) * 3.6)} km/h from behind`,
  };
}
