// Single source of truth for "venus-day": Venus on a round orbit, turning at a steady rate.
// All angles are seen from above the north pole of the Sun, counter-clockwise is positive. Time is in Earth days.
// Embedded verbatim into the HTML by build.mjs.

export const YEAR = 224.701;                        // one orbit, NASA fact sheet
export const SPIN = 5832.6 / 24;                    // one real turn, 243.025 days, NASA fact sheet
export const VARIANTS = { backward: { label: "Spins backward", way: -1 }, forward: { label: "Spins forward", way: 1 } };
export const BASE_VARIANT = "backward";
export const TURN = 2 * Math.PI;

/** Where Venus is, where the flag points, and how far the flag is from noon (0 = noon, ±quarter turn = horizon). */
export function pose(day, spin, way) {
  const drift = 1 / YEAR - way / spin;               // turns of the Sun in the sky per day, seen from the flag
  const orbit = (TURN * day) / YEAR, sun = orbit + Math.PI; // direction from Venus to the Sun
  const flag = Math.PI + (drift >= 0 ? TURN / 4 : -TURN / 4) + (way * TURN * day) / spin; // the Sun rises at day 0
  const noon = Math.atan2(Math.sin(sun - flag), Math.cos(sun - flag));
  return { orbit, sun, flag, noon, height: Math.cos(sun - flag) };
}

/** Days from the sunrise at the start to the next one, found by watching the height of the Sun. */
export function nextSunrise(spin, way, limit = 40000) {
  const up = (d) => pose(d, spin, way).height, step = 0.5;
  for (let d = 2 * step; d < limit; d += step) if (up(d - step) < 0 && up(d) >= 0) {
    let a = d - step, b = d;
    for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (up(m) < 0) a = m; else b = m; }
    return (a + b) / 2;
  }
  return Infinity;
}

const cache = {};
export function simModel(params = {}, variant = BASE_VARIANT) {
  const spec = VARIANTS[variant] ?? VARIANTS[BASE_VARIANT], n = Number(params.spin ?? NaN);
  const spin = Math.max(63, Math.min(423, 63 + Math.round(((Number.isFinite(n) ? n : 243) - 63) / 20) * 20));
  return (cache[`${spin}:${spec.way}`] ||= run(spin, spec.way));
}

function run(spin, way) {
  const exact = spin === 243 ? SPIN : spin, sunrise = nextSunrise(exact, way);
  return {
    spin, exact, way, sunrise: Math.round(sunrise), year: Math.round(YEAR), dayLonger: sunrise > YEAR ? 1 : 0, spinLonger: exact > YEAR ? 1 : 0,
    sunriseIn: way < 0 ? "west" : exact < YEAR ? "east" : "west", film: Math.ceil(Math.max(YEAR, exact) * 1.06),
  };
}
