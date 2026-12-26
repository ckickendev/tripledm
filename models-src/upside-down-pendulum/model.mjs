// Single source of truth for "upside-down-pendulum": a rigid pendulum on a base that shakes straight up and down.
// Full equation for the angle p from upright, with base height A cos(wt):
//   p'' = (g - A w^2 cos(wt)) / L * sin(p) - DRAG * p'
// Without drag this is the equation in Krondorfer et al. (2025) and Butikov, turned to measure from the top.
// Nothing in the equation looks at the lean to steer the base. Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = {
  small: { label: "Small lean", leanDeg: 10 },
  big: { label: "Big lean", leanDeg: 45 },
};
export const BASE_VARIANT = "small";
export const G = 9.81, LENGTH = 0.1, DRAG = 0.6, RUN_S = 2, SAMPLE_S = 0.001;
const RAD = Math.PI / 180;

/** Runge-Kutta run of the full equation. Lengths in metres, rates per second. */
export function shake({ amp, hz, leanDeg, length = LENGTH, drag = DRAG, seconds = RUN_S, parts = 10 }) {
  const w = 2 * Math.PI * hz, dt = SAMPLE_S / parts, path = [];
  const acc = (t, p, v) => ((G - amp * w * w * Math.cos(w * t)) / length) * Math.sin(p) - drag * v;
  let p = leanDeg * RAD, v = 0, fallS = 0, late = 0;
  const n = Math.round(seconds / dt);
  for (let i = 0; i <= n; i++) {
    const t = i * dt;
    if (i % parts === 0) path.push(p / RAD);
    if (!fallS && Math.abs(p) > Math.PI / 2) fallS = t;
    if (t > 0.8 * seconds) late = Math.max(late, Math.abs(p) / RAD);
    const h = dt / 2, a1 = acc(t, p, v), v2 = v + h * a1, a2 = acc(t + h, p + h * v, v2), v3 = v + h * a2;
    const a3 = acc(t + h, p + h * v2, v3), v4 = v + dt * a3, a4 = acc(t + dt, p + dt * v3, v4);
    p += (dt / 6) * (v + 2 * v2 + 2 * v3 + v4); v += (dt / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
  }
  return { path, fallS, late };
}

/** Published rule: the top speed of the base must beat this for the pendulum to come back from a lean. */
export const speedNeeded = (leanDeg = 0, length = LENGTH) => Math.sqrt((2 * G * length) / Math.cos(leanDeg * RAD));

const cache = {};
export function simModel(params = {}, variant = BASE_VARIANT) {
  const spec = VARIANTS[variant] || VARIANTS[BASE_VARIANT];
  const num = (v, d) => (Number.isFinite(Number(v ?? NaN)) ? Number(v) : d);
  const snap = (v, lo, hi, step) => Math.max(lo, Math.min(hi, Math.round(v / step) * step));
  const sizeMm = snap(num(params.sizeMm, 10), 5, 30, 5), hz = snap(num(params.hz, 30), 0, 60, 2);
  const leanDeg = num(params.leanDeg, spec.leanDeg) > 27 ? 45 : 10;
  return (cache[`${sizeMm}:${hz}:${leanDeg}`] ||= run(sizeMm, hz, leanDeg));
}

function run(sizeMm, hz, leanDeg) {
  const r = shake({ amp: sizeMm / 1000, hz, leanDeg }), stands = r.fallS === 0;
  return {
    sizeMm, hz, leanDeg, outcome: stands ? "stands" : "falls", result: stands ? "Stays up" : "Falls over",
    baseSpeed: Number(((2 * Math.PI * hz * sizeMm) / 1000).toFixed(2)), needSpeed: Number(speedNeeded(leanDeg).toFixed(2)),
    fallS: Number(r.fallS.toFixed(2)), lateDeg: Math.round(r.late), path: r.path,
  };
}
