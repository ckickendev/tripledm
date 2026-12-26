// Single source of truth for "space-wingnut": a free rigid body, solved with Euler's equations.
//   I1 w1' = (I2 - I3) w2 w3, and the same with the numbers moved round. No force and no twist act on it.
// The three moments of inertia are worked out from the shape that scene.mjs draws. The nut is made up, not measured.
// Embedded verbatim into the HTML by build.mjs. scene.mjs imports the shape and the run.

/** Shape in millimetres. x runs along the wings, y through their thickness, z along the screw hole. */
export const NUT = {
  hub: { rOuter: 10, rInner: 5, height: 10 },
  thick: 4,
  // Outline of the right wing in the x-z plane. The left wing is its mirror image.
  wing: [[8, 0], [13, 1], [20, 7], [26, 15], [27, 20], [24, 23], [19, 22], [14, 16], [8, 10]],
};

/** Area, centre and second moments of a flat outline. */
function outline(p) {
  let a = 0, x = 0, z = 0, xx = 0, zz = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length], c = x0 * z1 - x1 * z0;
    a += c / 2; x += (c * (x0 + x1)) / 6; z += (c * (z0 + z1)) / 6;
    xx += (c * (x0 * x0 + x0 * x1 + x1 * x1)) / 12; zz += (c * (z0 * z0 + z0 * z1 + z1 * z1)) / 12;
  }
  return { a, x: x / a, z: z / a, xx, zz };
}

/** Mass (as volume), balance height and moments about x, y, z through the balance point. */
export function body(nut = NUT) {
  const { rOuter: R, rInner: r, height: h } = nut.hub, w = outline(nut.wing), t = nut.thick;
  const mh = Math.PI * (R * R - r * r) * h, mw = 2 * w.a * t, m = mh + mw;
  const cz = (mh * (h / 2) + mw * w.z) / m;
  const xx = (mh * (R * R + r * r)) / 4 + 2 * t * w.xx;
  const yy = (mh * (R * R + r * r)) / 4 + (mw * t * t) / 12;
  const zz = (mh * h * h) / 3 + 2 * t * w.zz - m * cz * cz;
  return { m, cz, I: [yy + zz, xx + zz, xx + yy] };
}
export const { cz: BALANCE, I: INERTIA } = body();

export const VARIANTS = {
  thread: { label: "Around the hole", axis: 2, toward: 0 },
  wings: { label: "Along the wings", axis: 0, toward: 2 },
  flat: { label: "Like a propeller", axis: 1, toward: 2 },
};
export const BASE_VARIANT = "thread";
export const HZ = 120, SECONDS = 20;
const SUB = 8;

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Change of the angular momentum M, seen from the turning body. */
const euler = (M, I) => cross(M, [M[0] / I[0], M[1] / I[1], M[2] / I[2]]);
/** Change of the attitude q = [x, y, z, w] for a turning rate w given in the body. */
const turn = ([x, y, z, w], [a, b, c]) => [(w * a + y * c - z * b) / 2, (w * b + z * a - x * c) / 2, (w * c + x * b - y * a) / 2, (-x * a - y * b - z * c) / 2];

/** One Runge-Kutta step of the state [M, q]. */
export function advance([M, q], I, dt) {
  const f = ([m, p]) => [euler(m, I), turn(p, [m[0] / I[0], m[1] / I[1], m[2] / I[2]])];
  const plus = (s, k, h) => s.map((v, i) => v.map((e, j) => e + k[i][j] * h));
  const s = [M, q], a = f(s), b = f(plus(s, a, dt / 2)), c = f(plus(s, b, dt / 2)), d = f(plus(s, c, dt));
  return s.map((v, i) => v.map((e, j) => e + (dt / 6) * (a[i][j] + 2 * b[i][j] + 2 * c[i][j] + d[i][j])));
}
/** A body vector seen from outside. */
export function toSpace([x, y, z, w], v) {
  const t = cross([x, y, z], v).map((e) => 2 * e), u = cross([x, y, z], t);
  return v.map((e, i) => e + w * t[i] + u[i]);
}
export const energy = (M, I) => (M[0] ** 2 / I[0] + M[1] ** 2 / I[1] + M[2] ** 2 / I[2]) / 2;

const runs = {};
/** Attitude 120 times a second, and the angle between the chosen axis and the fixed spin direction. */
export function spin(variant, tiltDeg, turns) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT;
  return (runs[`${name}:${tiltDeg}:${turns}`] ||= simulate(VARIANTS[name], tiltDeg, turns));
}
function simulate({ axis, toward }, tiltDeg, turns) {
  const I = INERTIA, a = (tiltDeg * Math.PI) / 180, L = I[axis] * 2 * Math.PI * turns;
  let M = [0, 0, 0];
  M[axis] = L * Math.cos(a); M[toward] = L * Math.sin(a);
  // Start so that the spin direction (angular momentum) points along +Y in space.
  const u = M.map((e) => e / L), c = cross(u, [0, 1, 0]);
  let q = [...c, 1 + u[1]];
  const n0 = Math.hypot(...q);
  q = q.map((e) => e / n0);
  const attitude = [q], angle = [], flips = [];
  const lean = () => (Math.acos(Math.max(-1, Math.min(1, M[axis] / L))) * 180) / Math.PI;
  angle.push(lean());
  const dt = 1 / HZ / SUB;
  for (let n = 1; n <= SECONDS * HZ * SUB; n++) {
    const before = M[axis];
    [M, q] = advance([M, q], I, dt);
    if (before * M[axis] < 0) flips.push((n - 1 + before / (before - M[axis])) * dt);
    if (n % SUB === 0) { attitude.push(q); angle.push(lean()); }
  }
  return { attitude, angle, flips, M, q, L };
}

export function simModel(params = {}, variant = BASE_VARIANT) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT;
  const num = (x, d) => (x !== null && Number.isFinite(Number(x)) ? Number(x) : d);
  const tiltDeg = Number(Math.max(0.1, Math.min(5, num(params.tiltDeg, 1))).toFixed(1));
  const turns = Math.max(0.5, Math.min(3, Math.round(num(params.turns, 1) * 2) / 2));
  const { flips, angle } = spin(name, tiltDeg, turns);
  const n = flips.length;
  return {
    variant: name, axisNo: VARIANTS[name].axis, tiltDeg, turns, flips: n,
    firstSec: n ? Number(flips[0].toFixed(1)) : -1,
    everySec: n > 1 ? Number(((flips[n - 1] - flips[0]) / (n - 1)).toFixed(1)) : -1,
    mostDeg: Math.round(Math.max(...angle)),
  };
}
