// Single source of truth for "falling-slinky": a row of turns joined by springs, let go at the top.
// The numbers of the two Slinkies are from Cross and Wheatland (2012), tables I and II.
// Nothing here tells the bottom to wait. Each turn only feels gravity, its two neighbours and contact.
// Embedded verbatim into the HTML by build.mjs, and imported by scene.mjs for the turn positions.

export const VARIANTS = {
  metal: { label: "Metal Slinky", metal: 1, m: 0.2155, l1: 0.058, N: 86, k: 0.69, xi1: 0.89 },
  plastic: { label: "Plastic Slinky", metal: 0, m: 0.0487, l1: 0.066, N: 39, k: 0.22, xi1: 1 },
};
export const BASE_VARIANT = "metal";

const G = 9.81;
export const TOP = 2.2;         // height of the clamp above the floor, m (chosen for this lesson)
export const HZ = 500;          // stored samples per second
const MOVED = 0.005;      // the bottom "starts to fall" once it is 5 mm lower
const DT = 2e-5, MAX_T = 0.7;

/** The spring at a stiffness given in percent of the measured one. Turns that touch still pull with force f1. */
export function spring(variant, stiffPct) {
  const s = VARIANTS[variant] || VARIANTS[BASE_VARIANT];
  const k = (s.k * stiffPct) / 100;
  const f1 = (s.m * G * (1 - s.xi1) * stiffPct) / 100; // same shape, stiffer wire: f1 grows with k
  const xi1 = 1 - f1 / (s.m * G);                      // share of the mass in the stretched part
  return { ...s, k, f1, xi1 };
}

/** Published formulas: hanging length (eq. 11) and time for the collapse to reach the bottom (eq. 18). */
export const hangingLength = (s) => s.l1 + (s.m * G * s.xi1 ** 2) / (2 * s.k);
export const collapseTime = (s) => Math.sqrt((s.m * s.xi1 ** 3) / (3 * s.k));
/** Speed of the top just after release when turns close at once (eq. 20). */
export const firstTopSpeed = (s) => G * Math.sqrt((s.m * s.xi1) / s.k);

const runs = {};
/** Heights above the floor of every turn, every 1/HZ s, until the bottom lands. */
export function fall(variant, stiffPct) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT;
  return (runs[name + ":" + stiffPct] ||= simulate(spring(name, stiffPct)));
}

function simulate(s) {
  const { N, m, f1 } = s, mt = m / N, kt = s.k * N, pitch = s.l1 / N;
  const kc = 100 * kt, c = 1.2 * Math.sqrt(kc * mt); // stiff, lossy contact: turns clap together and stay
  const y = new Float64Array(N), v = new Float64Array(N), T = new Float64Array(N + 1);
  // Hanging at rest: each gap carries the weight below it.
  y[0] = TOP;
  for (let i = 1; i < N; i++) {
    const extra = (N - i) * mt * G - f1;
    y[i] = y[i - 1] - pitch - extra / (extra > 0 ? kt : kc);
  }
  const bottom0 = y[N - 1];
  const frames = [], top = [], bottom = [], centre = [];
  let waitSec = null, landSec = null;
  const every = Math.round(1 / HZ / DT);
  const total = Math.round(MAX_T / DT);
  for (let n = 0; n <= total; n++) {
    const t = n * DT;
    if (n % every === 0) {
      frames.push(Float32Array.from(y));
      top.push(y[0]); bottom.push(y[N - 1]);
      centre.push(y.reduce((a, b) => a + b, 0) / N);
    }
    if (waitSec === null && bottom0 - y[N - 1] >= MOVED) waitSec = t;
    if (y[N - 1] <= 0) { landSec = t; break; }
    for (let i = 1; i < N; i++) {
      const gap = y[i - 1] - y[i] - pitch;
      T[i] = gap >= 0 ? f1 + kt * gap : Math.min(f1, f1 + kc * gap + c * (v[i - 1] - v[i]));
    }
    for (let i = 0; i < N; i++) {
      v[i] += (-G + ((i > 0 ? T[i] : 0) - (i < N - 1 ? T[i + 1] : 0)) / mt) * DT;
    }
    for (let i = 0; i < N; i++) y[i] += v[i] * DT;
  }
  return { frames, top, bottom, centre, waitSec, landSec, length: TOP - bottom0 };
}

export function simModel(params = {}, variant = BASE_VARIANT) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT;
  const num = (x, d) => (x !== null && Number.isFinite(Number(x)) ? Number(x) : d);
  const stiffPct = Math.max(70, Math.min(300, Math.round(num(params.stiffPct, 100) / 10) * 10));
  const slowBy = Math.max(1, Math.min(40, Math.round(num(params.slowBy, 20))));
  const run = fall(name, stiffPct);
  const waitSec = Number(run.waitSec.toFixed(2));
  return {
    variant: name, metal: VARIANTS[name].metal, stiffPct, slowBy, waitSec,
    ballCm: Math.round(50 * G * run.waitSec ** 2),
    lengthCm: Math.round(run.length * 100),
    watchSec: Number((run.waitSec * slowBy).toFixed(1)),
  };
}
