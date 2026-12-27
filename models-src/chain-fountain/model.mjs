// Single source of truth for "chain-fountain": a chain that runs out of a jar and jumps above it.
// Theory of Biggins and Warner (2013) and Biggins (2014). ALPHA is the push from the pile in the jar, BETA the small pull at the
// floor, both as a part of (mass per metre) x speed^2. The values fit the author's own ball chain. MEASURED holds the eight
// points of figure 2 (2013), read from the drawing: drop and rise in metres. Whether a push from the jar is the real cause is
// disputed (Yokoyama 2018). Embedded verbatim into the HTML by build.mjs.

export const G = 9.81, ALPHA = 0.12, BETA = 0.11, TILT = (5 * Math.PI) / 180;
export const VARIANTS = { ball: { label: "Ball chain", push: 1 }, loose: { label: "Beads on a thread", push: 0 } };
export const BASE_VARIANT = "ball";
export const MEASURED = [[0.73, 0.12], [1.2, 0.2], [1.32, 0.22], [1.83, 0.26], [2.27, 0.36], [3.15, 0.47], [3.77, 0.5], [5.29, 0.71]];

/** Steady state, equations 8 and 9 of the 2014 paper: height above the pile, speed and the arch y = c - a cosh((x - b) / a). */
export function steady(drop, alpha = ALPHA, beta = BETA, tilt = TILT) {
  const k = 1 - alpha - beta, c = (alpha * drop) / k;
  return { rise: c * (1 - Math.sin(tilt)), speed: Math.sqrt((G * drop) / k), ...arch(c * (1 - Math.sin(tilt)), drop, tilt) };
}
/** The arch with a given top height. It starts at the pile (0, 0) and ends at (w, -drop). */
export function arch(rise, drop, tilt = TILT) {
  const c = rise / (1 - Math.sin(tilt)), a = c * Math.sin(tilt), b = a * Math.asinh(1 / Math.tan(tilt));
  return { a, b, c, w: a > 0 ? b + a * Math.acosh((c + drop) / a) : 0 };
}
/** Growth from rest for a level pot, equations 10 to 12. Returns rows [time, rise, speed up, speed down]. */
export function grow(drop, alpha = ALPHA, beta = BETA, until = 10, every = 0.02) {
  const r = 2 * Math.sqrt(1 - alpha) - 1; // speed down / speed up while the rise is still tiny
  const f = ([h, u, d]) => {
    const m = (u + d) ** 2 / 4;
    return [(u - d) / 2, (-G * h + m - (1 - alpha) * u * u) / h, (G * (drop + h) - m + beta * d * d) / (drop + h)];
  };
  const add = (s, k, q) => s.map((v, i) => v + k[i] * q);
  let t = 0.02, d = (G * t) * 0.9, u = d / r, s = [((u - d) * t) / 4, u, d], next = every;
  const rows = [[0, 0, 0, 0]], dt = 0.0002;
  while (t < until) {
    const k1 = f(s), k2 = f(add(s, k1, dt / 2)), k3 = f(add(s, k2, dt / 2)), k4 = f(add(s, k3, dt));
    s = s.map((v, i) => v + ((k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) * dt) / 6);
    t += dt;
    if (t >= next) { rows.push([t, ...s]); next += every; }
  }
  return rows;
}

export function simModel(params = {}, variant = BASE_VARIANT) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT;
  const x = params.drop, n = x !== null && Number.isFinite(Number(x)) ? Number(x) : 3;
  const drop = Math.max(0.5, Math.min(4, Math.round(n * 2) / 2)), push = VARIANTS[name].push;
  const s = steady(drop, push ? ALPHA : 0, BETA), cm = Math.round(s.rise * 100);
  return {
    variant: name, push, drop, riseCm: cm, speed: Number(s.speed.toFixed(1)), ratio: Number(((100 * s.rise) / drop).toFixed(1)),
    rises: cm > 0 ? 1 : 0, riseText: `${cm} cm`, speedText: `${s.speed.toFixed(1)} m/s`,
  };
}
