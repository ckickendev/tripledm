// Single source of truth for "trick-dice": the four dice of Bradley Efron, as printed by Conrey et al. (2016).
// Exact chances come from listing all 36 pairs of faces. The rolls use a fixed list of random numbers for each game,
// so that a game can be shown again. Embedded verbatim into the HTML by build.mjs.

export const DICE = {
  red: { label: "Red", faces: [0, 0, 4, 4, 4, 4] },
  blue: { label: "Blue", faces: [3, 3, 3, 3, 3, 3] },
  green: { label: "Green", faces: [2, 2, 2, 2, 6, 6] },
  gold: { label: "Gold", faces: [1, 1, 1, 5, 5, 5] },
};
export const NAMES = Object.keys(DICE);
export const VARIANTS = Object.fromEntries(NAMES.map((n) => [n, { label: DICE[n].label }]));
export const BASE_VARIANT = "red";
export const ROLLS = [10, 50, 100, 500, 1000];

/** In how many of the 36 pairs of faces does die a show more than die b? */
export function pairsWon(a, b) {
  let won = 0;
  for (const x of DICE[a].faces) for (const y of DICE[b].faces) if (x > y) won++;
  return won;
}
/** The die that wins most often against the given one. */
export const bestAgainst = (die) => NAMES.filter((n) => n !== die).reduce((a, b) => (pairsWon(b, die) > pairsWon(a, die) ? b : a));

/** Small random number generator (mulberry32). */
export function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const cache = {};
export function simModel(params = {}, variant = BASE_VARIANT) {
  const yours = DICE[variant] ? variant : BASE_VARIANT, num = (v, d) => (Number.isFinite(Number(v ?? NaN)) ? Number(v) : d);
  const want = num(params.rolls, 100), rolls = ROLLS.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
  const game = Math.max(1, Math.min(20, Math.round(num(params.game, 1))));
  return (cache[`${yours}:${rolls}:${game}`] ||= play(yours, rolls, game));
}

function play(yours, rolls, game) {
  const mine = bestAgainst(yours), next = random(1000 * game + NAMES.indexOf(yours)), list = [];
  let myWins = 0;
  for (let i = 0; i < rolls; i++) {
    const y = Math.floor(next() * 6), m = Math.floor(next() * 6);
    if (DICE[mine].faces[m] > DICE[yours].faces[y]) myWins++;
    list.push([y, m, myWins]);
  }
  const exact = pairsWon(mine, yours);
  return {
    yours, mine, yourName: DICE[yours].label, myName: DICE[mine].label, rolls, game, exact, exactPct: Math.round((100 * exact) / 36),
    myWins, yourWins: rolls - myWins, leader: myWins * 2 > rolls ? "me" : myWins * 2 < rolls ? "you" : "tie", list,
  };
}
