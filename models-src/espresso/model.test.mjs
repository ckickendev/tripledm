import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { simModel } from "./model.mjs";

const at = (pressureBar, grindPct = 100) => simModel({ pressureBar, grindPct }, "reference");
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

describe("espresso model", () => {
  it("matches hand interpolation between the measured points", () => {
    near(at(5).flowGps, 2.06 - (0.12 * 0.5) / 1.1, 0.0051);
    near(at(9).flowGps, 1.83 - (0.05 * 0.3) / 1.7, 0.0051);
    near(at(12).flowGps, 1.78 - (0.19 * 1.6) / 2, 0.0051);
    near(at(2).flowGps, 0.42 + (0.66 * 0.5) / 1.6, 0.0051);
  });
  it("peaks at 5 bar on the slider and falls beyond it", () => {
    const f = Array.from({ length: 12 }, (_, i) => at(i + 1).flowGps);
    for (let i = 1; i < 5; i++) assert.ok(f[i] > f[i - 1]);
    for (let i = 5; i < 12; i++) assert.ok(f[i] < f[i - 1], `bar ${i + 1}`);
  });
  it("reproduces the measured spread of shot times across the grind range", () => {
    // 37.5 s at the finest setting against 24.2 s at the coarsest, read from Fig. 4A.
    near(at(6, 135).flowGps / at(6, 65).flowGps, 37.5 / 24.2, 0.04);
    for (let g = 70; g <= 135; g += 5) assert.ok(at(9, g).flowGps > at(9, g - 5).flowGps);
  });
  it("accepts the challenge only at 5 bar on the reference grind", () => {
    const ok = (s) => s.grindPct === 100 && s.cupGrams >= 40;
    for (let p = 1; p <= 12; p++) assert.equal(ok(at(p)), p === 5);
    assert.equal(ok(at(5, 120)), false);
  });
  it("stays finite for bad input, clamps, and separates presets", () => {
    for (const p of [null, {}, { pressureBar: NaN, grindPct: "x" }, { pressureBar: 1e9, grindPct: -5 }])
      for (const v of Object.values(simModel(p, "unknown"))) assert.ok(Number.isFinite(v));
    assert.equal(at(99).pressureBar, 12);
    assert.notEqual(simModel({}, "finer").cupGrams, simModel({}, "reference").cupGrams);
  });
});
