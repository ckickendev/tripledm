// Single source of truth for "bicycle-balance": the linearized Whipple bicycle with the benchmark
// numbers of Meijaard, Papadopoulos, Ruina and Schwab (2007), eqs. (5.3) and (6.1)-(6.4), tables 1 and 2.
//   M q'' + v C1 q' + (g K0 + v^2 K2) q = 0,  q = [lean, steer], both positive to the right.
// Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = {
  free: { label: "Free steering", steerFree: 1 },
  locked: { label: "Locked steering", steerFree: 0 },
};
export const BASE_VARIANT = "free";

const G = 9.81, WHEELBASE = 1.02, TRAIL = 0.08, TILT = Math.PI / 10;
const M = [80.81722, 2.31941332208709, 0.29784188199686];             // symmetric: 11, 12, 22
const K0 = [-80.95, -2.59951685249872, -0.80329488458618];            // symmetric: 11, 12, 22
const K2 = [76.59734589573222, 2.65431523794604];                     // 12, 22 (first column is zero)
const C1 = [33.86641391492494, -0.85035641456978, 1.6854039739756];   // 12, 21, 22 (11 is zero)
const DEG = 180 / Math.PI;
const PUSH = 40 / DEG;      // the push gives this lean rate, rad/s (chosen for this lesson)
const LIMIT = 30;           // degrees of lean or steer where small-angle maths stops being useful
const DT = 1 / 240, END = 10, EVERY = 4;
const WEAVE_SPEED = 4.29238253634111, CAPSIZE_SPEED = 6.02426201538837; // table 2, m/s

/** Characteristic determinant |M x^2 + v C1 x + g K0 + v^2 K2| for a complex root x = [re, im]; zero at an eigenvalue. */
export function characteristic(v, [re, im]) {
  const sq = [re * re - im * im, 2 * re * im];
  const cell = (m, c, k) => [m * sq[0] + c * re + k, m * sq[1] + c * im];
  const mul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
  const a = mul(cell(M[0], 0, G * K0[0]), cell(M[2], v * C1[2], G * K0[2] + v * v * K2[1]));
  const b = mul(cell(M[1], v * C1[0], G * K0[1] + v * v * K2[0]), cell(M[1], v * C1[1], G * K0[1]));
  return [a[0] - b[0], a[1] - b[1]];
}

function accel(s, v, free) {
  const [lean, steer, dLean, dSteer] = s;
  const f1 = -(G * K0[0] * lean + (G * K0[1] + v * v * K2[0]) * steer + v * C1[0] * dSteer);
  if (!free) return [dLean, 0, -(G * K0[0] * lean) / M[0], 0];
  const f2 = -(G * K0[1] * lean + (G * K0[2] + v * v * K2[1]) * steer + v * (C1[1] * dLean + C1[2] * dSteer));
  const det = M[0] * M[2] - M[1] * M[1];
  return [dLean, dSteer, (M[2] * f1 - M[1] * f2) / det, (M[0] * f2 - M[1] * f1) / det];
}

/** Runs one push and returns samples every 1/60 s: lean, steer and heading rate, in degrees and degrees per second. */
export function ride(v, free) {
  let s = [0, 0, PUSH, 0];
  const lean = [0], steer = [0], turn = [0];
  let fellAt = null;
  const plus = (a, k, h) => a.map((x, i) => x + k[i] * h);
  for (let n = 1; n <= END / DT; n++) {
    const a = accel(s, v, free), b = accel(plus(s, a, DT / 2), v, free);
    const c = accel(plus(s, b, DT / 2), v, free), d = accel(plus(s, c, DT), v, free);
    s = s.map((x, i) => x + (DT / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i]));
    if (Math.abs(s[0]) * DEG >= LIMIT || Math.abs(s[1]) * DEG >= LIMIT) { fellAt = n * DT; }
    if (n % EVERY === 0 || fellAt !== null) {
      lean.push(s[0] * DEG);
      steer.push(s[1] * DEG);
      turn.push(((v * s[1] + TRAIL * s[3]) * Math.cos(TILT) * DEG) / WHEELBASE);
    }
    if (fellAt !== null) break;
  }
  return { lean, steer, turn, fellAt };
}

const rides = {};

export function simModel(params = {}, variant = BASE_VARIANT) {
  const spec = VARIANTS[variant] || VARIANTS[BASE_VARIANT];
  const num = (x, d) => (Number.isFinite(Number(x)) ? Number(x) : d);
  const speedKmh = Math.max(0, Math.min(36, Math.round(num(params.speedKmh, 18))));
  const steerFree = num(params.steerFree, spec.steerFree) >= 0.5 ? 1 : 0;
  const v = speedKmh / 3.6;
  const key = steerFree + ":" + speedKmh;
  const path = (rides[key] ||= ride(v, steerFree === 1));
  const outcome = !steerFree || v < WEAVE_SPEED ? "falls" : v < CAPSIZE_SPEED ? "recovers" : "drifts";
  const at5 = path.lean[300];
  return {
    speedKmh, speedMs: Number(v.toFixed(2)), steerFree, outcome,
    result: { falls: "Falls over", recovers: "Stays up", drifts: "Tips slowly" }[outcome],
    fallSec: path.fellAt === null ? -1 : Number(path.fellAt.toFixed(1)),
    peakLean: Number(Math.max(...path.lean.map(Math.abs)).toFixed(1)),
    leanAt5: at5 === undefined ? LIMIT : Number(Math.abs(at5).toFixed(1)),
    path,
  };
}
