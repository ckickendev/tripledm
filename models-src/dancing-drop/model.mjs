// Single source of truth for "dancing-drop": how long a drop of water lasts on a hot metal plate.
// The lifetimes are MEASURED: they are read from the curve in figure 3 of Jearl Walker's essay "Boiling and the Leidenfrost
// Effect". CURVE holds the four Bezier pieces of that figure, already turned into degrees Celsius and seconds.
// CALCULATED: above the peak, `rule` is the scaling of Celestini, Frisch and Pomeau (evaporation grows with the plate
// temperature above boiling to the power 4/5), fixed to the peak. Embedded verbatim into the HTML by build.mjs.

const X0 = 152.06, DX = 0.52087, Y0 = 546.672, DY = 1.79323; // figure points: 200 degrees, points per degree, 0 s, points per second
const RAW = [
  [135.783, 556.385, 143.773, 560.495, 146.047, 562.617, 150.284, 567.966],
  [150.284, 567.966, 157.979, 577.68, 149.396, 677.802, 160.938, 677.802],
  [160.938, 677.802, 166.266, 677.802, 164.868, 670.024, 176.92, 666.221],
  [176.92, 666.221, 181.655, 664.726, 188.166, 666.968, 194.381, 662.858],
  [194.381, 662.858, 200.596, 658.749, 210.362, 646.047, 218.945, 635.96],
  [218.945, 635.96, 227.527, 625.873, 231.671, 622.511, 238.182, 620.269],
];
export const CURVE = RAW.map((p) => p.map((v, i) => (i % 2 ? (v - Y0) / DY : 200 + (v - X0) / DX)));
export const BOIL = 100, MIN = 170, MAX = 360, JUMP = 205; // from here on the measured lifetime has jumped: the drop floats
export const VARIANTS = { cool: { label: "Race a 190 °C plate", rival: 190 }, hot: { label: "Race a 350 °C plate", rival: 350 } };
export const BASE_VARIANT = "cool";

const at = (a, b, c, d, t) => a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
/** Measured lifetime in seconds at a plate temperature in degrees Celsius. */
export function life(temp) {
  const x = Math.max(CURVE[0][0], Math.min(CURVE[5][6], temp)), p = CURVE.find((c) => x <= c[6]) ?? CURVE[5];
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) { const t = (lo + hi) / 2; if (at(p[0], p[2], p[4], p[6], t) < x) lo = t; else hi = t; }
  return at(p[1], p[3], p[5], p[7], lo);
}
export const PEAK_AT = CURVE[1][6], PEAK = CURVE[1][7];
export const rule = (temp) => PEAK * ((PEAK_AT - BOIL) / (temp - BOIL)) ** 0.8;
/** Radius of a floating drop, start = 1. Loss that grows with the radius squared means that the radius falls evenly. */
export const radius = (time, total) => Math.max(0, 1 - time / total);

export function simModel(params = {}, variant = BASE_VARIANT) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT, rival = VARIANTS[name].rival;
  const x = params.temp, n = x !== null && Number.isFinite(Number(x)) ? Number(x) : 220;
  const temp = Math.max(MIN, Math.min(MAX, Math.round(n / 5) * 5));
  const mine = Math.round(life(temp)), other = Math.round(life(rival));
  return {
    variant: name, temp, rival, life: mine, rivalLife: other, floats: temp >= JUMP ? 1 : 0, rivalFloats: rival >= JUMP ? 1 : 0,
    lead: mine - other, calc: temp >= PEAK_AT ? Math.round(rule(temp)) : 0,
    lifeText: `${mine} s`, rivalText: `${other} s`,
  };
}
