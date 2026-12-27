// Single source of truth for "brazil-nuts": one big round piece among small ones in a flat box that is shaken.
// The method is the one of Rosato, Strandburg, Prinz and Swendsen (1987), as Kudrolli (2004, section 4.3.1) describes it:
// lift everything by the same height, then let the pieces fall in small random moves, down or sideways, never through another piece.
// Unit: 1 = width of a small piece. Our choices: a flat box, one layer, the numbers below. Embedded verbatim into the HTML by build.mjs.

export const BOX = 14, SMALL = 190, LIFT = 1, SWEEPS = 90, MOVE = 0.2, MIXED = 0.1, SHAKES = 80, SEED = 7;
export const SIZES = [1, 1.5, 2, 3, 4];
export const VARIANTS = { bottom: { label: "Starts at the bottom" }, top: { label: "Starts at the top" } };
export const BASE_VARIANT = "bottom";

/** Small repeatable random numbers (mulberry32). Only integer steps, so every device gets the same row. */
export function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const CELL = 1.2, COLS = Math.ceil(BOX / CELL) + 2, ROWS = 60;
/** The box. Piece 0 is the big one. x and y are centres, r is the radius. */
export function createBox(size, start = BASE_VARIANT, seed = SEED) {
  const rnd = random(seed), n = SMALL + 1, x = new Float64Array(n), y = new Float64Array(n), r = new Float64Array(n);
  const cells = Array.from({ length: COLS * ROWS }, () => []), at = new Int32Array(n);
  const cellOf = (px, py) => Math.min(ROWS - 1, Math.max(0, Math.floor(py / CELL))) * COLS + Math.floor(px / CELL) + 1;
  function free(i, px, py) {
    const q = r[i];
    if (px < q || px > BOX - q || py < q) return false;
    if (i > 0) {
      const dx = px - x[0], dy = py - y[0], d = q + r[0];
      if (dx * dx + dy * dy < d * d) return false;
      const c = cellOf(px, py);
      for (let row = -COLS; row <= COLS; row += COLS) for (let k = -1; k <= 1; k++) {
        const list = cells[c + row + k];
        if (list) for (const j of list) { if (j === i) continue; const ex = px - x[j], ey = py - y[j], e = q + r[j]; if (ex * ex + ey * ey < e * e) return false; }
      }
      return true;
    }
    for (let j = 1; j < n; j++) { const ex = px - x[j], ey = py - y[j], e = q + r[j]; if (ex * ex + ey * ey < e * e) return false; }
    return true;
  }
  function put(i, px, py) {
    x[i] = px; y[i] = py;
    if (i === 0) return;
    const c = cellOf(px, py);
    if (c !== at[i]) { const old = cells[at[i]], k = old.indexOf(i); if (k >= 0) old.splice(k, 1); cells[c].push(i); at[i] = c; }
  }
  /** Every piece gets one chance, in a random row, to move down or sideways. */
  function sweep() {
    for (let k = 0; k < n; k++) {
      const i = Math.floor(rnd() * n), px = x[i] + (2 * rnd() - 1) * MOVE, py = y[i] - rnd() * MOVE;
      if (free(i, px, py)) put(i, px, py);
    }
  }
  function lift() { for (let i = 0; i < n; i++) put(i, x[i], y[i] + LIFT); }
  /** 0 = lying on the floor, 1 = highest small pieces reach no higher than the top of the big one. */
  function level() {
    let high = 0;
    const tops = Array.from(y).map((v, i) => (i ? v + r[i] : 0)).sort((a, b) => b - a);
    for (let i = 0; i < 10; i++) high += tops[i] / 10; // the ten highest, so one lonely piece does not count
    return Math.max(0, Math.min(1, (y[0] - r[0]) / Math.max(0.1, high - 2 * r[0])));
  }
  // start: rows of small pieces with room between them, the big one below or above them
  r[0] = size / 2; const floor = start === "bottom" ? 0 : 1;
  for (let i = 1; i < n; i++) { r[i] = 0.5 * (1 + MIXED * (2 * rnd() - 1)); at[i] = 0; }
  x[0] = BOX / 2; y[0] = floor ? 1000 : r[0];
  let i = 1;
  for (let row = 0; i < n; row++) for (let k = 0; k < 12 && i < n; k++) {
    const px = 0.65 + k * 1.15 + (row % 2) * 0.05, py = 0.6 + row * 1.15;
    if (free(i, px, py)) put(i++, px, py);
  }
  for (let k = 0; k < 150; k++) sweep();
  if (floor) { let h = 0; for (let j = 1; j < n; j++) h = Math.max(h, y[j] + r[j]); y[0] = h + r[0]; }
  for (let k = 0; k < 300; k++) sweep();
  return { x, y, r, n, sweep, lift, level };
}
/** Level of the big piece after every shake. */
export function shakeRun(size, start, seed = SEED, shakes = SHAKES) {
  const b = createBox(size, start, seed), out = [b.level()];
  for (let s = 0; s < shakes; s++) { b.lift(); for (let k = 0; k < SWEEPS; k++) b.sweep(); out.push(b.level()); }
  return out;
}

/** The runs with seed 7, worked out before: how high the big piece is after every shake, in percent. The tests run them again. */
export const RUNS = {
  "bottom:1": [0,0,0,0,1,0,0,0,0,0,0,3,5,5,6,4,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,4,5,0,0,0,0,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,4,5,5,6,5,4,5,4,4,6,5,3,4,6,4,4,6,5,5,6,8,8,6],
  "bottom:1.5": [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,4,6,6,7,6,7,11,11,11,13,12,13,13,13,19,22,23,25,26,24,23,23,24,27,25,25,25,25,25,23,25,30,30,33,34,34,37,38,38,40,39,41,43,44,47,51,51,52,51,55,54,58,58,60,64,61,65,66,68,69,68,68,70],
  "bottom:2": [0,0,0,0,0,0,0,0,0,0,0,1,4,5,6,7,11,13,13,14,12,13,12,14,13,16,19,21,22,25,24,26,27,24,25,26,26,26,25,23,25,25,28,32,34,34,32,30,29,33,30,30,31,35,38,41,42,42,48,48,46,47,48,46,48,48,52,52,53,55,53,58,57,62,66,64,62,62,64,64,69],
  "bottom:3": [0,4,7,9,7,12,15,16,20,23,20,24,25,30,33,35,37,41,43,44,44,44,44,48,46,50,50,49,52,55,55,56,59,59,60,63,64,69,71,66,71,74,75,76,78,82,84,87,89,93,95,97,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100],
  "bottom:4": [0,3,6,9,9,12,13,17,20,21,23,26,27,29,27,31,34,39,38,39,45,48,46,49,54,57,57,62,62,67,71,68,69,72,76,79,82,84,87,88,91,97,97,97,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100],
  "top:1": [100,100,100,100,100,100,100,100,100,100,100,99,97,94,94,94,91,92,94,89,90,86,88,85,82,84,85,83,75,76,77,75,77,78,74,68,68,67,62,60,57,59,63,63,63,61,65,63,65,68,67,67,68,67,73,63,62,64,62,62,57,56,54,53,50,45,46,49,50,48,46,47,48,49,47,47,45,43,43,45,42],
  "top:1.5": [100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,98,98,95,94,97,97,97,96,95,91,95,96,97,96,100,100,100,100,100,100,100,100,100,99,100,100,100,100,100,100,100,98,98,98,93,91,96,98,96,93,92,92,93,94,92,91,94,95,93,96,95,93],
  "top:2": [100,100,100,100,100,100,100,100,100,100,98,99,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,99,100,100,100,100,100,100,100,100,100,100,100,100,100,100,94,94,96,98,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100],
  "top:3": [100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100],
  "top:4": [100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100],
};

export function simModel(params = {}, variant = BASE_VARIANT) {
  const name = VARIANTS[variant] ? variant : BASE_VARIANT, v = params.size, w = v !== null && Number.isFinite(Number(v)) ? Number(v) : 3;
  const size = SIZES.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a), 3), rows = RUNS[`${name}:${size}`];
  const first = rows.findIndex((h) => h >= 90), end = rows[SHAKES], below = name === "bottom" ? 1 : 0;
  return {
    variant: name, size, below, reached: first >= 0 ? 1 : 0, shakes: Math.max(0, first), end,
    topText: first < 0 ? `not in ${SHAKES} shakes` : below ? `after ${first} shakes` : "from the start", endText: `${end} % up`,
  };
}
