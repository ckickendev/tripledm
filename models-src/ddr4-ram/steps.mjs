const ALL = ["pcb", "pins", "spd", "chips", "die", "cell", "board", "struts"];

export const STEPS = [
  {
    tab: "The stick",
    title: "A 3200 stick with a slower clock",
    variant: "ddr4",
    narration:
      "This is a desktop DDR4-3200 RAM stick. It holds 8 black DRAM chips, 288 gold pins and an SPD chip on a 133.35 mm board. It moves 3200 million transfers a second, yet its bus clock ticks at 1600 MHz.",
    focus: null,
    camera: { preset: "hero", zoom: 0.92 },
    sim: { busClock: 1600 },
    callouts: [
      { target: "chips", label: "8 DRAM chips (64-bit bus)", place: "top" },
      { target: "pins", label: "288 gold pins + notch", place: "bottom" },
    ],
  },
  {
    tab: "Pins & SPD",
    title: "288 pins and one off-center notch",
    variant: "ddr4",
    narration:
      "The board is 133.35 mm long and 31.25 mm tall, with 288 gold contact fingers running at 1.2 V. A key notch sits 72.25 mm from the left end so it cannot fit an older slot. The SPD chip stores the stick's 22-cycle latency and setup profile.",
    focus: ["pins", "spd", "pcb"],
    accents: { pins: "gold", spd: "teal", pcb: "cobalt" },
    camera: { preset: "pins", zoom: 1.06 },
    sim: { busClock: 1600 },
    callouts: [
      { target: "pins", label: "Notch at 72.25 mm", place: "bottom" },
      { target: "spd", label: "SPD EEPROM (1.2 V)", place: "top" },
    ],
  },
  {
    tab: "Eight chips",
    title: "One chip gives only 3.2 GB/s",
    variant: "onechip",
    narration:
      "Each black chip has 8 data pins, so one chip alone sends 8 bytes per burst and 3.2 GB/s at 3200 MT/s. All 8 chips in a rank work in lockstep on the real stick. Together they form a 64-bit bus moving 64 bytes per burst and 25.6 GB/s.",
    focus: ["chips", "pins"],
    accents: { chips: "cobalt", pins: "gold" },
    camera: { preset: "chips", zoom: 1.02 },
    sim: { busClock: 1600 },
    callouts: [
      { target: "chips", label: "1 chip = 8 bits wide", place: "top" },
    ],
  },
  {
    tab: "Two edges",
    title: "Why 1600 MHz gives 3200 MT/s",
    variant: "sdr",
    narration:
      "Watch the clock wave on the board. Using only the rising edge gives 1600 MT/s and 12.8 GB/s from a 1600 MHz clock. Real DDR4 transfers on both rising and falling edges, doubling output to 3200 MT/s and 25.6 GB/s.",
    focus: ["board", "pins"],
    accents: { board: "orange", pins: "gold" },
    camera: { preset: "hero", zoom: 0.92 },
    sim: { busClock: 1600 },
    callouts: [
      { target: "board", label: "Rising vs both edges", place: "bottom" },
    ],
  },
  {
    tab: "Inside a chip",
    title: "16 banks and an 8n prefetch",
    variant: "ddr4",
    narration:
      "Inside each chip sit 16 banks in 4 bank groups of 4 banks each. Every bank fetches 64 bits at once and streams 8 bits per half cycle across 4 clock cycles. That 8n prefetch lets the memory core run at 400 MHz while the pins hit 3200 MT/s.",
    focus: ["die", "board"],
    accents: { die: "orange", board: "cobalt" },
    camera: { preset: "die", zoom: 1.12 },
    sim: { busClock: 1600 },
    callouts: [
      { target: "die", label: "4 groups x 4 banks", place: "top" },
    ],
  },
  {
    tab: "Tiny cell",
    title: "One transistor and one capacitor",
    variant: "ddr4",
    narration:
      "Each bit is stored as charge in one tiny capacitor behind an access transistor. Raising the wordline shares that charge onto the bitline, where a sense amplifier detects the bit and restores the capacitor. Bank groups double banks to 16, though access latency rises 11 to 14 percent over DDR3.",
    focus: ["cell", "die"],
    accents: { cell: "cobalt", die: "gold" },
    camera: { preset: "cell", zoom: 1.08 },
    sim: { busClock: 1600 },
    callouts: [
      { target: "cell", label: "Capacitor cell + sense amp", place: "top" },
    ],
  },
  {
    tab: "Try it",
    title: "Reach DDR4-2400 speed",
    variant: "ddr4",
    narration:
      "Set the bus clock for a DDR4-2400 stick. Stay on DDR4 with 2 edges and 8 chips, and move the slider until the stick reaches 2400 MT/s and 19.2 GB/s. Look at the clock and cell core speeds on the board.",
    focus: null,
    camera: { preset: "hero", zoom: 0.92 },
    sim: { busClock: 800 },
    callouts: [],
    tryOut: {
      prompt: "Stay on DDR4 (2 edges, 8 chips). Move the bus clock slider until the stick reaches 2400 MT/s (19.2 GB/s).",
      checkSrc: "(sim) => sim.mode === 'ddr4' && sim.transferRate === 2400 && sim.bandwidthGBs === 19.2",
      successText: "Right. A 1200 MHz clock sends 2400 MT/s and 19.2 GB/s, while the memory core runs at 300 MHz.",
    },
  },
].map((s, step) => ({ step, reveal: ALL, tryOut: null, ...s }));
