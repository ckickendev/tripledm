// Single source of truth for "stacked-balls": a small ball dropped on top of a big one.
// Independent contact model, Bartz (2022), equations 1 to 13 with no gap between the balls: first the big ball hits the
// floor, then it hits the small ball that still falls. "Bounciness" is the coefficient of restitution, the same for both hits.
// Heights of the small ball count from the top of the big ball at rest. Embedded verbatim into the HTML by build.mjs.

export const G = 9.81, DROP = 1; // m/s2, m
export const VARIANTS = { stack: { label: "On top of the big ball", stacked: 1 }, alone: { label: "Small ball alone", stacked: 0 } };
export const BASE_VARIANT = "stack";
export const HEAVY = [1, 2, 3, 5, 10, 20, 50, 100];

/** Speeds just after the hits, as a multiple of the landing speed. Up is positive. */
export function hit(stacked, heavy, e) {
  if (!stacked) return { small: e, big: 0 };
  const mu = 1 / heavy, up = e, down = -1; // the big ball already comes back up, the small one still falls
  return { small: (mu * down + up + e * (up - down)) / (1 + mu), big: (up + mu * (down + e * (down - up))) / (1 + mu) };
}
/** Height in metres that belongs to a start speed upwards. */
export const height = (speed) => DROP * Math.max(0, speed) ** 2;

export function simModel(params = {}, variant = BASE_VARIANT) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT;
  const num = (x, d) => (x !== null && Number.isFinite(Number(x)) ? Number(x) : d);
  const h = num(params.heavy, 10), heavy = HEAVY.reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a), 10);
  const bounce = Math.max(50, Math.min(100, Math.round(num(params.bounce, 75) / 5) * 5));
  const stacked = VARIANTS[name].stacked, after = hit(stacked, heavy, bounce / 100), top = height(after.small), big = height(after.big);
  return {
    variant: name, stacked, heavy, bounce, smallSpeed: after.small, bigSpeed: after.big,
    topM: Number(top.toFixed(1)), topCm: Math.round(top * 100), bigCm: Math.round(big * 100), higher: top > DROP ? 1 : 0,
    topText: `${top.toFixed(1)} m`, bigText: stacked ? `${Math.round(big * 100)} cm` : "not there",
  };
}
