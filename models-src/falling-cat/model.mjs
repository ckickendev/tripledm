// Single source of truth for "falling-cat": the zero angular momentum turn of Essén and Nordmark (2018),
// Eur. J. Phys. 39 035004, eqs. (10) to (20). The cat is two halves that share one long axis.
// The legs of each half sit at a distance r1 (front) or r2 (rear) from that axis, and
//   r1^2 * w1 + r2^2 * w2 = 0        (total angular momentum stays zero, eq. 11)
//   w1 - w2 = twist rate of the waist (set by the muscles)
// Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = {
  turns: { label: "Legs take turns", takeTurns: 1 },
  together: { label: "Legs move together", takeTurns: 0 },
};
export const BASE_VARIANT = "turns";

export const FALL_M = 1.5;                              // height of the drop, chosen for this lesson
export const FALL_S = Math.sqrt((2 * FALL_M) / 9.81);   // no air drag
// Parts of the fall: pull legs in, twist, swap legs, untwist, legs out. Chosen for this lesson.
export const PHASE = [0.06, 0.16, 0.42, 0.54, 0.8, 0.92];

const smooth = (x) => { const u = Math.max(0, Math.min(1, x)); return u * u * u * (10 - 15 * u + 6 * u * u); };
const slope = (x) => (x <= 0 || x >= 1 ? 0 : 30 * x * x * (1 - x) * (1 - x));
const part = (p, i) => (p - PHASE[i]) / (PHASE[i + 1] - PHASE[i]);

/** Pose at fraction p (0 to 1) of the fall. Angles in degrees turned from upside down; spin is r^2 w, legs out = 1. */
export function pose(p, { tuckPct, twistDeg, takeTurns }) {
  const inR = 1 - tuckPct / 100, mix = (k) => 1 + (inR - 1) * k;
  const pull = smooth(part(p, 0)), swap = smooth(part(p, 2)), out = smooth(part(p, 4));
  const front = takeTurns ? pull * (1 - swap) : pull * (1 - out);
  const rear = takeTurns ? swap * (1 - out) : pull * (1 - out);
  const r1 = mix(front), r2 = mix(rear);
  // During each twist the leg distances do not change, so the shares are constant.
  const a1 = inR ** 2, a2 = takeTurns ? 1 : a1;
  const light = a2 / (a1 + a2), heavy = a1 / (a1 + a2);    // share of the twist taken by each half
  const go = smooth(part(p, 1)), back = smooth(part(p, 3));
  const f = twistDeg * (light * go - heavy * back), b = twistDeg * (-heavy * go + light * back);
  const dGo = slope(part(p, 1)) / (PHASE[2] - PHASE[1]), dBack = slope(part(p, 3)) / (PHASE[4] - PHASE[3]);
  const wf = twistDeg * (light * dGo - heavy * dBack), wb = twistDeg * (-heavy * dGo + light * dBack);
  return { front: f, rear: b, waist: f - b, r1, r2, wf, wb, spinFront: r1 * r1 * wf, spinRear: r2 * r2 * wb };
}

export function simModel(params = {}, variant = BASE_VARIANT) {
  const spec = VARIANTS[variant] || VARIANTS[BASE_VARIANT];
  const num = (x, d, max) => Math.max(0, Math.min(max, Math.round(Number.isFinite(Number(x ?? NaN)) ? Number(x) : d)));
  const tuckPct = num(params.tuckPct, 80, 90), twistDeg = num(params.twistDeg, 180, 180);
  const takeTurns = num(params.takeTurns, spec.takeTurns, 1);
  const end = pose(1, { tuckPct, twistDeg, takeTurns });
  const turnDeg = Math.round(end.front);
  let spin = 0;
  for (let i = 0; i <= 200; i++) { const s = pose(i / 200, { tuckPct, twistDeg, takeTurns }); spin = Math.max(spin, Math.abs(s.spinFront + s.spinRear)); }
  // "Feet down" here means within 30 degrees of upright. That limit was chosen for this lesson.
  const outcome = turnDeg >= 150 ? "feet" : turnDeg >= 60 ? "side" : "back";
  return {
    tuckPct, twistDeg, takeTurns, turnDeg, outcome,
    result: { feet: "Feet down", side: "On its side", back: "On its back" }[outcome],
    totalSpin: Number(spin.toFixed(6)),
  };
}
