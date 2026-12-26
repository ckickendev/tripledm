import test from "node:test";
import assert from "node:assert/strict";
import { chanceFollow, chanceRandom, dice, loopsOf, search, shuffle, shuffled, simModel, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("exact chances match the numbers printed in Curtin and Warshauer (2006)", () => {
  near(chanceFollow(50, 100), 0.311828, 5e-7, "100 players");
  near(chanceFollow(5, 10), 893 / 2520, 1e-12, "10 players");
  near(chanceFollow(1000, 2000), 0.306853, 3e-4, "many players");
  near(chanceRandom(5, 10), 1 / 1024, 1e-15, "10 players at random");
  assert.ok(chanceRandom(50) < 1e-30);
});

test("the general formula agrees with one minus a sum of fractions for limits of half or more", () => {
  for (let limit = 50; limit <= 100; limit++) {
    let sum = 0;
    for (let k = limit + 1; k <= 100; k++) sum += 1 / k;
    near(chanceFollow(limit), 1 - sum, 1e-12, `${limit}`);
  }
});

test("the exact chance agrees with every order of 7 numbers, counted one by one", () => {
  const all = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => all([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])));
  const orders = all([0, 1, 2, 3, 4, 5, 6]);
  assert.equal(orders.length, 5040);
  for (let limit = 1; limit <= 7; limit++) near(orders.filter((o) => loopsOf(o)[0].length <= limit).length / 5040, chanceFollow(limit, 7), 1e-12, `${limit}`);
});

test("the paper's example of 10 lockers has loops of 4, 3 and 3", () => {
  const slips = [6, 8, 9, 7, 2, 4, 1, 5, 10, 3].map((x) => x - 1);
  assert.deepEqual(loopsOf(slips).map((l) => l.length), [4, 3, 3]);
  assert.deepEqual(search(slips, 0, 5, 1, 1).map((b) => b + 1), [1, 6, 4, 7]);
});

test("40,000 fresh shuffles agree with the exact chance", () => {
  const rand = dice(2026);
  let wins = 0;
  for (let i = 0; i < 40000; i++) if (loopsOf(shuffled(100, rand))[0].length <= 50) wins++;
  near(wins / 40000, 0.311828, 0.0093, "within four standard errors");
});

test("the 10,000 numbered shuffles agree with the exact chance", () => {
  for (let limit = 30; limit <= 100; limit += 10) near(simModel({ limit }, "follow").wins / 10000, chanceFollow(limit), 0.02, `${limit}`);
  assert.equal(simModel({ limit: 50 }, "follow").wins, 3099);
  assert.equal(simModel({ limit: 50 }, "random").wins, 0);
});

test("everybody succeeds exactly when the longest loop fits in the limit", () => {
  for (let shuffleNo = 1; shuffleNo <= 100; shuffleNo++) for (const limit of [10, 40, 50, 60, 100]) {
    const s = simModel({ shuffleNo, limit }, "follow");
    assert.equal(s.outcome === "free", s.longestLoop <= limit);
    assert.equal(s.foundCount, s.loops.filter((l) => l.length <= limit).reduce((n, l) => n + l.length, 0));
  }
});

test("both plans follow the rules: at most the limit, never a box twice, about half find their number", () => {
  let found = { follow: 0, random: 0 };
  for (const v of Object.keys(VARIANTS)) for (let shuffleNo = 1; shuffleNo <= 100; shuffleNo++) {
    const s = simModel({ shuffleNo }, v);
    assert.deepEqual([...s.slips].sort((a, b) => a - b), shuffle(1).map((_, i) => i));
    for (const path of s.paths) { assert.ok(path.length <= 50 && path.length > 0); assert.equal(new Set(path).size, path.length); }
    found[v] += s.foundCount;
  }
  near(found.random / 10000, 0.5, 0.03, "random");
  near(found.follow / 10000, 0.5, 0.08, "follow");
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const k of [undefined, null, "x", -5, 9999, 17.4]) {
    const s = simModel({ shuffleNo: k, limit: k }, v);
    assert.deepEqual(s, simModel({ shuffleNo: k, limit: k }, v));
    assert.ok(Number.isFinite(s.chancePct) && Number.isFinite(s.wins));
  }
});
