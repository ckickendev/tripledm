import test from "node:test";
import assert from "node:assert/strict";
import { bestAgainst, DICE, NAMES, pairsWon, random, ROLLS, simModel } from "./model.mjs";

test("the dice are the ones printed in the paper", () => {
  assert.deepEqual(NAMES.map((n) => DICE[n].faces.join("")), ["004444", "333333", "222266", "111555"]);
});

test("each die beats the next with 24 of 36 pairs, and the last beats the first", () => {
  for (let i = 0; i < 4; i++) {
    const a = NAMES[i], b = NAMES[(i + 1) % 4];
    assert.equal(pairsWon(a, b), 24); assert.equal(pairsWon(b, a), 12); assert.equal(bestAgainst(b), a);
  }
});

test("no pair of dice can tie, and the two other match-ups are 16 to 20 and 18 to 18", () => {
  for (const a of NAMES) for (const b of NAMES) if (a !== b) assert.equal(pairsWon(a, b) + pairsWon(b, a), 36);
  assert.equal(pairsWon("red", "green"), 16); assert.equal(pairsWon("blue", "gold"), 18);
});

test("every die is beaten by another one, so there is no best die", () => {
  for (const n of NAMES) assert.ok(NAMES.some((m) => m !== n && pairsWon(m, n) > 18));
});

test("the rolls are fair: each face comes up about once in six", () => {
  const next = random(7), n = 60000, count = Array(6).fill(0);
  for (let i = 0; i < n; i++) count[Math.floor(next() * 6)]++;
  const chi = count.reduce((s, c) => s + (c - n / 6) ** 2 / (n / 6), 0);
  assert.ok(chi < 20.5, `chi square ${chi}`);            // 0.1 percent limit for 5 degrees of freedom
});

test("all games together agree with the exact chance", () => {
  let won = 0, n = 0;
  for (const v of NAMES) for (let game = 1; game <= 20; game++) { const s = simModel({ rolls: 1000, game }, v); won += s.myWins; n += 1000; }
  assert.ok(Math.abs(won / n - 2 / 3) < 4 * Math.sqrt(2 / 9 / n), `${won / n}`);
});

test("values used in the text", () => {
  for (const v of NAMES) {
    for (let game = 1; game <= 20; game++) assert.equal(simModel({ rolls: 1000, game }, v).leader, "me");
    assert.ok([...Array(20)].some((_, i) => simModel({ rolls: 10, game: i + 1 }, v).leader === "you"), v);
  }
  assert.equal(simModel({ rolls: 10, game: 1 }, "red").leader, "me");
});

test("pure and finite for odd inputs", () => {
  for (const v of [...NAMES, "nope"]) for (const k of [undefined, null, "x", -5, 9999, 17.4]) {
    const s = simModel({ rolls: k, game: k }, v);
    assert.deepEqual(s, simModel({ rolls: k, game: k }, v)); assert.ok(ROLLS.includes(s.rolls)); assert.equal(s.myWins + s.yourWins, s.rolls);
  }
});
