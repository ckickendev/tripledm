import test from "node:test";
import assert from "node:assert/strict";
import { BASE_VARIANT, BEATS, RATE, READ_BYTES, READS, simModel, STICK, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("each half has 32 wires and gives 64 bytes, both together 128 bytes (Micron)", () => {
  const s = simModel({}, "ddr5");
  assert.equal(s.bytesSent, 64); assert.equal(s.chips, 4); assert.equal(s.wasted, 0); assert.equal(s.bytesSent * s.halves, 128);
  assert.equal(s.perChip, 16);
});

test("without the split one read sends 128 bytes and half of them are not needed", () => {
  const s = simModel({}, "wide");
  assert.equal(s.bytesSent, 128); assert.equal(s.wasted, 64); assert.equal(s.chips, 8);
});

test("peak speeds agree with the published table for DDR5-5600: 44.8 and 22.4 GB/s", () => {
  assert.equal(simModel({ rate: 5600 }, "ddr5").peak, 44.8);
  assert.equal(simModel({ rate: 5600 }, "half").peak, 22.4);
  assert.equal(simModel({ rate: 6400 }, "ddr5").peak, 51.2);
});

test("the times agree with a beat by beat count", () => {
  for (const variant of Object.keys(VARIANTS)) for (let rate = RATE.min; rate <= RATE.max; rate += RATE.step) for (let sideA = 0; sideA <= READS; sideA++) {
    const s = simModel({ rate, sideA }, variant), left = [...s.queues];
    let beats = 0, bytes = 0;
    while (left.some((n) => n > 0)) { for (let q = 0; q < left.length; q++) if (left[q] > 0) { bytes += READ_BYTES; left[q]--; } beats += BEATS; }
    near(s.timeNs, (beats * 1000) / rate, 0.006, `${variant} ${rate} ${sideA}`);
    assert.equal(bytes, READS * READ_BYTES);
    near(s.speed, bytes / ((beats * 1000) / rate), 0.051, "useful speed");
    assert.ok(s.speed <= s.peak + 0.051, "never faster than the wires allow");
  }
});

test("the split halves the time only when the reads are shared evenly", () => {
  const even = simModel({ sideA: 4 }, "ddr5"), one = simModel({ sideA: 8 }, "ddr5"), wide = simModel({}, "wide");
  assert.equal(even.timeNs, 10); assert.equal(one.timeNs, 20); assert.equal(wide.timeNs, 20); assert.equal(simModel({}, "half").timeNs, 20);
  assert.equal(even.speed, 51.2); assert.equal(one.speed, 25.6); assert.equal(simModel({ sideA: 0 }, "ddr5").timeNs, 20);
  for (let a = 0; a <= READS; a++) assert.equal(simModel({ sideA: a }, "ddr5").timeNs, simModel({ sideA: READS - a }, "ddr5").timeNs);
});

test("the last step can be solved, and only with an even share", () => {
  const good = [];
  for (let rate = RATE.min; rate <= RATE.max; rate += RATE.step) for (let sideA = 0; sideA <= READS; sideA++) if (simModel({ rate, sideA }, "ddr5").timeNs <= 8) good.push([rate, sideA]);
  assert.deepEqual(good, [[8000, 4], [8400, 4], [8800, 4], [9200, 4]]);
  assert.ok(simModel({ rate: 6400, sideA: 7 }, "ddr5").timeNs > 8, "it does not start solved");
});

test("the outline has 288 pins, and the parts are on the board and do not overlap the notch", () => {
  assert.equal((STICK.leftPins + STICK.rightPins) * 2, STICK.pins);
  assert.equal(STICK.chipX.length, 8);
  STICK.chipX.forEach((x, i) => { assert.ok(x - STICK.chipW / 2 > 0 && x + STICK.chipW / 2 < STICK.length); if (i) assert.ok(x - STICK.chipX[i - 1] > STICK.chipW); });
  assert.equal(STICK.chipX.filter((x) => x < STICK.notch).length, 4);
});

test("strange input gives a normal answer", () => {
  for (const p of [undefined, null, {}, { rate: NaN, sideA: "x" }, { rate: -5, sideA: 99 }, { rate: Infinity, sideA: null }]) for (const v of [undefined, "nope", "toString", "ddr5", "wide", "half"]) {
    const s = simModel(p ?? undefined, v);
    for (const [k, x] of Object.entries(s)) if (typeof x === "number") assert.ok(Number.isFinite(x), k);
  }
  assert.deepEqual(simModel({}, "nope"), simModel({}, BASE_VARIANT));
});
