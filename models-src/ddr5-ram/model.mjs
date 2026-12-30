// How a DDR5 stick answers eight reads of 64 bytes, and what changes when the stick is not split in two halves.
// Numbers: Kingston KVR64A52BS8-16 (2024), Kingston DDR5 overview (2022), Micron client module paper (2021).
// Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = {
  ddr5: { label: "DDR5: two halves", halves: 2, wiresPerHalf: 32, fitted: 8 },
  wide: { label: "What if: no split", halves: 1, wiresPerHalf: 64, fitted: 8 },
  half: { label: "Half a stick", halves: 1, wiresPerHalf: 32, fitted: 4 },
};
export const BASE_VARIANT = "ddr5";

export const WIRES_PER_CHIP = 8;      // a "x8" chip
export const BEATS = 16;              // DDR5 sends 16 bits in a row on every wire
export const READ_BYTES = 64;         // the piece a PC reads at a time (one cache line)
export const READS = 8;               // reads that wait in this model
export const RATE = { min: 4800, max: 9200, step: 400, base: 6400 }; // million transfers a second on each wire

// The stick, in millimeters from its lower left corner. Outline: Kingston's drawing with sizes. Parts: measured in the same drawing.
export const STICK = {
  length: 133.35, height: 31.25, notch: 68.1, notchWidth: 1.5, notchTop: 3.85, pins: 288, leftPins: 75, rightPins: 69,
  chipX: [9.55, 20.85, 32.2, 43.5, 89.9, 101.2, 112.5, 123.85], chipY: 10.95, chipW: 10.1, chipH: 11.2,
  clock: [66.05, 10.2, 2.85, 6.3], power: [69.3, 22.6, 3.05, 4], setup: [61.7, 28.4, 3, 2], coils: [[64.3, 24.6], [64.3, 20.6]],
};

const round = (x, places = 2) => Math.round(x * 10 ** places) / 10 ** places;
const pick = (value, low, high, step, base) => { const n = Number(value ?? NaN); return Number.isFinite(n) ? Math.max(low, Math.min(high, low + Math.round((n - low) / step) * step)) : base; };

export function simModel(params = {}, variant = BASE_VARIANT) {
  const mode = Object.hasOwn(VARIANTS, variant) ? variant : BASE_VARIANT, v = VARIANTS[mode];
  const rate = pick(params?.rate, RATE.min, RATE.max, RATE.step, RATE.base), sideA = pick(params?.sideA, 0, READS, 1, 4);
  const chips = v.wiresPerHalf / WIRES_PER_CHIP;                       // chips that answer one read
  const bytesSent = (v.wiresPerHalf * BEATS) / 8, wasted = bytesSent - READ_BYTES;
  const burstNs = (BEATS * 1000) / rate;                               // time for 16 beats
  const queues = v.halves === 2 ? [sideA, READS - sideA] : [READS];    // each half works through its own reads
  const rounds = Math.max(...queues), timeNs = rounds * burstNs;
  const speed = (READS * READ_BYTES) / timeNs;                         // bytes per ns = GB/s, only bytes that were asked for
  const wires = v.halves * v.wiresPerHalf, peak = (wires / 8) * (rate / 1000);
  return {
    mode, rate, sideA, chips, fitted: v.fitted, halves: v.halves, wires, bytesSent, wasted, perChip: bytesSent / chips, beats: BEATS, reads: READS,
    clock: rate / 2, burstNs: round(burstNs, 3), queues, rounds, timeNs: round(timeNs), speed: round(speed, 1), peak: round(peak, 1),
    chipsText: `${chips} of ${v.fitted}`, timeText: `${round(timeNs, 1)} ns`, speedText: `${round(speed, 1)} GB/s`,
  };
}
