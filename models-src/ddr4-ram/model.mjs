// Single source of truth for "ddr4-ram": structure and timing of an 8 GB DDR4-3200 UDIMM.
// Numbers come from Kingston KVR32N22S8/8 (2020), Ghose et al. (2019) and Seshadri & Mutlu (2020).
// Embedded verbatim into the HTML by build.mjs.

export const VARIANTS = {
  ddr4: { label: "DDR4 (2 edges, 8 chips)", mode: "ddr4", edges: 2, chips: 8 },
  sdr: { label: "One clock edge (SDR)", mode: "sdr", edges: 1, chips: 8 },
  onechip: { label: "One chip only (8-bit)", mode: "onechip", edges: 2, chips: 1 },
};
export const BASE_VARIANT = "ddr4";

// Fixed module geometry and architecture (Kingston KVR32N22S8/8 and JEDEC DDR4).
export const STICK = {
  lengthMm: 133.35,
  heightMm: 31.25,
  notchMm: 72.25,
  pins: 288,
  vddVolts: 1.2,
  vppVolts: 2.5,
  bankGroups: 4,
  banksPerGroup: 4,
  banks: 16,
  prefetch: 8,
  bitsPerChip: 8,
  clCycles: 22,
};

const round = (x, places = 2) => {
  const f = 10 ** places;
  return Math.round(x * f) / f;
};

export function simModel(params = {}, variant = BASE_VARIANT) {
  const spec = VARIANTS[variant] || VARIANTS[BASE_VARIANT];
  const raw = Number(params?.busClock ?? NaN);
  const want = Number.isFinite(raw) ? raw : 1600;
  const busClock = Math.max(800, Math.min(1600, Math.round(want / 100) * 100));

  const edges = spec.edges;
  const chips = spec.chips;
  const prefetch = STICK.prefetch;
  const busBits = chips * STICK.bitsPerChip;
  const busBytes = busBits / 8;

  // Transfer rate per pin: each clock cycle sends `edges` beats (2 on DDR rising + falling edges).
  const transferRate = busClock * edges;
  // One 8n-prefetch burst per chip fetches 64 bits (8 bits per pin) and streams them out over prefetch / edges cycles.
  const burstCycles = prefetch / edges;
  const coreClock = round(busClock / burstCycles, 2);
  const clockPeriodNs = round(1000 / busClock, 4);
  const burstNs = round(burstCycles * (1000 / busClock), 3);

  // Peak throughput: transfers per second * bytes per transfer (equivalently burstBytes / burstNs).
  const burstBytes = busBytes * prefetch;
  const bandwidthMBs = transferRate * busBytes;
  const bandwidthGBs = round(bandwidthMBs / 1000, 2);
  const clNs = round(STICK.clCycles * (1000 / busClock), 2);

  return {
    mode: spec.mode,
    busClock,
    edges,
    chips,
    prefetch,
    busBits,
    busBytes,
    transferRate,
    burstCycles,
    coreClock,
    clockPeriodNs,
    burstNs,
    burstBytes,
    bandwidthMBs,
    bandwidthGBs,
    clNs,
    banks: STICK.banks,
    bankGroups: STICK.bankGroups,
    pins: STICK.pins,
    vddVolts: STICK.vddVolts,
  };
}
