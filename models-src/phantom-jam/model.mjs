// Single source of truth for "phantom-jam": cars on a ring road that only react to the car in front.
//   acceleration = react * (V(gap) - speed),  V(gap) = A tanh(B (gap - H0)) + V0   (optimal velocity model)
// "gap" goes from the front of one car to the front of the next one.
// Every number comes from Nakayama et al. (2016), who fitted them to session 2030 of a real test with 30 cars:
// equation 5 (react / 2 = 0.9) and table 2. "quick" is a what-if with a shorter reaction time, not a test.
// Embedded verbatim into the HTML by build.mjs, and imported by scene.mjs for the run.

export const VARIANTS = {
  tested: { label: "Drivers as in the test", tested: 1, react: 1.8 },
  quick: { label: "What if: quicker drivers", tested: 0, react: 4.5 },
};
export const BASE_VARIANT = "tested";
export const LENGTH = 2 * Math.PI * 51; // the cars ran on average 51 m from the middle
export const A = 5.5, B = 0.37, H0 = 9.1, V0 = 4.9;
export const CAR = 3.885;               // length of the test cars, m
export const SECONDS = 360, HZ = 5;     // run time, stored samples per second
const SUB = 10, STOP = 0.5;             // steps per sample; below 0.5 m/s counts as standing still

/** Speed in m/s that a driver wants at this gap. */
export const wish = (gap) => A * Math.tanh(B * (gap - H0)) + V0;
export const slope = (gap) => (A * B) / Math.cosh(B * (gap - H0)) ** 2;
/** Published rule (equation 2): an even flow breaks down when the slope is more than react / 2. */
export const breaksDown = (cars, react) => slope(LENGTH / cars) > react / 2;

export function drive(cars, nudgeCm, react, seconds = SECONDS) {
  const N = cars, L = LENGTH, even = L / N, dt = 1 / HZ / SUB;
  const x = new Float64Array(N), v = new Float64Array(N).fill(wish(even)), a = new Float64Array(N);
  const xm = new Float64Array(N), vm = new Float64Array(N), places = [], speeds = [];
  for (let i = 0; i < N; i++) x[i] = i * even;
  x[0] -= nudgeCm / 100; // evenly spaced, except for one car that is a little behind its place
  const push = (X, V) => { for (let i = 0; i < N; i++) a[i] = react * (wish((i + 1 < N ? X[i + 1] : X[0] + L) - X[i]) - V[i]); };
  for (let n = 0; ; n++) {
    if (n % SUB === 0) { places.push(Float64Array.from(x)); speeds.push(Float64Array.from(v)); }
    if (n >= seconds * HZ * SUB) return { cars: N, places, speeds };
    push(x, v); // midpoint rule
    for (let i = 0; i < N; i++) { xm[i] = x[i] + (v[i] * dt) / 2; vm[i] = v[i] + (a[i] * dt) / 2; }
    push(xm, vm);
    for (let i = 0; i < N; i++) { x[i] += vm[i] * dt; v[i] += a[i] * dt; }
  }
}
const runs = {};
export const run = (variant, cars, nudgeCm) => (runs[`${variant}:${cars}:${nudgeCm}`] ||= drive(cars, nudgeCm, VARIANTS[variant].react));

/** Speed of the jam along the road in m/s, from the places where one car after another comes to a stop. Negative is backwards. */
export function jamSpeed(r) {
  const stops = Array.from({ length: r.cars }, () => []);
  for (let k = 1; k < r.speeds.length; k++) for (let i = 0; i < r.cars; i++)
    if (r.speeds[k][i] < STOP && r.speeds[k - 1][i] >= STOP) stops[i].push([k / HZ, r.places[k][i]]);
  let way = 0, time = 0;
  for (let i = 1; i < r.cars; i++) for (const [t, x] of stops[i]) { // car i - 1 is behind car i
    const next = stops[i - 1].find((s) => s[0] > t);
    if (t > SECONDS / 2 && next && next[0] - t < 5) { way += next[1] - x; time += next[0] - t; }
  }
  return time > 0 ? way / time : 0;
}

const spread = (r, from, to) => { let m = 0; for (let k = from * HZ; k <= to * HZ; k++) m = Math.max(m, Math.max(...r.speeds[k]) - Math.min(...r.speeds[k])); return m; };
const facts = {};
export function simModel(params = {}, variant = BASE_VARIANT) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT;
  const num = (x, d) => (x !== null && Number.isFinite(Number(x)) ? Number(x) : d);
  const cars = Math.max(10, Math.min(40, Math.round(num(params.cars, 34))));
  const nudgeCm = [10, 50, 100].reduce((best, n) => (Math.abs(n - num(params.nudgeCm, 50)) < Math.abs(best - num(params.nudgeCm, 50)) ? n : best), 50);
  return { ...(facts[`${name}:${cars}:${nudgeCm}`] ||= measure(name, cars, nudgeCm)) };
}
function measure(name, cars, nudgeCm) {
  const r = run(name, cars, nudgeCm), last = r.speeds.slice(-60 * HZ);
  const at = r.speeds.findIndex((s) => Math.min(...s) < STOP);
  const grows = at >= 0 || spread(r, SECONDS - 60, SECONDS) > spread(r, 60, 120);
  const kmh = (v) => Math.max(0, Math.round(v * 3.6));
  return {
    variant: name, tested: VARIANTS[name].tested, cars, nudgeCm, gapM: Number((LENGTH / cars).toFixed(1)),
    jam: grows ? 1 : 0, stopSec: at < 0 ? -1 : Math.round(at / HZ),
    jamText: at >= 0 ? `after ${Math.round(at / HZ)} s` : grows ? "still building up" : "no jam",
    slowKmh: kmh(Math.min(...last.map((s) => Math.min(...s)))), fastKmh: kmh(Math.max(...last.map((s) => Math.max(...s)))),
    backKmh: at < 0 ? 0 : Math.round(-jamSpeed(r) * 3.6),
  };
}
