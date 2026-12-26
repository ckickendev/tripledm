import test from "node:test";
import assert from "node:assert/strict";
import { advance, body, energy, INERTIA, NUT, simModel, spin, toSpace, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const [Ix, Iy, Iz] = INERTIA;

test("published plate, Deriglazov (2024): the flip follows tanh(22.423 t)", () => {
  const I = [20, 53, 65], W = 2 * Math.PI * 5;  // sides 7, 4 and 2 cm, factor m/12 left out
  const down = I[0] * (I[1] - I[0]);
  const a = Math.sqrt((I[2] * (I[2] - I[1])) / down), b = Math.sqrt((I[2] * (I[2] - I[0])) / (I[1] * (I[1] - I[0])));
  for (const way of [1, -1]) {
    // The start of the paper's solution, eq. 13, at t = 0: exactly on the edge between two kinds of motion.
    let s = [[I[0] * a * W, 0, I[2] * W], [0, 0, 0, 1]];
    const dt = 1e-4 * way;
    for (let n = 1; n <= 1000; n++) {
      s = advance(s, I, dt);
      const w2 = s[0][1] / I[1];
      near(Math.abs(w2), b * W * Math.tanh(22.423 * n * 1e-4), 0.01, `t = ${n * dt}`);
    }
  }
});

test("published tennis racket, Van Damme et al. (2016), table 1: twist of pi (1 - 0.0732)", () => {
  // Start on the edge case, turned by e0 = 0.1150 from the middle axis, and stop after one full turn of the handle.
  const I = [1210, 16380, 17480], e0 = 0.115, L = I[1];
  const c = 1 / I[0] - 1 / I[1], b = 1 / I[1] - 1 / I[2];
  const psi = (M) => Math.atan2(M[2], -M[1]);
  const along = Math.sqrt((b * Math.sin(e0) ** 2) / (c + b * Math.sin(e0) ** 2)); // from energy = L^2 / (2 I2)
  const across = Math.sqrt(1 - along ** 2);
  let s = [[L * along, -L * across * Math.cos(e0), L * across * Math.sin(e0)], [0, 0, 0, 1]], phi = 0;
  near(energy(s[0], I), L * L / 2 / I[1], 1e-6 * L, "on the edge case");
  const rate = (M) => L * (Math.sin(psi(M)) ** 2 / I[2] + Math.cos(psi(M)) ** 2 / I[1]);
  while (phi < 2 * Math.PI) { const r = rate(s[0]); s = advance(s, I, 2e-4); phi += ((r + rate(s[0])) / 2) * 2e-4; }
  near(psi(s[0]) - e0, Math.PI * (1 - 0.0732), 0.01, "twist");
});

test("the hole axis is the middle one: wings easiest, propeller hardest", () => {
  assert.ok(Ix < Iz && Iz < Iy, `${INERTIA}`);
});

test("moments of the drawn shape match a sum over small cubes", () => {
  const d = 0.25, sum = { m: 0, z: 0, xx: 0, yy: 0, zz: 0 }, { rOuter: R, rInner: r, height } = NUT.hub;
  const inside = (x, z) => {
    let hit = false;
    for (let i = 0, p = NUT.wing, j = p.length - 1; i < p.length; j = i++)
      if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit;
    return hit;
  };
  const cube = (x, y, z, n = 1) => { sum.m += n; sum.z += n * z; sum.xx += n * x * x; sum.yy += n * y * y; sum.zz += n * z * z; };
  for (let x = -28 + d / 2; x < 28; x += d) for (let z = d / 2; z < 24; z += d) for (let y = -10 + d / 2; y < 10; y += d) {
    const q = Math.hypot(x, y);
    if (z < height && q < R && q > r) cube(x, y, z);
    if (Math.abs(y) < NUT.thick / 2 && inside(Math.abs(x), z)) cube(x, y, z);
  }
  const v = d ** 3, cz = sum.z / sum.m, b = body();
  const zz = sum.zz - sum.m * cz * cz;
  near(b.cz, cz, 0.05, "balance height");
  [sum.yy + zz, sum.xx + zz, sum.xx + sum.yy].forEach((e, i) => near(b.I[i] / (e * v), 1, 0.01, `moment ${i}`));
});

test("energy and angular momentum stay the same for 20 seconds", () => {
  for (const v of Object.keys(VARIANTS)) for (const tilt of [0.1, 1, 5]) {
    const { M, q, L } = spin(v, tilt, 3), { axis, toward } = VARIANTS[v], a = (tilt * Math.PI) / 180, M0 = [0, 0, 0];
    M0[axis] = L * Math.cos(a); M0[toward] = L * Math.sin(a);
    near(energy(M, INERTIA) / energy(M0, INERTIA), 1, 1e-6, "energy");
    const out = toSpace(q, M).map((e) => e / L);
    near(out[0], 0, 1e-3, "x"); near(out[1], 1, 1e-5, "y"); near(out[2], 0, 1e-3, "z");
  }
});

test("time between flips matches the exact elliptic integral", () => {
  const agm = (a, b) => { for (let i = 0; i < 40; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)]; return a; };
  for (const tilt of [0.1, 0.5, 1, 5]) for (const turns of [1, 2]) {
    const { flips, L } = spin("thread", tilt, turns), a = (tilt * Math.PI) / 180;
    const E2 = L * L * (Math.cos(a) ** 2 / Iz + Math.sin(a) ** 2 / Ix); // twice the energy
    // Landau and Lifshitz, Mechanics, section 37, with 1 = hardest and 3 = easiest axis for this kind of orbit.
    const p = (Iz - Ix) * (E2 * Iy - L * L), k2 = ((Iy - Iz) * (L * L - E2 * Ix)) / p;
    const half = (2 * (Math.PI / 2 / agm(1, Math.sqrt(1 - k2)))) * Math.sqrt((Ix * Iy * Iz) / p);
    near((flips.at(-1) - flips[0]) / (flips.length - 1) / half, 1, 2e-3, `${tilt} ${turns}`);
  }
});

test("only the middle axis flips", () => {
  for (const t of [0.1, 0.2, 0.5, 1, 2, 5]) for (const n of [0.5, 1, 3]) {
    assert.ok(simModel({ tiltDeg: t, turns: n }, "thread").flips >= 2, `${t} ${n}`);
    for (const v of ["wings", "flat"]) {
      const s = simModel({ tiltDeg: t, turns: n }, v);
      assert.equal(s.flips, 0); assert.ok(s.mostDeg <= t + 1, `${v} ${t} ${s.mostDeg}`);
    }
  }
});

test("pure and finite for odd inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope"]) for (const x of [undefined, null, "x", -5, 999]) {
    const s = simModel({ tiltDeg: x, turns: x }, v);
    assert.deepEqual(s, simModel({ tiltDeg: x, turns: x }, v));
    for (const n of Object.values(s)) assert.ok(typeof n === "string" || Number.isFinite(n));
  }
});
