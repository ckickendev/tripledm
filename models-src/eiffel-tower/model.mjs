// Single source of truth for "eiffel-tower": the weight of the iron, the weight of the air around it,
// and how far heat moves the top. Heights are meters above the ground. Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = {
  tube: { label: "Round tube", way: "tube" },
  box: { label: "Square box", way: "box" },
  sun: { label: "Sun on one side", way: "sun" },
};
export const BASE_VARIANT = "tube";

export const IRON_T = 7300;        // tonnes, the metal structure
export const TOTAL_T = 10100;      // tonnes, with lifts, floors and everything else
export const BASE = 125;           // side of the square on the ground, m
export const HEIGHT = 330;         // with the antenna, m
export const FLOORS = [57.63, 115.73, 276.13];
export const IRON_DENSITY = 7.8;   // tonnes per cubic meter
export const EXPANSION = 11.3e-6;  // forged iron, per degree
export const CALM = 10;            // degrees: the day Eiffel used as zero

/** Skyline of the real tower: depth below the third floor and half width, in meters. Weidman and Pinelis, table 1. */
export const PANELS = [
  [0, 5], [11.28, 5], [17.113, 5.284], [23.278, 5.585], [29.795, 5.903], [36.683, 6.239], [43.963, 6.594], [51.658, 6.969],
  [59.791, 7.365], [68.387, 7.784], [77.473, 8.227], [87.076, 8.696], [97.076, 9.245], [107.076, 9.999], [117.576, 10.79],
  [128.076, 11.786], [138.676, 12.88], [149.376, 14.303], [160.676, 15.806], [165.576, 16.925], [175.576, 19.21],
  [185.776, 21.583], [196.776, 24.365], [207.776, 27.415], [218.776, 30.919], [225.776, 33.697], [236.776, 38.637],
  [247.776, 43.578], [258.776, 48.519], [269.776, 53.459],
];

/** Half width of the tower at a height. Below the first panel the legs go on in the same direction. */
export function halfWidth(z) {
  const x = FLOORS[2] - z;
  if (x <= 0) return PANELS[0][1];
  let i = 1;
  while (i < PANELS.length - 1 && PANELS[i][0] < x) i++;
  const [x0, w0] = PANELS[i - 1], [x1, w1] = PANELS[i];
  return w0 + ((w1 - w0) * (x - x0)) / (x1 - x0);
}

/** Weight in tonnes of the air above each square meter, from the ground to the top of the shape. Dry air, 1013.25 hPa. */
export function airColumn(celsius, height = HEIGHT) {
  const kelvin = celsius + 273.15, gas = 287.05, scale = (gas * kelvin) / 9.80665;
  return ((101325 / (gas * kelvin)) * scale * (1 - Math.exp(-height / scale))) / 1000;
}

/** The smallest circle around a square goes through its corners. */
export const groundArea = (way) => (way === "box" ? BASE * BASE : Math.PI * 2 * (BASE / 2) ** 2);

/**
 * Sideways shift in meters for each degree between the sunny and the shaded side, at heights 0, 1, 2 ... 276.
 * The warm side gets longer, so each slice turns a little: expansion / width. The turns below a point add up to its shift.
 */
export function leanShape() {
  const shift = [0];
  let turn = 0;
  for (let z = 1; z <= 276; z++) {
    const more = EXPANSION / (2 * halfWidth(z - 0.5));
    shift.push(shift[z - 1] + turn + more / 2);
    turn += more;
  }
  return shift;
}
export const LEAN = leanShape();

const pick = (value, low, high, step, fallback) => {
  const n = Number(value ?? NaN);
  return Number.isFinite(n) ? Math.max(low, Math.min(high, Math.round(n / step) * step)) : fallback;
};
const comma = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export function simModel(params = {}, variant = BASE_VARIANT) {
  const way = (VARIANTS[variant] || VARIANTS[BASE_VARIANT]).way;
  const temp = pick(params.temp, -10, 40, 5, CALM), sun = pick(params.sun, 0, 20, 1, 0);
  const area = groundArea(way);
  const air = Math.round((airColumn(temp) * area) / 10) * 10;
  const lean = Math.round(LEAN[276] * sun * 1000) / 10;                          // cm
  const grow = Math.round(EXPANSION * FLOORS[2] * (temp - CALM) * 1000) / 10;    // cm, up to the third floor
  return {
    way, temp, sun, air, iron: IRON_T, lean, grow,
    heavier: air > IRON_T ? "air" : "iron",
    volume: Math.round((area * HEIGHT) / 1e5) / 10,                             // million cubic meters
    cube: Math.round(Math.cbrt(IRON_T / IRON_DENSITY) * 10) / 10,                // side of all the iron as one block, m
    volumeText: `${(area * HEIGHT / 1e6).toFixed(1)} million m³`,
    leanText: `${lean.toFixed(1)} cm`,
    growText: `${grow < 0 ? "−" : grow > 0 ? "+" : ""}${Math.abs(grow).toFixed(1)} cm`,
    airText: `${comma(air)} t`, ironText: `${comma(IRON_T)} t`,
  };
}
