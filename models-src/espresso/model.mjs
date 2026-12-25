// Espresso machine: measured flow through a coffee bed.
//
// Pressure: settled flow near 100 s, read by eye from the data points in Fig. 6 of Waszkiewicz
//   et al., arXiv:2512.21528v2, joined with straight lines. The points are used instead of the
//   paper's fitted curve because the curve levels off while the measured flow falls.
// Grind: shot times read by eye from Fig. 4A of Cameron et al. 2020 (6 bar), least-squares line
//   t = 31.04 - 11.30 (GS - 1.7) seconds. 100% here means GS 1.7. Flow scales as 1 / t.
//   Applying that 6 bar trend at every pressure is an assumption.
// Cup: twenty seconds at the settled flow. It is not a full shot from the first drop.
export const VARIANTS = {
  reference: { grindPct: 100, pressureBar: 9 },
  finer: { grindPct: 70, pressureBar: 9 },
};

export function simModel(params, variant, t = 0) {
  const points = [
    [0.8, 0.11], [1.5, 0.42], [3.1, 1.08], [3.7, 1.64], [4.5, 2.06], [5.6, 1.94],
    [6.75, 1.92], [7.55, 1.85], [8.7, 1.83], [10.4, 1.78], [12.4, 1.59],
  ];
  const base = VARIANTS[variant] || VARIANTS.reference;
  const pick = (key, lo, hi) => {
    const raw = params == null || params[key] == null ? NaN : Number(params[key]);
    return Math.min(hi, Math.max(lo, Number.isFinite(raw) ? raw : base[key]));
  };
  const pressureBar = pick("pressureBar", 1, 12);
  const grindPct = pick("grindPct", 65, 135);
  let k = 1;
  while (k < points.length - 1 && pressureBar > points[k][0]) k++;
  const [x0, y0] = points[k - 1];
  const [x1, y1] = points[k];
  const measured = y0 + ((y1 - y0) * (pressureBar - x0)) / (x1 - x0);
  const setting = (1.7 * grindPct) / 100;
  const flow = (measured * 31.04) / (31.04 - 11.3 * (setting - 1.7));
  return {
    pressureBar,
    grindPct,
    flowGps: Math.round(flow * 100) / 100,
    cupGrams: Math.round(flow * 200) / 10,
    pressureNorm: pressureBar / 12,
  };
}
