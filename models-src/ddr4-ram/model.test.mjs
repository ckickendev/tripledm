import test from "node:test";
import assert from "node:assert/strict";
import { simModel, STICK, VARIANTS } from "./model.mjs";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("DDR4-3200 matches Ghose et al. (2019), Kingston KVR32N22S8/8 and Seshadri & Mutlu (2020)", () => {
  const s = simModel({ busClock: 1600 }, "ddr4");
  // Ghose et al. Table 1: Data Rate 3200 MT/s, Clock Frequency 1600 MHz, 64-bit channel, 16 banks, 4 * 25.6 = 102.4 GB/s
  assert.equal(s.busClock, 1600);
  assert.equal(s.transferRate, 3200);
  assert.equal(s.busBits, 64);
  assert.equal(s.banks, 16);
  assert.equal(s.bandwidthGBs, 25.6);
  near(s.bandwidthGBs * 4, 102.4, 1e-9, "four-channel DDR4-3200 peak bandwidth");

  // Seshadri & Mutlu Sec 2.2.4 & 2.3: 64-bit bank output -> 8-bit chip output over 4 cycles; 8 chips -> 64 bytes per burst
  assert.equal(s.burstCycles, 4);
  assert.equal(s.coreClock, 400);
  assert.equal(s.burstBytes, 64);

  // Kingston KVR32N22S8/8: 288 pins, 1.2 V, CL22 at 0.625 ns = 13.75 ns
  assert.equal(s.pins, 288);
  assert.equal(s.vddVolts, 1.2);
  assert.equal(s.clockPeriodNs, 0.625);
  assert.equal(s.clNs, 13.75);
});

test("DDR4-1600 and DDR4-2400 standard bins give exact published numbers", () => {
  const d1600 = simModel({ busClock: 800 }, "ddr4");
  assert.equal(d1600.transferRate, 1600);
  assert.equal(d1600.coreClock, 200);
  assert.equal(d1600.bandwidthGBs, 12.8);

  const d2400 = simModel({ busClock: 1200 }, "ddr4");
  assert.equal(d2400.transferRate, 2400);
  assert.equal(d2400.coreClock, 300);
  assert.equal(d2400.bandwidthGBs, 19.2);
});

test("independent bandwidth calculation: burstBytes / burstNs equals transferRate * busBytes / 1000", () => {
  for (const v of Object.keys(VARIANTS)) {
    for (let clock = 800; clock <= 1600; clock += 100) {
      const s = simModel({ busClock: clock }, v);
      const exactPeriodNs = 1000 / s.busClock;
      const exactBurstNs = s.burstCycles * exactPeriodNs;
      const bwFromBurst = s.burstBytes / exactBurstNs; // bytes / ns = GB/s
      near(bwFromBurst, s.bandwidthGBs, 1e-9, `${v}@${clock}`);
      near(s.coreClock * s.prefetch, s.transferRate, 1e-9, `8n prefetch ${v}@${clock}`);
      assert.equal(s.busClock * s.edges, s.transferRate);
    }
  }
});

test("SDR halves transfer rate and bandwidth; single chip cuts bandwidth to one eighth", () => {
  for (let clock = 800; clock <= 1600; clock += 100) {
    const ddr = simModel({ busClock: clock }, "ddr4");
    const sdr = simModel({ busClock: clock }, "sdr");
    const one = simModel({ busClock: clock }, "onechip");

    assert.equal(sdr.transferRate * 2, ddr.transferRate);
    near(sdr.bandwidthGBs * 2, ddr.bandwidthGBs, 1e-9, `sdr bw @${clock}`);
    assert.equal(sdr.burstCycles, ddr.burstCycles * 2);

    assert.equal(one.transferRate, ddr.transferRate);
    assert.equal(one.coreClock, ddr.coreClock);
    assert.equal(one.busBits * 8, ddr.busBits);
    assert.equal(one.burstBytes * 8, ddr.burstBytes);
    near(one.bandwidthGBs * 8, ddr.bandwidthGBs, 1e-9, `onechip bw @${clock}`);
  }
});

test("step 7 challenge passes only at DDR4 1200 MHz (2400 MT/s, 19.2 GB/s)", () => {
  const pass = (s) => s.mode === "ddr4" && s.transferRate === 2400 && s.bandwidthGBs === 19.2;
  assert.equal(pass(simModel({ busClock: 1200 }, "ddr4")), true);
  assert.equal(pass(simModel({ busClock: 1100 }, "ddr4")), false);
  assert.equal(pass(simModel({ busClock: 1300 }, "ddr4")), false);
  assert.equal(pass(simModel({ busClock: 1200 }, "sdr")), false);
  assert.equal(pass(simModel({ busClock: 1200 }, "onechip")), false);
});

test("physical stick constants match Kingston blueprint", () => {
  assert.equal(STICK.lengthMm, 133.35);
  assert.equal(STICK.heightMm, 31.25);
  assert.equal(STICK.notchMm, 72.25);
  assert.ok(STICK.notchMm > STICK.lengthMm / 2, "key notch is off-center");
  assert.equal(STICK.bankGroups * STICK.banksPerGroup, STICK.banks);
});

test("pure and finite for strange inputs", () => {
  for (const v of [...Object.keys(VARIANTS), "nope", undefined]) {
    for (const c of [undefined, null, "fast", NaN, -999, 0, 1234.56, 99999]) {
      const a = simModel({ busClock: c }, v);
      const b = simModel({ busClock: c }, v);
      assert.deepEqual(a, b);
      for (const [k, val] of Object.entries(a)) {
        if (k !== "mode") assert.ok(Number.isFinite(val), `${k} finite`);
      }
      assert.ok(a.busClock >= 800 && a.busClock <= 1600);
    }
  }
});
