// Single source of truth for "space-chase": two ships in one circular orbit, 400 km above a round Earth.
// The ship behind makes one very short burn, forward or backward. After that only gravity acts.
// Its path is found by stepping the full law of gravity, not by the simple formulas in the sources.
// Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = {
  faster: { label: "Speed up", sign: 1 },
  slower: { label: "Slow down", sign: -1 },
};
export const BASE_VARIANT = "faster";
export const MU = 398600.4418, EARTH = 6378, ORBIT = EARTH + 400;  // km and seconds
export const GAP = 2000, LAPS = 3, SAMPLES = 180;                  // km ahead along the orbit, laps shown, samples a lap
export const LAP_S = 2 * Math.PI * Math.sqrt(ORBIT ** 3 / MU), SPEED = Math.sqrt(MU / ORBIT);

/** Path of the ship after a burn of dv km/s. Samples: [angle flown in radians, distance from the center of Earth]. */
export function fly(dv, parts = 10) {
  const dt = LAP_S / SAMPLES / parts, path = [];
  const pull = (x, y) => { const k = -MU / Math.hypot(x, y) ** 3; return [k * x, k * y]; };
  let x = 0, y = ORBIT, vx = SPEED + dv, vy = 0, angle = 0, before = 0;
  for (let i = 0; i <= LAPS * SAMPLES * parts; i++) {
    const now = Math.atan2(x, y); let turn = now - before;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    angle += turn; before = now;
    if (i % parts === 0) path.push([angle, Math.hypot(x, y), vx, vy, x, y]);
    const h = dt / 2, [ax, ay] = pull(x, y), [bx, by] = pull(x + h * vx, y + h * vy);
    const [cx, cy] = pull(x + h * (vx + h * ax), y + h * (vy + h * ay)), [ex, ey] = pull(x + dt * (vx + h * bx), y + dt * (vy + h * by));
    x += dt * vx + (dt * dt / 6) * (ax + bx + cx); y += dt * vy + (dt * dt / 6) * (ay + by + cy);
    vx += (dt / 6) * (ax + 2 * bx + 2 * cx + ex); vy += (dt / 6) * (ay + 2 * by + 2 * cy + ey);
  }
  return path;
}

const cache = {};
export function simModel(params = {}, variant = BASE_VARIANT) {
  const spec = VARIANTS[variant] || VARIANTS[BASE_VARIANT];
  const want = Number.isFinite(Number(params.burn ?? NaN)) ? Number(params.burn) : 60;
  const burn = Math.max(0, Math.min(60, Math.round(want / 5) * 5));
  const asked = Number(params.sign), sign = asked === 1 || asked === -1 ? asked : spec.sign;
  return (cache[`${burn}:${sign}`] ||= run(burn, sign));
}

function run(burn, sign) {
  const path = fly((sign * burn) / 1000), ahead = [], start = GAP / ORBIT;
  let near = Infinity, nearLap = 0, least = GAP;
  path.forEach(([angle, r], i) => {
    const lead = start + (2 * Math.PI * i) / SAMPLES - angle;      // how far the target is ahead, as an angle
    ahead.push(lead * ORBIT);
    const d = Math.hypot(ORBIT * Math.cos(lead) - r, ORBIT * Math.sin(lead));
    if (d < near) { near = d; nearLap = i / SAMPLES; }
    if (i <= SAMPLES / 2) least = Math.min(least, lead * ORBIT);
  });
  const v = SPEED + (sign * burn) / 1000, a = 1 / (2 / ORBIT - (v * v) / MU);
  const gapKm = Math.round(ahead.at(-1) / 10) * 10, nearKm = Math.round(near);
  return {
    burn, sign, gapKm, nearKm, nearLap: burn ? Number(nearLap.toFixed(2)) : 0, firstGainKm: Math.round(GAP - least),
    lapMin: Number(((2 * Math.PI * Math.sqrt(a ** 3 / MU)) / 60).toFixed(1)), meets: nearKm <= 50 ? 1 : 0,
    farSideKm: Math.round(2 * a - ORBIT - EARTH), path, ahead,
  };
}
