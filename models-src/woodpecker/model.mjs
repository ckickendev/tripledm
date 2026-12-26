// Single source of truth for "woodpecker": one peck of a black woodpecker, after Van Wassenbergh et al. (2022).
// Published inputs: impact speed 3.8 m/s, push of 30 N that alone gives 477 m/s2, wood force 13,000 N per metre of depth.
// Two parts move along one line: the beak, and the braincase with the upper neck. A spring joins them.
// The beak share of 6 g is an estimate, because the paper does not print it. The turning neck is left out.
// Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = {
  push: { label: "Same push", sameHole: 0 },
  hole: { label: "Same hole", sameHole: 1 },
};
export const BASE_VARIANT = "push";
export const STIFFNESS = [15, 20, 30, 50, 100, 200, 1000]; // N per mm

const SPEED = 3.8, PUSH = 30, MASS = PUSH / 477, BEAK = 0.006, WOOD = 13000, DT = 1e-6, EVERY = 50;

/** One peck. stiff in N/mm, speed in m/s. The push grows with the square of the speed, as over an equal run-up. */
export function peck(stiff, speed = SPEED, beak = BEAK, dt = DT) {
  const k = stiff * 1000, brain = MASS - beak, push = PUSH * (speed / SPEED) ** 2;
  let xb = 0, xc = 0, vb = speed, vc = speed, deep = 0, jolt = 0, joltAt = 0, squeeze = 0, n = 0;
  const path = [];
  for (; n * dt < 0.02; n++) {
    const spring = k * (xc - xb), ac = (push - spring) / brain;
    if (n % EVERY === 0) path.push([xb * 1000, xc * 1000, -ac]);
    if (-ac > jolt) { jolt = -ac; joltAt = n * dt; }
    if (vc <= 0 && vb <= 0) break;
    vc += ac * dt;
    // Wood is crushed and does not spring back. A beak at rest moves on only when it is pushed hard enough.
    if (vb > 0 || spring > WOOD * deep) vb = Math.max(0, vb + ((spring - WOOD * xb) / beak) * dt);
    xb += vb * dt; xc += vc * dt;
    deep = Math.max(deep, xb); squeeze = Math.max(squeeze, xc - xb);
  }
  return { depth: deep * 1000, jolt, joltMs: joltAt * 1000, squeeze: squeeze * 1000, stopMs: n * dt * 1000, speed, path };
}

const cache = {};
const stiffHead = () => (cache.stiff ||= peck(1000));

/** Speed that gives the same hole as a stiff head. */
function speedForSameHole(stiff) {
  let low = SPEED, high = 6;
  for (let i = 0; i < 16; i++) { const mid = (low + high) / 2; if (peck(stiff, mid).depth < stiffHead().depth) low = mid; else high = mid; }
  return high;
}

export function simModel(params = {}, variant = BASE_VARIANT) {
  const spec = VARIANTS[variant] || VARIANTS[BASE_VARIANT];
  const want = Number.isFinite(Number(params.stiff ?? NaN)) ? Number(params.stiff) : 1000;
  const stiff = STIFFNESS.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
  const sameHole = (Number.isFinite(Number(params.sameHole ?? NaN)) ? Number(params.sameHole) : spec.sameHole) >= 0.5 ? 1 : 0;
  return (cache[`${stiff}:${sameHole}`] ||= run(stiff, sameHole));
}

function run(stiff, sameHole) {
  const ref = stiffHead(), p = stiff === 1000 ? ref : peck(stiff, sameHole ? speedForSameHole(stiff) : SPEED);
  const share = (a, b) => Math.round((100 * a) / b);
  return {
    stiff, sameHole, depthMm: Number(p.depth.toFixed(1)), jolt: Math.round(p.jolt), squeezeMm: Number(p.squeeze.toFixed(1)),
    speedMs: Number(p.speed.toFixed(2)), depthPct: share(p.depth, ref.depth), joltPct: share(p.jolt, ref.jolt),
    energyPct: share(p.speed ** 2, SPEED ** 2), stopMs: Number(p.stopMs.toFixed(1)),
    path: p.path, refPath: ref.path, refDepth: ref.depth, sampleMs: EVERY * DT * 1000,
  };
}
