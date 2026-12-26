// Single source of truth for "new-road": the example of Braess (1968, English translation 2005).
// Four places: home, north, south, work. Travel time of a road in minutes, with f = cars / 100:
//   narrow roads (home to north, south to work): 10 f
//   wide roads (home to south, north to work):   50 + f
//   new road (north to south):                   10 + f
// Every driver takes the quickest way. The traffic settles when no used way is slower than another way.
// The paper has no units. Minutes and 100 cars per unit were chosen for this lesson.
// Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = {
  closed: { label: "New road closed", open: 0 },
  open: { label: "New road open", open: 1 },
};
export const BASE_VARIANT = "closed";

/** Minutes on each road when `north`, `south` and `short` cars (in hundreds) take the three ways. */
export function roadTimes(north, south, short) {
  return { homeNorth: 10 * (north + short), northWork: 50 + north, homeSouth: 50 + south, southWork: 10 * (south + short), bridge: 10 + short };
}
/** Minutes for each complete way. */
export function wayTimes(north, south, short) {
  const t = roadTimes(north, south, short);
  return { north: t.homeNorth + t.northWork, south: t.homeSouth + t.southWork, short: t.homeNorth + t.bridge + t.southWork };
}

/** Settled traffic for a demand d (in hundreds of cars), solved by hand from the equal time rule. */
export function settle(d, open) {
  let short = 0;
  if (open) short = Math.max(0, Math.min(d, (40 - 4.5 * d) / 6.5)); // equal times: 9 x + 11 y = 40 with 2 x + y = d
  const side = (d - short) / 2;
  return { north: side, south: side, short };
}
const slowest = (flow) => { const w = wayTimes(flow.north, flow.south, flow.short); return Math.max(...["north", "south", "short"].filter((k) => flow[k] > 1e-9).map((k) => w[k])); };

export function simModel(params = {}, variant = BASE_VARIANT) {
  const spec = VARIANTS[variant] || VARIANTS[BASE_VARIANT];
  const num = (x, d, min, max) => Math.max(min, Math.min(max, Math.round(Number.isFinite(Number(x ?? NaN)) ? Number(x) : d)));
  const cars = num(params.cars, 600, 100, 1200), open = num(params.open, spec.open, 0, 1), d = cars / 100;
  const flow = settle(d, open === 1), before = slowest(settle(d, false)), after = slowest(settle(d, true));
  const one = (x) => Number(x.toFixed(1)), change = one(after - before);
  const effect = change > 0 ? "longer" : change < 0 ? "shorter" : "same";
  return {
    cars, open, flow, roads: roadTimes(flow.north, flow.south, flow.short),
    northCars: Math.round(flow.north * 100), southCars: Math.round(flow.south * 100), shortCars: Math.round(flow.short * 100),
    tripMin: one(open ? after : before), beforeMin: one(before), afterMin: one(after), change, effect,
    firstMin: one(wayTimes(d / 2, d / 2, 0).short), // the new road for the very first driver who tries it
    effectText: { longer: `${change} min longer`, shorter: `${-change} min shorter`, same: "no change" }[effect],
  };
}
