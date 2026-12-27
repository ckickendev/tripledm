// Single source of truth for "stubborn-stone": the rattleback, a stone that turns back by itself.
// Full rolling equations without slip and without friction losses, Kondo and Nakanishi (2017), equations 3 to 11.
// Units inside: a = 1 (height of the centre of mass), mass = 1, gravity = 1. Shape and weight are the set "GH" of their table I,
// first used by Garcia and Hubbard (1988). A is OUR choice of real size: 1 cm. Body axes: z points down, y is the long way.
// `u` is the upward direction and `e` a fixed level direction, both seen from the stone. Embedded verbatim into the HTML by build.mjs.

export const G = 9.81, A = 0.01, UNIT = Math.sqrt(A / G); // seconds per unit of time
export const SHAPE = { gamma: 12.28, alpha: 13.04, beta: 1.522, theta: 0.6429, phi: 0.036 };
export const SPIN = 0.1, NUDGE = 0.01, LIMIT = 40; // start spin and start shaking of the paper, seconds that we follow
export const VARIANTS = { stubborn: { label: "Spin it left", way: 1 }, smooth: { label: "Spin it right", way: -1 } };
export const BASE_VARIANT = "stubborn", SKEWS = [0, 0.5, 1, 1.72, 2.5, 3.5, 5];

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A stone with its weight turned by `skew` degrees against its shape. */
export function stone(skew) {
  const { gamma, alpha, beta, theta, phi } = SHAPE, xi = (-skew * Math.PI) / 180, c = Math.cos(xi), s = Math.sin(xi);
  const mix = (p, q) => [c * c * p + s * s * q, c * s * (p - q), s * s * p + c * c * q]; // R diag(p, q) R^-1 as xx, xy, yy
  return { I: [alpha - 1, beta - 1, gamma], B: mix(theta, phi), Q: mix(1 / theta, 1 / phi), xi };
}
/** Contact point below the stone, from the centre of mass (equations 5 and 8). */
export function contact(k, u) {
  const x = (k.Q[0] * u[0] + k.Q[1] * u[1]) / u[2], y = (k.Q[1] * u[0] + k.Q[2] * u[1]) / u[2];
  return [x, y, 1 - (k.B[0] * x * x + 2 * k.B[1] * x * y + k.B[2] * y * y) / 2];
}
/** Rates of [omega, u, e] (equations 10 and 11). */
function rates(k, s) {
  const w = [s[0], s[1], s[2]], u = [s[3], s[4], s[5]], e = [s[6], s[7], s[8]], r = contact(k, u), du = cross(u, w);
  const p = (du[0] * u[2] - u[0] * du[2]) / (u[2] * u[2]), q = (du[1] * u[2] - u[1] * du[2]) / (u[2] * u[2]);
  const dx = k.Q[0] * p + k.Q[1] * q, dy = k.Q[1] * p + k.Q[2] * q;
  const dr = [dx, dy, -(r[0] * (k.B[0] * dx + k.B[1] * dy) + r[1] * (k.B[1] * dx + k.B[2] * dy))];
  const a = cross(dr, w), b = cross(w, cross(r, w)), t = cross(r, [a[0] + b[0] + u[0], a[1] + b[1] + u[1], a[2] + b[2] + u[2]]);
  const g = cross(w, [k.I[0] * w[0], k.I[1] * w[1], k.I[2] * w[2]]), f = [t[0] - g[0], t[1] - g[1], t[2] - g[2]];
  // (I + r^2 - r r) dw = f
  const n = dot(r, r), m = [k.I[0] + n - r[0] * r[0], -r[0] * r[1], -r[0] * r[2], k.I[1] + n - r[1] * r[1], -r[1] * r[2], k.I[2] + n - r[2] * r[2]];
  const c0 = m[3] * m[5] - m[4] * m[4], c1 = m[2] * m[4] - m[1] * m[5], c2 = m[1] * m[4] - m[2] * m[3], d = m[0] * c0 + m[1] * c1 + m[2] * c2;
  const c3 = m[0] * m[5] - m[2] * m[2], c4 = m[1] * m[2] - m[0] * m[4], c5 = m[0] * m[3] - m[1] * m[1], de = cross(e, w);
  return [(c0 * f[0] + c1 * f[1] + c2 * f[2]) / d, (c1 * f[0] + c3 * f[1] + c4 * f[2]) / d, (c2 * f[0] + c4 * f[1] + c5 * f[2]) / d, ...du, ...de];
}
export function advance(k, s, dt) {
  const at = (r, q) => s.map((v, i) => v + r[i] * q);
  const a = rates(k, s), b = rates(k, at(a, dt / 2)), c = rates(k, at(b, dt / 2)), d = rates(k, at(c, dt));
  return s.map((v, i) => v + ((a[i] + 2 * b[i] + 2 * c[i] + d[i]) * dt) / 6);
}
export const spin = (s) => s[0] * s[3] + s[1] * s[4] + s[2] * s[5];
export function energy(k, s) {
  const w = [s[0], s[1], s[2]], u = [s[3], s[4], s[5]], r = contact(k, u), v = cross(r, w);
  return (k.I[0] * w[0] ** 2 + k.I[1] * w[1] ** 2 + k.I[2] * w[2] ** 2 + dot(v, v)) / 2 - dot(r, u);
}
/** The two ways to rock, from equations 20 to 24: squared frequency and direction of the shaking. */
export function rocking(k) {
  const { alpha, beta } = SHAPE, h11 = (k.Q[2] - 1) / alpha, h22 = (k.Q[0] - 1) / beta, h12 = -k.Q[1] / Math.sqrt(alpha * beta);
  const mid = (h11 + h22) / 2, half = Math.hypot((h11 - h22) / 2, h12);
  const mode = (w2) => { const v = Math.abs(h12) < 1e-12 ? (Math.abs(h11 - w2) < 1e-9 ? [1, 0] : [0, 1]) : [h12, w2 - h11], x = v[0] / Math.sqrt(alpha), y = v[1] / Math.sqrt(beta), n = Math.hypot(x, y) * (Math.abs(x) > Math.abs(y) ? Math.sign(x) : Math.sign(y)); return { w2, dir: [x / n, y / n] }; };
  return { pitch: mode(mid + half), roll: mode(mid - half) };
}
/** Start of the paper: level stone, a spin and a tiny shake in the way that will grow. */
export function begin(k, way, ni = SPIN, nudge = NUDGE) {
  const m = rocking(k), d = way > 0 ? m.pitch.dir : m.roll.dir;
  return [nudge * d[0], nudge * d[1], -way * ni, 0, 0, -1, 1, 0, 0];
}
/** The formula of Garcia and Hubbard for the first turn, as written in equations 39, 40 and 54 to 58. */
export function formula(skew, way) {
  const k = stone(skew), { alpha, beta, theta, phi, gamma } = SHAPE, m = rocking(k), d = (way > 0 ? m.pitch : m.roll);
  const K = (-0.5 * Math.sin(2 * k.xi) * (1 / beta - 1 / alpha) * (1 / phi - 1 / theta) * d.w2) / (m.pitch.w2 - m.roll.w2);
  const n0 = Math.sqrt(SPIN ** 2 + (alpha * (NUDGE * d.dir[0]) ** 2 + beta * (NUDGE * d.dir[1]) ** 2) / gamma);
  return Math.log((n0 + SPIN) / (n0 - SPIN)) / (n0 * K);
}

const STEP = 0.04, cache = new Map();
/** Follows the stone for LIMIT seconds. Rows: seconds, turns per minute (plus = left). */
export function follow(skew, way) {
  const key = `${skew}:${way}`;
  if (cache.has(key)) return cache.get(key);
  const k = stone(skew), rows = [], total = Math.round(LIMIT / UNIT / STEP);
  let s = begin(k, way), back = null, shake = 0, last = spin(s);
  for (let i = 0; i <= total; i++) {
    const n = spin(s);
    if (i % 60 === 0) rows.push([i * STEP * UNIT, (n / UNIT) * (30 / Math.PI)]);
    if (back === null && n * last < 0) back = i * STEP * UNIT;
    last = n;
    if (back === null || i * STEP * UNIT < back * 1.3) shake = Math.max(shake, Math.acos(Math.min(1, -s[5]))); // up to the first turn
    s = advance(k, s, STEP);
  }
  const out = { rows, back, shake: (shake * 180) / Math.PI };
  cache.set(key, out);
  return out;
}

export function simModel(params = {}, variant = BASE_VARIANT) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT, way = VARIANTS[name].way;
  const x = params.skew, n = x !== null && Number.isFinite(Number(x)) ? Number(x) : 1.72;
  const skew = SKEWS.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a), 1.72), f = follow(skew, way);
  return {
    variant: name, way, skew, turns: f.back === null ? 0 : 1, turnTime: f.back === null ? 0 : Number(f.back.toFixed(1)), shake: Math.round(f.shake),
    turnText: f.back === null ? `not in ${LIMIT} s` : `after ${f.back.toFixed(1)} s`, shakeText: `${Math.round(f.shake)}°`,
  };
}
