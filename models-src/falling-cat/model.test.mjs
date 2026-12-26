import test from "node:test";
import assert from "node:assert/strict";
import { pose, simModel, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const RAD = Math.PI / 180;

test("full tuck and a 180 degree twist turn the body 180 degrees (paper, eq. 20)", () => {
  const p = { tuckPct: 100, twistDeg: 180, takeTurns: 1 };
  near(pose(1, p).front, 180, 1e-9, "front");
  near(pose(1, p).rear, 180, 1e-9, "rear");
  near(pose(0.48, p).waist, 180, 1e-9, "largest twist");
});

test("the turn matches the integral of eq. 17, done here on its own", () => {
  for (const tuckPct of [0, 30, 50, 80, 90]) for (const twistDeg of [60, 180]) {
    const p = { tuckPct, twistDeg, takeTurns: 1 };
    let mean = 0, last = pose(0, p);
    const N = 20000;
    for (let i = 1; i <= N; i++) {
      const s = pose(i / N, p), q = pose((i - 0.5) / N, p);
      mean += 0.5 * ((q.r1 ** 2 - q.r2 ** 2) / (q.r1 ** 2 + q.r2 ** 2)) * -(s.waist - last.waist); // psi = rear - front
      last = s;
    }
    near((pose(1, p).front + pose(1, p).rear) / 2, mean, 1e-3, `${tuckPct} ${twistDeg}`);
  }
});

test("four moving weights have zero total angular momentum at every moment", () => {
  // Paper, eqs. 1 to 9: a weight m at distance r and a weight M at m r / M on the other side, on each half.
  const m = 1, M = 6, mu = m / M, h = 1e-6;
  const weights = (t, p) => {
    const s = pose(t, p), out = [];
    for (const [r, a, z] of [[s.r1, s.front, -1], [s.r2, s.rear, 1]]) {
      const c = Math.cos(a * RAD), d = Math.sin(a * RAD);
      out.push([m, r * c, r * d, z], [M, -mu * r * c, -mu * r * d, z]);
    }
    return out;
  };
  for (const v of Object.values(VARIANTS)) for (let i = 1; i < 60; i++) {
    const p = { tuckPct: 80, twistDeg: 180, takeTurns: v.takeTurns }, t = i / 60;
    const A = weights(t - h, p), B = weights(t + h, p), C = weights(t, p), L = [0, 0, 0];
    let size = 0;
    C.forEach(([w, x, y, z], k) => {
      const u = (B[k][1] - A[k][1]) / (2 * h), q = (B[k][2] - A[k][2]) / (2 * h);
      L[0] += w * -z * q; L[1] += w * z * u; L[2] += w * (x * q - y * u);
      size += Math.abs(w * (x * q - y * u));
    });
    for (const x of L) near(x, 0, 1e-6 * Math.max(1, size), `t=${t}`);
  }
});

test("no turn without a difference between the legs, or without a twist", () => {
  for (let k = 0; k <= 90; k += 10) assert.equal(simModel({ tuckPct: k }, "together").turnDeg, 0);
  assert.equal(simModel({ tuckPct: 0 }, "turns").turnDeg, 0);
  assert.equal(simModel({ twistDeg: 0 }, "turns").turnDeg, 0);
});

test("values used in the text", () => {
  assert.deepEqual([0, 50, 60, 70, 80, 90].map((k) => simModel({ tuckPct: k }, "turns").turnDeg), [0, 108, 130, 150, 166, 176]);
  assert.equal(simModel({ tuckPct: 60 }, "turns").outcome, "side");
  assert.equal(simModel({ tuckPct: 70 }, "turns").outcome, "feet");
  assert.equal(simModel({ tuckPct: 80, twistDeg: 90 }, "turns").turnDeg, 83);
});

test("starts and ends straight, with legs out", () => {
  for (const t of [0, 1]) { const s = pose(t, { tuckPct: 80, twistDeg: 180, takeTurns: 1 }); near(s.waist, 0, 1e-9, "waist"); near(s.r1, 1, 1e-9, "r1"); near(s.r2, 1, 1e-9, "r2"); }
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const k of [undefined, null, "x", -5, 999, 17.4]) {
    const s = simModel({ tuckPct: k, twistDeg: k }, v);
    assert.deepEqual(s, simModel({ tuckPct: k, twistDeg: k }, v));
    assert.ok(Number.isFinite(s.turnDeg)); assert.equal(s.totalSpin, 0);
  }
});
