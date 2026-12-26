// Single source of truth for "hundred-prisoners": the 100 prisoners problem (Curtin and Warshauer 2006).
// 100 slips lie in 100 boxes in random order. Each prisoner may open a limited number of boxes.
// Follow plan: open the box with your own number, then the box named on the slip you find, and so on.
// Every prisoner then walks along one loop, so all succeed exactly when no loop is longer than the limit.
// Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = {
  follow: { label: "Follow the slips", follow: 1 },
  random: { label: "Open at random", follow: 0 },
};
export const BASE_VARIANT = "follow";
export const N = 100;
export const TRIALS = 10000;

/** Small repeatable random number generator (mulberry32). */
export function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The numbers 0 to n-1 in random order (Fisher and Yates). */
export function shuffled(n, rand) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const shuffle = (seed, n = N) => shuffled(n, dice(seed * 7919));

/** Loops of a shuffle, longest first. */
export function loopsOf(slips) {
  const seen = new Array(slips.length).fill(false), loops = [];
  for (let i = 0; i < slips.length; i++) {
    if (seen[i]) continue;
    const loop = [];
    for (let b = i; !seen[b]; b = slips[b]) { seen[b] = true; loop.push(b); }
    loops.push(loop);
  }
  return loops.sort((a, b) => b.length - a.length);
}

/** Exact chance that a random order of n numbers has no loop longer than limit. */
export function chanceFollow(limit, n = N) {
  const p = [1];
  for (let m = 1; m <= n; m++) {
    let sum = 0;
    for (let k = 1; k <= Math.min(m, limit); k++) sum += p[m - k]; // number m lies in a loop of length k with chance 1/m
    p.push(sum / m);
  }
  return p[n];
}
export const chanceRandom = (limit, n = N) => (limit / n) ** n;

/** Boxes that one prisoner opens, in order. It ends with their own number, or at the limit. */
export function search(slips, prisoner, limit, follow, seed) {
  const path = [];
  if (follow) {
    for (let b = prisoner; path.length < limit; b = slips[b]) { path.push(b); if (slips[b] === prisoner) break; }
  } else {
    for (const b of shuffled(slips.length, dice(seed * 104729 + prisoner * 31 + 5))) {
      if (path.length === limit) break;
      path.push(b);
      if (slips[b] === prisoner) break;
    }
  }
  return path;
}

const cache = {};
const longest = () => (cache.longest ||= Array.from({ length: TRIALS }, (_, i) => loopsOf(shuffle(i + 1))[0].length));

/** How many of the first 10,000 shuffles end with every prisoner finding their number. */
function winsInTrials(limit, follow) {
  const key = follow + ":" + limit;
  if (cache[key] !== undefined) return cache[key];
  if (follow) return (cache[key] = longest().filter((l) => l <= limit).length);
  let wins = 0;
  for (let s = 1; s <= TRIALS; s++) {
    const rand = dice(s * 15485863);
    let all = true;
    for (let p = 0; p < N && all; p++) all = Math.floor(rand() * N) < limit; // place of the own slip in a random opening order
    if (all) wins++;
  }
  return (cache[key] = wins);
}

export function simModel(params = {}, variant = BASE_VARIANT) {
  const spec = VARIANTS[variant] || VARIANTS[BASE_VARIANT];
  const num = (x, d, min, max) => Math.max(min, Math.min(max, Math.round(Number.isFinite(Number(x ?? NaN)) ? Number(x) : d)));
  const shuffleNo = num(params.shuffleNo, 1, 1, 100), limit = num(params.limit, 50, 10, 100), follow = num(params.follow, spec.follow, 0, 1);
  const key = `run:${shuffleNo}:${limit}:${follow}`;
  return (cache[key] ||= run(shuffleNo, limit, follow));
}

function run(shuffleNo, limit, follow) {
  const slips = shuffle(shuffleNo), loops = loopsOf(slips);
  const paths = slips.map((_, p) => search(slips, p, limit, follow, shuffleNo));
  const found = paths.map((path, p) => slips[path[path.length - 1]] === p);
  const foundCount = found.filter(Boolean).length;
  const chance = follow ? chanceFollow(limit) : chanceRandom(limit), pct = chance * 100;
  return {
    shuffleNo, limit, follow, slips, loops, paths, found, foundCount,
    longestLoop: loops[0].length, chancePct: Number(pct.toFixed(1)),
    chanceText: pct >= 99.95 && limit < N ? "over 99.9%" : pct >= 0.1 || pct === 0 ? `${pct.toFixed(1)}%` : "almost 0%",
    wins: winsInTrials(limit, follow),
    outcome: foundCount === N ? "free" : "caught",
    result: foundCount === N ? "All go free" : "All stay in",
  };
}
