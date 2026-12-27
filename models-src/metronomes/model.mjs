// Single source of truth for "metronomes": the full equations of Pantaleone (2002), Eq. 6, for any number of metronomes.
// Each one is a pendulum with a spring drive (van der Pol term). They feel each other only through the base.
// Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = { free: { label: "Base can move", moves: 1 }, fixed: { label: "Base is fixed", moves: 0 } };
export const BASE_VARIANT = "free";
export const COUNT = 5;
export const SECONDS = 60;
export const RATE = 25;                             // stored moments per second
export const MU = 0.01, THETA0 = 0.39, BETA = 0.011; // drive, half of the full swing (rad), pull of the base for two metronomes
export const TICKS = 208;                           // clicks per minute, two for each full swing
export const OMEGA = (2 * Math.PI * TICKS) / 120;    // rad/s
export const X0_MM = 0.88;                          // size of the base movement for two metronomes, in mm
const DEG = Math.PI / 180;
export const START = [0, 150, -80, 95, -140].map((a) => a * DEG); // where each one is in its swing at the start
const PACE = [0.4, -1, 0.7, -0.2, 1];               // from the slowest (-1) to the fastest (1)

/** Integrates the coupled equations. beta: pull for each metronome, pace: relative speed differences. */
export function integrate({ beta, pace, start, seconds = SECONDS, rate = RATE, h = 0.05 }) {
  const n = start.length, sub = Math.ceil(OMEGA / rate / h), dt = OMEGA / rate / sub;
  let y = [...start.map((p) => 2 * THETA0 * Math.cos(p)), ...start.map((p) => -2 * THETA0 * Math.sin(p))];
  // The base pulls all pendulums, and all pendulums push the base: solve both together for S'' = (sum of sin)''.
  const slope = (s) => {
    const own = []; let a = 0, b = 1;
    for (let i = 0; i < n; i++) {
      const t = s[i], w = s[n + i], c = Math.cos(t);
      own[i] = -(1 + pace[i]) * Math.sin(t) - MU * ((t / THETA0) ** 2 - 1) * w;
      a += c * own[i] - Math.sin(t) * w * w; b -= beta * c * c;
    }
    const pull = (beta * a) / b, out = s.slice(n);
    for (let i = 0; i < n; i++) out.push(own[i] + Math.cos(s[i]) * pull);
    return out;
  };
  const go = (s, k, d) => s.map((v, i) => v + d * k[i]), list = [y];
  for (let j = 0; j < seconds * rate; j++) {
    for (let q = 0; q < sub; q++) {
      const a = slope(y), b = slope(go(y, a, dt / 2)), c = slope(go(y, b, dt / 2)), d = slope(go(y, c, dt));
      y = y.map((v, i) => v + (dt / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i]));
    }
    list.push(y);
  }
  return list;
}

/** Seconds between the first and the last metronome reaching the same point of the swing. */
export function spread(state) {
  const n = state.length / 2, turn = 2 * Math.PI, p = [];
  for (let i = 0; i < n; i++) p.push((Math.atan2(-state[n + i], state[i]) + turn) % turn);
  p.sort((a, b) => a - b);
  let hole = p[0] + turn - p[n - 1];
  for (let i = 1; i < n; i++) hole = Math.max(hole, p[i] - p[i - 1]);
  return (turn - hole) / OMEGA;
}

const cache = {};
export function simModel(params = {}, variant = BASE_VARIANT) {
  const spec = VARIANTS[variant] ?? VARIANTS[BASE_VARIANT], num = (v, d) => (Number.isFinite(Number(v ?? NaN)) ? Number(v) : d);
  const loose = Math.max(10, Math.min(150, Math.round(num(params.loose, 100) / 10) * 10));
  const differ = Math.max(0, Math.min(6, Math.round(num(params.differ, 0.5) * 2) / 2));
  return (cache[`${loose}:${differ}:${spec.moves}`] ||= run(loose, differ, spec.moves));
}

function run(loose, differ, moves) {
  const pull = (moves * loose) / 100, beta = (pull * BETA * 2) / COUNT; // the size of the base movement does not depend on the count
  const list = integrate({ beta, pace: PACE.map((p) => (p * differ) / 100), start: START });
  const gap = list.map((s) => Number(spread(s).toFixed(3)));
  let i = gap.length; while (i > 0 && gap[i - 1] <= 0.1) i--;
  const together = i <= gap.length - 15 * RATE ? 1 : 0; // the last 15 seconds or more, so that a chance meeting does not count
  const baseMm = list.map((s) => Number(((-X0_MM * 2 * pull) / COUNT * s.slice(0, COUNT).reduce((q, a) => q + Math.sin(a), 0)).toFixed(4)));
  return {
    loose, differ, moves, together, togetherAt: together ? Math.round(i / RATE) : 0, startGap: Number(gap[0].toFixed(2)), endGap: Number(gap.at(-1).toFixed(2)), gap,
    angles: list.map((s) => s.slice(0, COUNT).map((a) => Number(a.toFixed(4)))),
    baseMm, baseMax: Number(Math.max(...baseMm).toFixed(1)),
  };
}
