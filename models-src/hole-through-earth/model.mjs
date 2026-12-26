// Single source of truth for "hole-through-earth": a fall without friction along a straight tunnel.
// Density: PREM, the Preliminary Reference Earth Model, Dziewonski and Anderson (1981), table I, in g/cm3 with x = r / 6371 km.
// Pull at radius r: G M(r) / r^2, where M(r) is only the mass below r. Checked against Klotz (2013).
// Embedded verbatim into the HTML by build.mjs, and imported by scene.mjs for the run.

export const R = 6371, G = 6.6743e-11; // km, SI
/** Outer radius in km, then the polynomial of the density. */
export const PREM = [
  [1221.5, [13.0885, 0, -8.8381]],
  [3480, [12.5815, -1.2638, -3.6426, -5.5281]],
  [5701, [7.9565, -6.4761, 5.5283, -3.0807]],
  [5771, [5.3197, -1.4836]],
  [5971, [11.2494, -8.0298]],
  [6151, [7.1089, -3.8045]],
  [6346.6, [2.691, 0.6924]],
  [6356, [2.9]], [6368, [2.6]], [6371, [1.02]],
];

export const density = (r) => (PREM.find(([out]) => r <= out) ?? PREM.at(-1))[1].reduce((sum, c, n) => sum + c * (r / R) ** n, 0);

/** Mass below r, in kg: each polynomial term is integrated exactly over the shells. */
export function massBelow(r) {
  let sum = 0, inner = 0;
  for (const [out, poly] of PREM) {
    const a = inner / R, b = Math.min(r, out) / R;
    poly.forEach((c, n) => { sum += (c * (b ** (n + 3) - a ** (n + 3))) / (n + 3); });
    if (r <= out) break;
    inner = out;
  }
  return 4 * Math.PI * sum * 1000 * (R * 1000) ** 3;
}
export const EARTH_MASS = massBelow(R);

export const VARIANTS = { real: { label: "Real Earth", real: 1 }, uniform: { label: "Same density everywhere", real: 0 } };
export const BASE_VARIANT = "real";

const SURFACE = (G * EARTH_MASS) / (R * 1000) ** 2;
/** Pull towards the centre in m/s2. */
export const pull = {
  real: (r) => (r > 0 ? (G * massBelow(r)) / (r * 1000) ** 2 : 0),
  uniform: (r) => (SURFACE * r) / R, // same total mass, spread evenly
};

export const EVERY = 5; // seconds between stored samples
/** Falls from rest at one mouth to the middle of a straight tunnel. The second half is the mirror image. */
export function drop(g, groundKm) {
  const half = Math.min(Math.PI / 2, groundKm / (2 * R));
  const near = R * Math.cos(half), start = R * Math.sin(half); // km from the centre to the tunnel, half its length
  const f = (s) => { const r = Math.hypot(s, near); return r > 0 ? (-g(r) * s) / r / 1000 : 0; };
  const dt = 1;
  let s = start, v = 0, t = 0, midSec = 0;
  const path = [s];
  while (true) {
    const v1 = v, a1 = f(s), v2 = v + (a1 * dt) / 2, a2 = f(s + (v1 * dt) / 2), v3 = v + (a2 * dt) / 2, a3 = f(s + (v2 * dt) / 2), v4 = v + a3 * dt, a4 = f(s + v3 * dt);
    const next = s + (dt / 6) * (v1 + 2 * v2 + 2 * v3 + v4), nv = v + (dt / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
    if (next <= 0) { midSec = t + s / ((-v - nv) / 2); v = nv; break; }
    s = next; v = nv; t += dt;
    if (t % EVERY === 0) path.push(s);
  }
  return { near, start, tripSec: 2 * midSec, topKmS: -v, path };
}

const runs = {};
export function trip(variant, groundKm) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT;
  return (runs[`${name}:${groundKm}`] ||= drop(pull[name], groundKm >= 20000 ? 1e6 : groundKm)); // 20000 km stands for the exact other side, 20015 km
}
/** Place in the tunnel at time t: km from the middle, positive on the side of the start. */
export function place(run, t) {
  const at = (u) => { const f = u / EVERY, i = Math.floor(f), a = run.path[Math.min(i, run.path.length - 1)], b = run.path[i + 1] ?? 0; return i >= run.path.length - 1 ? Math.max(0, a * (1 - (u - i * EVERY) / Math.max(1e-6, run.tripSec / 2 - i * EVERY))) : a + (b - a) * (f - i); };
  const u = Math.max(0, Math.min(run.tripSec, t));
  return u <= run.tripSec / 2 ? at(u) : -at(run.tripSec - u);
}

export function simModel(params = {}, variant = BASE_VARIANT) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT;
  const num = (x, d) => (x !== null && Number.isFinite(Number(x)) ? Number(x) : d);
  const groundKm = Math.max(1000, Math.min(20000, Math.round(num(params.groundKm, 20000) / 500) * 500));
  const run = trip(name, groundKm);
  const sec = Math.round(run.tripSec);
  return {
    variant: name, real: VARIANTS[name].real, groundKm, tripSec: sec, tripMin: Number((sec / 60).toFixed(1)),
    tripText: `${Math.floor(sec / 60)} min ${sec % 60} s`,
    topKmS: Number(run.topKmS.toFixed(1)), deepKm: Math.round((R - run.near) / 10) * 10, tunnelKm: Math.round((2 * run.start) / 10) * 10,
  };
}
