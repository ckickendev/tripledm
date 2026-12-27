// Single source of truth for "sat-circle": a small circle that rolls without slipping.
// Lengths are counted in radii of the small circle. Turns are counted by a viewer who stands still.
// Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = {
  around: { label: "Around the circle", way: "around" },
  line: { label: "Along a line", way: "line" },
  slide: { label: "Around, no rolling", way: "slide" },
};
export const BASE_VARIANT = "around";
const TAU = 2 * Math.PI;

/**
 * Move the small circle along its path in tiny steps. Returns the centre, and the turn so far in radians, for each step.
 * Rolling: the touching point stands still, so the circle turns by the distance its centre moves, divided by its radius.
 */
export function roll(ratio, way, steps = 720) {
  const path = [];
  let spin = 0, x, y;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps, a = f * TAU;           // clockwise, starting on top of the big circle
    const nx = way === "line" ? f * TAU * ratio : (ratio + 1) * Math.sin(a);
    const ny = way === "line" ? 1 : (ratio + 1) * Math.cos(a);
    if (i > 0) {
      // A straight step cuts the curve short, so its length is turned back into the length of the arc
      const r = ratio + 1, step = Math.hypot(nx - x, ny - y), moved = way === "line" ? step : 2 * r * Math.asin(step / (2 * r));
      spin += way === "slide" ? moved / r : moved;
    }
    path.push([nx, ny, spin]); x = nx; y = ny;
  }
  return path;
}

const cache = {};
export function simModel(params = {}, variant = BASE_VARIANT) {
  const spec = VARIANTS[variant] || VARIANTS[BASE_VARIANT];
  const want = Number.isFinite(Number(params.ratio ?? NaN)) ? Number(params.ratio) : 3;
  const ratio = Math.max(1, Math.min(5, Math.round(want * 2) / 2));
  return (cache[ratio + spec.way] ||= run(ratio, spec.way));
}

function run(ratio, way) {
  const path = roll(ratio, way), turns = Math.round((path.at(-1)[2] / TAU) * 100) / 100;
  const rolled = way === "slide" ? 0 : ratio;    // edge rolled out, in edges of the small circle
  return { ratio, way, turns, rolled, extra: Math.round((turns - rolled) * 100) / 100, path };
}
