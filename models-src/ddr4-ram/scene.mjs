import * as THREE from "three";
import {
  addArchitecturalEdges,
  boxPlate,
  createStudioStage,
  createSurfaceMaterial,
  glassVessel,
  liquidVolume,
  strut,
  strutBatch,
} from "visualize-engine";

/**
 * Physical 3D cutaway of an 8 GB DDR4-3200 UDIMM stick (Kingston KVR32N22S8/8 contour,
 * 133.35 mm x 31.25 mm, 288 gold pins, off-center notch at 72.25 mm, 8 x8 FBGA chips, SPD chip),
 * connected upward to an exploded silicon die (4 bank groups x 4 banks = 16 banks + 8n prefetch)
 * and a zoomed 1T1C capacitor cell with sense amplifier.
 * All rates, bus widths and clock numbers come from model.mjs.
 */
const MM = 0.036;
const L = 133.35 * MM; // 4.8006
const H = 31.25 * MM;  // 1.125
const PCB_D = 0.075;
const NOTCH_X = -L / 2 + 72.25 * MM; // +0.2007 (off-center right)

const CAMERA_PRESETS = {
  hero: { position: [0.55, 1.25, 10.6], target: [0.05, -0.06, 0], zoom: 0.92 },
  pins: { position: [1.15, 0.35, 9.8], target: [0.1, -0.35, 0], zoom: 1.06 },
  chips: { position: [-0.45, 0.85, 10.2], target: [0.05, -0.22, 0], zoom: 1.02 },
  die: { position: [0.45, 1.22, 9.8], target: [0.55, 0.35, 0], zoom: 1.12 },
  cell: { position: [-0.85, 1.15, 9.8], target: [-0.45, 0.42, 0], zoom: 1.08 },
};

const tint = (hex, more = {}) =>
  createSurfaceMaterial("clayMid", { tintHex: hex, darkTintHex: hex, lockColor: true, roughness: 0.55, ...more });

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Exact Kingston KVR32N22S8/8 PCB contour with side retention notches, stepped bottom edge and off-center key notch. */
function makePcbShape() {
  const x = (mm) => -L / 2 + mm * MM;
  const y = (mm) => -H / 2 + mm * MM;
  const s = new THREE.Shape();
  const nL = 71.15, nR = 73.35, nTop = 4.2; // slightly widened notch for crisp legibility at card size

  s.moveTo(x(0.5), y(0.5));
  s.lineTo(x(32.68), y(0.5));
  s.lineTo(x(42.03), y(0));
  s.lineTo(x(nL), y(0));
  s.lineTo(x(nL), y(nTop));
  s.absarc(x(72.25), y(nTop), (nR - nL) * 0.5 * MM, Math.PI, 0, true);
  s.lineTo(x(nR), y(0));
  s.lineTo(x(97.28), y(0));
  s.lineTo(x(106.63), y(0.5));
  s.lineTo(x(132.85), y(0.5));
  s.lineTo(x(133.35), y(1.0));
  // Right edge with two retention notches (8-11 mm, 14.6-17.6 mm)
  s.lineTo(x(133.35), y(8.0));
  s.lineTo(x(131.25), y(8.0));
  s.lineTo(x(131.25), y(11.0));
  s.lineTo(x(133.35), y(11.0));
  s.lineTo(x(133.35), y(14.6));
  s.lineTo(x(131.25), y(14.6));
  s.lineTo(x(131.25), y(17.6));
  s.lineTo(x(133.35), y(17.6));
  s.lineTo(x(133.35), y(31.25));
  // Top edge
  s.lineTo(x(0), y(31.25));
  // Left edge with matching retention notches
  s.lineTo(x(0), y(17.6));
  s.lineTo(x(2.1), y(17.6));
  s.lineTo(x(2.1), y(14.6));
  s.lineTo(x(0), y(14.6));
  s.lineTo(x(0), y(11.0));
  s.lineTo(x(2.1), y(11.0));
  s.lineTo(x(2.1), y(8.0));
  s.lineTo(x(0), y(8.0));
  s.lineTo(x(0), y(1.0));
  s.closePath();

  // Left and right alignment mounting holes near bottom corners
  for (const hx of [1.75, 131.6]) {
    const hole = new THREE.Path();
    hole.absarc(x(hx), y(2.25), 0.7 * MM, 0, Math.PI * 2, false);
    s.holes.push(hole);
  }
  return s;
}

/** Bottom-edge y offset (in scene units) at a given mm coordinate from the left edge. */
function bottomYAtMm(mm) {
  if (mm <= 32.68 || mm >= 106.63) return -H / 2 + 0.5 * MM;
  if (mm >= 42.03 && mm <= 97.28) return -H / 2;
  if (mm < 42.03) return -H / 2 + 0.5 * MM * (1 - (mm - 32.68) / (42.03 - 32.68));
  return -H / 2 + 0.5 * MM * ((mm - 97.28) / (106.63 - 97.28));
}

/** Shared canvas texture for black FBGA DRAM chip markings. */
function makeChipTexture(index) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 320;
  const k = c.getContext("2d");
  k.fillStyle = "#1b1d22";
  k.fillRect(0, 0, 256, 320);
  k.strokeStyle = "#323640";
  k.lineWidth = 6;
  k.strokeRect(10, 10, 236, 300);
  // Pin-1 circle
  k.fillStyle = "#8a909e";
  k.beginPath(); k.arc(38, 282, 10, 0, Math.PI * 2); k.fill();
  k.fillStyle = "#cfd5e2";
  k.font = "700 44px sans-serif";
  k.textAlign = "center";
  k.fillText("DDR4", 128, 104);
  k.fillStyle = "#9aa2b2";
  k.font = "600 30px sans-serif";
  k.fillText("1G x 8", 128, 158);
  k.fillStyle = "#768092";
  k.font = "600 28px monospace";
  k.fillText(`IC ${index + 1}`, 128, 212);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Crisp label strip texture for hardware sub-modules (BG0..BG3, 1T1C cell, SPD). */
function makeLabelPlate(text, w, h, bg = "#1c222d", fg = "#f4f2ea", fontSize = 58, cw = 512) {
  const c = document.createElement("canvas");
  c.width = cw; c.height = Math.max(64, Math.round((cw * h) / w));
  const k = c.getContext("2d");
  k.fillStyle = bg;
  k.fillRect(0, 0, c.width, c.height);
  k.fillStyle = fg;
  k.font = `700 ${fontSize}px sans-serif`;
  k.textAlign = "center";
  k.textBaseline = "middle";
  k.fillText(text, c.width / 2, c.height / 2 + 2);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map, toneMapped: false }),
  );
}

/** High-contrast 1200 px wide telemetry and clock-edge sign readable on phones. */
function makeBoard(w = 2.46, high = 1040) {
  const c = document.createElement("canvas");
  c.width = 1200; c.height = high;
  const k = c.getContext("2d");
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const h = (w * high) / 1200;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.z = 0.046;
  const group = new THREE.Group();
  group.add(boxPlate({ w: w + 0.12, h: h + 0.12, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel);

  const txt = (s, x, y, size = 72, color = "#23262c", align = "left", weight = 700) => {
    k.font = `${weight} ${size}px sans-serif`;
    k.fillStyle = color;
    k.textAlign = align;
    k.textBaseline = "middle";
    k.fillText(s, x, y);
  };

  function draw(sim, phase, dark) {
    const bg = dark ? "#181c24" : "#fbfaf6";
    const ink = dark ? "#f2f1ec" : "#22252b";
    const muted = dark ? "#9ca3b0" : "#5a5f69";
    const rule = dark ? "#2e3545" : "#dedbd0";
    const cobalt = dark ? "#60a5fa" : "#2563eb";
    const orange = dark ? "#fb923c" : "#d95b16";
    const teal = dark ? "#2dd4bf" : "#0d9488";

    k.setTransform(1, 0, 0, 1, 0, 0);
    k.fillStyle = bg;
    k.fillRect(0, 0, 1200, high);
    k.lineJoin = k.lineCap = "round";

    // Header + hero transfer rate
    txt("Peak stick speed", 64, 72, 60, muted, "left", 600);
    txt(`${sim.bandwidthGBs.toFixed(1)}`, 64, 195, 168, orange, "left", 800);
    txt("GB/s", 510, 224, 76, muted, "left", 700);
    txt(`${sim.transferRate} MT/s`, 1136, 178, 76, cobalt, "right", 800);
    txt(`${sim.chips} chip${sim.chips === 1 ? "" : "s"} · ${sim.busBits}-bit`, 1136, 250, 52, muted, "right", 600);

    // Divider
    k.strokeStyle = rule; k.lineWidth = 4;
    k.beginPath(); k.moveTo(64, 305); k.lineTo(1136, 305); k.stroke();

    // Animated clock waveform showing 2 edges (DDR) vs 1 edge (SDR)
    txt(sim.edges === 2 ? "Clock: 2 transfers per tick" : "Clock: 1 transfer per tick", 64, 362, 56, ink, "left", 700);
    const wx0 = 64, wx1 = 1136, wyTop = 428, wyBot = 568, cycles = 4, cw = (wx1 - wx0) / cycles;
    k.strokeStyle = cobalt; k.lineWidth = 10;
    k.beginPath();
    for (let i = 0; i < cycles; i++) {
      const x0 = wx0 + i * cw, xm = x0 + cw * 0.5, x1 = x0 + cw;
      if (i === 0) k.moveTo(x0, wyBot);
      k.lineTo(x0, wyTop);
      k.lineTo(xm, wyTop);
      k.lineTo(xm, wyBot);
      k.lineTo(x1, wyBot);
    }
    k.stroke();

    // Sweep marker + glowing dots on active clock edges (rising = every cycle, falling = DDR only)
    const activeBeat = Math.floor(phase * cycles * sim.edges) % (cycles * sim.edges);
    for (let i = 0; i < cycles; i++) {
      const rx = wx0 + i * cw, fx = rx + cw * 0.5;
      const rIdx = i * sim.edges;
      const drawDot = (dx, dy, hot) => {
        k.fillStyle = hot ? orange : (dark ? "#475569" : "#c5bfb0");
        k.beginPath(); k.arc(dx, dy, hot ? 24 : 16, 0, Math.PI * 2); k.fill();
        if (hot) {
          k.strokeStyle = bg; k.lineWidth = 5; k.stroke();
        }
      };
      drawDot(rx, (wyTop + wyBot) * 0.5, rIdx === activeBeat);
      if (sim.edges === 2) {
        drawDot(fx, (wyTop + wyBot) * 0.5, rIdx + 1 === activeBeat);
      }
    }
    txt(`${sim.burstCycles} clock ticks = ${sim.burstBytes} B burst`, 64, 622, 50, muted, "left", 600);

    // Divider
    k.strokeStyle = rule; k.lineWidth = 4;
    k.beginPath(); k.moveTo(64, 672); k.lineTo(1136, 672); k.stroke();

    // 3-tier speed ladder: Core array -> Bus clock -> Pin data rate
    const rows = [
      { label: "Cell core", val: `${sim.coreClock} MHz`, frac: sim.coreClock / 3200, col: teal },
      { label: "Bus clock", val: `${sim.busClock} MHz`, frac: sim.busClock / 3200, col: cobalt },
      { label: "Pin rate", val: `${sim.transferRate} MT/s`, frac: sim.transferRate / 3200, col: orange },
    ];
    rows.forEach((r, idx) => {
      const y = 742 + idx * 108;
      txt(r.label, 64, y, 56, ink, "left", 700);
      // Bar track
      const bx = 370, bw = 420;
      k.fillStyle = dark ? "#242b38" : "#ebe8df";
      k.fillRect(bx, y - 22, bw, 44);
      k.fillStyle = r.col;
      k.fillRect(bx, y - 22, Math.max(24, bw * Math.min(1, r.frac)), 44);
      txt(r.val, 1136, y, 58, r.col, "right", 800);
    });

    map.needsUpdate = true;
  }

  return { group, draw, h };
}

function build(stage) {
  const greenPcb = tint(0x165a3a, { roughness: 0.58, metalness: 0.08 });
  const darkPcb = tint(0x11452d, { roughness: 0.65, metalness: 0.05 });
  const goldMat = tint(0xe2b33d, { roughness: 0.26, metalness: 0.72 });
  const copperMat = tint(0xc98842, { roughness: 0.35, metalness: 0.62 });
  const chipDark = tint(0x21242b, { roughness: 0.48, metalness: 0.14 });
  const chipIdle = tint(0x5d626d, { roughness: 0.72, metalness: 0.05 });
  const silverMat = tint(0xb8bec9, { roughness: 0.3, metalness: 0.72 });
  const smdTan = tint(0xc9a36a, { roughness: 0.5 });
  const dieSub = tint(0x1c2333, { roughness: 0.35, metalness: 0.38 });
  const cobaltMat = tint(0x2563eb, { roughness: 0.38, metalness: 0.2 });
  const orangeMat = tint(0xe05a1e, { roughness: 0.38, metalness: 0.2 });
  const tealMat = tint(0x0d9488, { roughness: 0.38, metalness: 0.2 });
  const goldAccent = tint(0xd69624, { roughness: 0.38, metalness: 0.25 });

  // Root layout groups so desktop & phone can reposition cleanly without changing geometry
  const stickRoot = new THREE.Group();
  const dieRoot = new THREE.Group();
  const cellRoot = new THREE.Group();
  const strutsGroup = new THREE.Group();

  // 1. PCB
  const pcbGroup = new THREE.Group();
  const pcbGeo = new THREE.ExtrudeGeometry(makePcbShape(), {
    depth: PCB_D, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2,
  });
  pcbGeo.translate(0, 0, -PCB_D / 2);
  const pcbBody = mesh(pcbGeo, greenPcb);
  addArchitecturalEdges(pcbBody, 35);
  pcbGroup.add(pcbBody);

  // Subtle horizontal power/ground copper rail + white silkscreen frame on front face
  const railBar = mesh(new THREE.BoxGeometry(L * 0.92, 0.032, 0.008), copperMat, 0, H * 0.42, PCB_D / 2 + 0.005);
  pcbGroup.add(railBar);

  // Instanced SMD decoupling capacitors along upper & lower rails (1 draw call)
  const smdCount = 24;
  const smdBody = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.028, 0.024), smdTan, smdCount);
  const smdCap = new THREE.InstancedMesh(new THREE.BoxGeometry(0.072, 0.024, 0.02), silverMat, smdCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < smdCount; i++) {
    const side = i < 12 ? 1 : -1;
    const col = i % 12;
    const xPos = -L * 0.43 + (col / 11) * L * 0.86;
    const yPos = side > 0 ? H * 0.35 : -H * 0.23;
    dummy.position.set(xPos, yPos, PCB_D / 2 + 0.015);
    dummy.updateMatrix();
    smdBody.setMatrixAt(i, dummy.matrix);
    smdCap.setMatrixAt(i, dummy.matrix);
  }
  pcbGroup.add(smdBody, smdCap);
  stickRoot.add(pcbGroup);

  // 2. 288 Gold Pins (144 per side) + Off-center Key Notch + Animated Data Pulses
  const pinsGroup = new THREE.Group();
  const pinCountSide = 144;
  const pinInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.018, 0.145, 0.01), goldMat, pinCountSide * 2);
  let pIdx = 0;
  // 77 pins on the left of the notch (3.2 mm to 70.4 mm), 67 pins on the right (74.1 mm to 130.1 mm)
  const pinMm = [];
  for (let i = 0; i < 77; i++) pinMm.push(3.2 + (i / 76) * (70.4 - 3.2));
  for (let i = 0; i < 67; i++) pinMm.push(74.1 + (i / 66) * (130.1 - 74.1));
  for (const mm of pinMm) {
    const px = -L / 2 + mm * MM;
    const py = bottomYAtMm(mm) + 0.076;
    for (const zSign of [1, -1]) {
      dummy.position.set(px, py, zSign * (PCB_D / 2 + 0.008));
      dummy.updateMatrix();
      pinInst.setMatrixAt(pIdx++, dummy.matrix);
    }
  }
  pinsGroup.add(pinInst);

  // Key notch accent ring so the off-center notch pops visually
  const notchTrim = mesh(new THREE.BoxGeometry(0.11, 0.025, PCB_D + 0.022), goldMat, NOTCH_X, -H / 2 + 4.35 * MM, 0);
  pinsGroup.add(notchTrim);

  // 8 chip x positions matching Kingston's 4-left + 4-right layout
  const chipXs = [-1.96, -1.46, -0.96, -0.46, 0.46, 0.96, 1.46, 1.96];

  // Copper trace lanes + animated data pulses (8 chips * 4 visible lanes = 32 animated pulse beads representing 64 bits)
  const pulseGeo = new THREE.BoxGeometry(0.032, 0.052, 0.02);
  const pulseMatActive = new THREE.MeshBasicMaterial({ color: 0xf97316, toneMapped: false });
  const pulseMatHot = new THREE.MeshBasicMaterial({ color: 0x3b82f6, toneMapped: false });
  const pinPulses = [];
  const traceMeshes = [];
  chipXs.forEach((cx, ci) => {
    for (let lane = 0; lane < 4; lane++) {
      const lx = cx + (lane - 1.5) * 0.088;
      const topY = -0.18, botY = -H / 2 + 0.09;
      const trace = mesh(new THREE.BoxGeometry(0.015, topY - botY, 0.007), copperMat, lx, (topY + botY) / 2, PCB_D / 2 + 0.006);
      pinsGroup.add(trace);
      traceMeshes.push({ mesh: trace, chip: ci });

      const bead = new THREE.Mesh(pulseGeo, lane % 2 ? pulseMatHot : pulseMatActive);
      bead.position.set(lx, topY, PCB_D / 2 + 0.02);
      pinsGroup.add(bead);
      pinPulses.push({ mesh: bead, chip: ci, lane, topY, botY });
    }
  });
  stickRoot.add(pinsGroup);

  // 3. SPD EEPROM Chip (mounted in open center gap above key notch for visibility)
  const spdGroup = new THREE.Group();
  const spdX = -0.02, spdY = -0.11;
  const spdBody = boxPlate({ w: 0.24, h: 0.21, d: 0.045, tone: "graphite", bevel: 0.008 });
  spdBody.position.set(spdX, spdY, PCB_D / 2 + 0.026);
  const spdLabel = makeLabelPlate("SPD", 0.2, 0.14, "#1b2029", "#e8edf5", 130);
  spdLabel.position.set(spdX, spdY, PCB_D / 2 + 0.05);
  spdGroup.add(spdBody, spdLabel);
  // 8 tiny silver gull-wing leads (4 left, 4 right)
  for (let side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const ly = spdY + (k - 1.5) * 0.045;
      spdGroup.add(mesh(new THREE.BoxGeometry(0.048, 0.018, 0.016), silverMat, spdX + side * 0.14, ly, PCB_D / 2 + 0.014));
    }
  }
  // Gold I2C trace from SPD down to pins
  spdGroup.add(mesh(new THREE.BoxGeometry(0.02, 0.28, 0.008), goldMat, spdX, spdY - 0.24, PCB_D / 2 + 0.007));
  stickRoot.add(spdGroup);

  // 4. Eight Black FBGA DRAM Chips (1G x 8 each = 64-bit bus)
  const chipsGroup = new THREE.Group();
  const chipRecords = [];
  chipXs.forEach((cx, i) => {
    const g = new THREE.Group();
    g.position.set(cx, 0.06, PCB_D / 2 + 0.036);
    const body = mesh(new THREE.BoxGeometry(0.41, 0.56, 0.064), chipDark.clone());
    addArchitecturalEdges(body, 35);
    const faceMat = new THREE.MeshBasicMaterial({ map: makeChipTexture(i), toneMapped: false });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.39, 0.54), faceMat);
    face.position.z = 0.033;
    // Translucent idle veil shown on Chips 2..8 when in one-chip mode (MeshBasicMaterial is untouched by stage dim)
    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(0.405, 0.555),
      new THREE.MeshBasicMaterial({ color: 0x9aa0aa, transparent: true, opacity: 0.72, toneMapped: false }),
    );
    veil.position.z = 0.036;
    veil.visible = false;
    veil.userData.hiddenBySim = true;
    // Solder-ball dark skirt seating chip solidly onto PCB
    const skirt = mesh(new THREE.BoxGeometry(0.39, 0.54, 0.018), darkPcb, 0, 0, -0.034);
    // Active status strip along lower edge of chip
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, toneMapped: false });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.032, 0.012), ledMat);
    led.position.set(0, -0.245, 0.037);
    g.add(body, face, veil, skirt, led);

    // On IC 5 (index 4), add a hollow 4-bar gold cutaway frame so "DDR4 / 1G x 8 / IC 5" stays fully readable
    if (i === 4) {
      const t = 0.028, zf = 0.036;
      g.add(
        mesh(new THREE.BoxGeometry(0.45, t, 0.022), goldMat, 0, 0.295, zf),
        mesh(new THREE.BoxGeometry(0.45, t, 0.022), goldMat, 0, -0.295, zf),
        mesh(new THREE.BoxGeometry(t, 0.618, 0.022), goldMat, -0.215, 0, zf),
        mesh(new THREE.BoxGeometry(t, 0.618, 0.022), goldMat, 0.215, 0, zf),
      );
    }
    chipsGroup.add(g);
    chipRecords.push({ group: g, veil, led, idx: i });
  });
  stickRoot.add(chipsGroup);

  // 5. Exploded Silicon Die (4 Bank Groups x 4 Banks = 16 Banks + 8n Prefetch + DDR I/O)
  const dieGroup = new THREE.Group();
  const dieW = 2.24, dieH = 1.18;
  const dieFrame = boxPlate({ w: dieW + 0.1, h: dieH + 0.1, d: 0.08, tone: "clayDark", bevel: 0.02 });
  const diePlate = mesh(new THREE.BoxGeometry(dieW, dieH, 0.045), dieSub, 0, 0, 0.032);
  addArchitecturalEdges(diePlate, 35);
  dieGroup.add(dieFrame, diePlate);

  // Header label on die (wide 1024 px canvas so text never clips at margins)
  const dieTitle = makeLabelPlate("SILICON DIE · 16 BANKS (4 GROUPS)", dieW - 0.08, 0.13, "#141924", "#e7ecf5", 42, 1024);
  dieTitle.position.set(0, dieH / 2 - 0.08, 0.058);
  dieGroup.add(dieTitle);

  const bgColors = [cobaltMat, tealMat, goldAccent, orangeMat];
  const bgActiveHex = [0x3b82f6, 0x14b8a6, 0xeab308, 0xf97316];
  const bankMeshes = [];
  for (let bg = 0; bg < 4; bg++) {
    const gx = -0.81 + bg * 0.54;
    const gy = 0.18;
    // Plinth per bank group
    const plinth = mesh(new THREE.BoxGeometry(0.48, 0.58, 0.028), tint(0x273042, { roughness: 0.45 }), gx, gy, 0.064);
    dieGroup.add(plinth);
    const bgTag = makeLabelPlate(`BG${bg}`, 0.36, 0.095, "#1f2636", "#d7dfee", 64);
    bgTag.position.set(gx, gy + 0.24, 0.082);
    dieGroup.add(bgTag);

    // 4 banks per bank group (2 x 2)
    for (let b = 0; b < 4; b++) {
      const bx = gx + (b % 2 === 0 ? -0.11 : 0.11);
      const by = gy + (b < 2 ? 0.07 : -0.14);
      const mat = bgColors[bg].clone();
      const bank = mesh(new THREE.BoxGeometry(0.18, 0.16, 0.042), mat, bx, by, 0.088);
      addArchitecturalEdges(bank, 35);
      // Glowing active-bank highlight cap (MeshBasicMaterial stays bright regardless of stage focus state)
      const cap = new THREE.Mesh(
        new THREE.PlaneGeometry(0.15, 0.13),
        new THREE.MeshBasicMaterial({ color: bgActiveHex[bg], toneMapped: false }),
      );
      cap.position.set(bx, by, 0.112);
      cap.visible = false;
      cap.userData.hiddenBySim = true;
      dieGroup.add(bank, cap);
      bankMeshes.push({ cap, bg, b });
    }
  }

  // 8n Prefetch Buffer (8 parallel lanes from bank groups into serializer -> DDR I/O bar)
  const prefY = -0.26;
  const prefBar = mesh(new THREE.BoxGeometry(1.94, 0.13, 0.042), tint(0x2a3345), 0, prefY, 0.072);
  const prefTag = makeLabelPlate("8n PREFETCH (64 BITS / CORE TICK)", 1.48, 0.095, "#232b3b", "#f6d79c", 26);
  prefTag.position.set(0, prefY, 0.096);
  dieGroup.add(prefBar, prefTag);

  // 8 parallel internal prefetch beads pulsing together once per core cycle
  const prefetchBeads = [];
  for (let lane = 0; lane < 8; lane++) {
    const lx = -0.77 + lane * 0.22;
    dieGroup.add(mesh(new THREE.BoxGeometry(0.018, 0.14, 0.012), copperMat, lx, -0.14, 0.068));
    const bMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf, toneMapped: false });
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.048, 0.025), bMat);
    b.position.set(lx, -0.14, 0.088);
    dieGroup.add(b);
    prefetchBeads.push({ mesh: b, mat: bMat, lx });
  }

  // Bottom DDR I/O Serializer Bar + 8-bit pin driver dots
  const ioY = -0.46;
  const ioBar = mesh(new THREE.BoxGeometry(1.94, 0.12, 0.046), tint(0x232b38), 0, ioY, 0.074);
  const ioTag = makeLabelPlate("DDR I/O (8 BITS / HALF CYCLE)", 1.38, 0.09, "#1c2330", "#fb923c", 28);
  ioTag.position.set(0, ioY, 0.1);
  dieGroup.add(ioBar, ioTag);
  const ioPulseMat = new THREE.MeshBasicMaterial({ color: 0xf97316, toneMapped: false });
  const ioPulse = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.042, 0.022), ioPulseMat);
  ioPulse.position.set(-0.78, ioY - 0.07, 0.095);
  dieGroup.add(ioPulse);

  dieRoot.add(dieGroup);

  // 6. Zoomed 1T1C Memory Cell & Sense Amplifier
  const cellGroup = new THREE.Group();
  const cellW = 1.48, cellH = 1.18;
  const cellFrame = boxPlate({ w: cellW + 0.1, h: cellH + 0.1, d: 0.08, tone: "clayLight", bevel: 0.02 });
  const cellBack = mesh(new THREE.BoxGeometry(cellW, cellH, 0.036), tint(0x222836, { roughness: 0.5 }), 0, 0, 0.03);
  cellGroup.add(cellFrame, cellBack);

  const cellTitle = makeLabelPlate("1T1C CELL + SENSE AMP", cellW - 0.08, 0.13, "#151a25", "#e8eef7", 36);
  cellTitle.position.set(0, cellH / 2 - 0.08, 0.056);
  cellGroup.add(cellTitle);

  // Wordline (horizontal gold gate rail)
  const wordline = strut({ from: [-0.62, 0.32, 0.12], to: [0.62, 0.32, 0.12], r: 0.028, tone: "graphite" });
  const wordGlowMat = new THREE.MeshBasicMaterial({ color: 0xeab308, toneMapped: false });
  const wordGlow = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.022, 0.022), wordGlowMat);
  wordGlow.position.set(0, 0.32, 0.145);
  cellGroup.add(wordline, wordGlow);

  // Access Transistor (gate switch bridging capacitor to bitline)
  const transBody = boxPlate({ w: 0.24, h: 0.16, d: 0.11, tone: "clayMid", bevel: 0.02 });
  transBody.position.set(-0.1, 0.14, 0.12);
  const gateBar = mesh(new THREE.BoxGeometry(0.16, 0.05, 0.13), goldMat, -0.1, 0.25, 0.12);
  cellGroup.add(transBody, gateBar);

  // Storage Capacitor (frosted glass trench vessel + animated cobalt charge column!)
  const capGroup = new THREE.Group();
  capGroup.position.set(-0.46, -0.28, 0.13);
  const capGlass = glassVessel({ height: 0.48, rOuter: 0.145, rInner: 0.12, y0: 0, openDeg: 130, startDeg: -65, opacity: 0.38, color: 0x9ec5ff });
  const capCharge = liquidVolume({ height: 0.42, radius: 0.112, y0: 0.02, openDeg: 130, startDeg: -65, color: 0x3b82f6, opacity: 0.88 });
  const capCollar = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.045, 32), silverMat, 0, 0.48, 0);
  const capLead = strut({ from: [0, 0.48, 0], to: [0.36, 0.42, -0.01], r: 0.022, tone: "graphite" });
  capGroup.add(capGlass, capCharge, capCollar, capLead);
  cellGroup.add(capGroup);

  // Bitline (vertical conduit from transistor down to Sense Amplifier)
  const bitline = strut({ from: [0.02, 0.14, 0.12], to: [0.38, 0.14, 0.12], r: 0.022, tone: "graphite" });
  const bitDown = strut({ from: [0.38, 0.14, 0.12], to: [0.38, -0.22, 0.12], r: 0.026, tone: "graphite" });
  const bitGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
  const bitGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 16), bitGlowMat);
  bitGlow.position.set(0.38, -0.04, 0.14);
  cellGroup.add(bitline, bitDown, bitGlow);

  // Sense Amplifier (Row Buffer) block at bottom right of cell bracket
  const saBox = boxPlate({ w: 0.62, h: 0.28, d: 0.11, tone: "clayDark", bevel: 0.02 });
  saBox.position.set(0.32, -0.34, 0.12);
  const saTag = makeLabelPlate("SENSE AMP", 0.52, 0.14, "#1e2636", "#60a5fa", 76);
  saTag.position.set(0.32, -0.34, 0.18);
  const saLedMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf, toneMapped: false });
  const saLed = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.032, 0.018), saLedMat);
  saLed.position.set(0.32, -0.22, 0.178);
  cellGroup.add(saBox, saTag, saLed);

  const capTag = makeLabelPlate("CAPACITOR", 0.56, 0.11, "#181e2a", "#93c5fd", 62);
  capTag.position.set(-0.42, -0.44, 0.056);
  cellGroup.add(capTag);

  cellRoot.add(cellGroup);

  // 7. Live Telemetry Board
  const board = makeBoard(2.46, 1040);

  // Attach layout roots to stage root first, apply default layout, then register all parts cleanly
  stage.root.add(stickRoot, dieRoot, cellRoot, strutsGroup);

  let isTall = false, currentTheme = "light", clock = 0, drawnKey = "", lastMode = "";

  function rebuildStruts() {
    while (strutsGroup.children.length) strutsGroup.remove(strutsGroup.children[0]);
    stickRoot.updateMatrixWorld(true);
    dieRoot.updateMatrixWorld(true);
    cellRoot.updateMatrixWorld(true);

    const toW = (grp, x, y, z) => {
      const v = new THREE.Vector3(x, y, z).applyMatrix4(grp.matrixWorld);
      return [v.x, v.y, v.z];
    };

    const ic5x = chipXs[4];
    const segs = [
      // 2 clean cutaway V-projection struts from the top edge of IC 5's gold frame to the bottom of the silicon die
      { from: toW(stickRoot, ic5x - 0.21, 0.36, PCB_D / 2 + 0.06), to: toW(dieRoot, -1.04, -dieH / 2 - 0.02, 0) },
      { from: toW(stickRoot, ic5x + 0.21, 0.36, PCB_D / 2 + 0.06), to: toW(dieRoot, 1.04, -dieH / 2 - 0.02, 0) },
      // 2 horizontal cutaway struts from BG0 on die to zoomed 1T1C cell bracket
      { from: toW(dieRoot, -dieW / 2 - 0.02, 0.32, 0.02), to: toW(cellRoot, cellW / 2 + 0.02, 0.32, 0.02) },
      { from: toW(dieRoot, -dieW / 2 - 0.02, -0.12, 0.02), to: toW(cellRoot, cellW / 2 + 0.02, -0.12, 0.02) },
    ];
    strutsGroup.add(strutBatch({ segments: segs, r: 0.014, tone: "clayDark" }));
  }

  function applyLayout(tall) {
    isTall = tall;
    if (tall) {
      // Tall phone portrait: vertical stack with generous channel between gold pins and board for bottom pin callouts
      stickRoot.position.set(0, 0.78, 0);
      stickRoot.scale.setScalar(0.84);
      stickRoot.rotation.set(-0.07, 0.03, 0);

      dieRoot.position.set(0.72, 2.38, 0.05);
      dieRoot.scale.setScalar(0.84);
      dieRoot.rotation.set(0.06, -0.03, 0);

      cellRoot.position.set(-1.14, 2.38, 0.05);
      cellRoot.scale.setScalar(0.84);
      cellRoot.rotation.set(0.06, 0.03, 0);

      board.group.position.set(0, -2.18, -0.05);
      board.group.scale.setScalar(1.36);
      board.group.rotation.set(0, 0, 0);
    } else {
      // Desktop landscape: Stick bottom-left, Cell + Exploded Die above it, Live Board right column
      stickRoot.position.set(-1.26, -0.92, 0);
      stickRoot.scale.setScalar(1);
      stickRoot.rotation.set(-0.1, 0.06, 0);

      dieRoot.position.set(-0.46, 0.96, 0.06);
      dieRoot.scale.setScalar(1);
      dieRoot.rotation.set(0.08, -0.04, 0);

      cellRoot.position.set(-2.74, 0.96, 0.06);
      cellRoot.scale.setScalar(1);
      cellRoot.rotation.set(0.08, 0.05, 0);

      board.group.position.set(2.62, 0.04, -0.04);
      board.group.scale.setScalar(1);
      board.group.rotation.set(0, -0.08, 0);
    }
    rebuildStruts();
    drawnKey = "";
  }

  applyLayout(false);

  // Register every structural part with local anchors for Dim & Illuminate and callouts
  stage.registerPart("pcb", pcbGroup, { anchor: [0, 0.42, 0.08], accent: "cobalt" });
  stage.registerPart("pins", pinsGroup, { anchor: [NOTCH_X, -H / 2 + 0.04, 0.1], accent: "gold" });
  stage.registerPart("spd", spdGroup, { anchor: [spdX, spdY + 0.08, 0.12], accent: "teal" });
  stage.registerPart("chips", chipsGroup, { anchor: [-1.2, 0.22, 0.14], accent: "cobalt" });
  stage.registerPart("die", dieGroup, { anchor: [0, 0.42, 0.14], accent: "orange" });
  stage.registerPart("cell", cellGroup, { anchor: [-0.08, 0.36, 0.18], accent: "cobalt" });
  stage.registerPart("board", board.group, { anchor: [0, -0.82, 0.1], accent: "orange" });
  stage.registerPart("struts", strutsGroup, { anchor: [0, 0, 0], accent: "gold" });

  return {
    layout: applyLayout,
    setTheme(t) {
      currentTheme = t;
      drawnKey = "";
    },
    update(dt, sim, stepObj) {
      if (!sim || !sim.busClock) return;
      const stepIdx = stepObj?.step ?? 0;
      // Scale animation tempo visibly with bus clock (800..1600 MHz -> 0.55..1.10 Hz visual rhythm)
      const visualHz = 0.55 * (sim.busClock / 800);
      clock = (clock + dt * visualHz) % 1000;

      // Update active vs dimmed chips when switching between 8-chip rank and 1-chip mode
      const modeKey = `${sim.mode}:${sim.chips}`;
      if (modeKey !== lastMode) {
        lastMode = modeKey;
        chipRecords.forEach((c) => {
          const on = c.idx < sim.chips;
          c.veil.visible = !on;
          c.veil.userData.hiddenBySim = on;
          c.led.visible = on;
          c.led.userData.hiddenBySim = !on;
        });
        traceMeshes.forEach((tr) => {
          const on = tr.chip < sim.chips;
          tr.mesh.visible = on;
          tr.mesh.userData.hiddenBySim = !on;
        });
      }

      // Animate 64-bit (or 8-bit) pin pulses streaming out of active DRAM chips
      const beatRate = sim.edges; // 2x pulse cadence on DDR vs SDR
      pinPulses.forEach((p) => {
        const on = p.chip < sim.chips;
        p.mesh.visible = on;
        p.mesh.userData.hiddenBySim = !on;
        if (!on) return;
        const t = (clock * beatRate + p.lane * 0.25 + p.chip * 0.08) % 1;
        p.mesh.position.y = p.topY + (p.botY - p.topY) * t;
      });

      // Interleave highlight across the 4 bank groups on the silicon die
      const activeBg = Math.floor(clock * 1.0) % 4;
      const activeBank = Math.floor(clock * 0.25) % 4;
      bankMeshes.forEach((bm) => {
        const hot = bm.bg === activeBg && bm.b === activeBank;
        bm.cap.visible = hot;
        bm.cap.userData.hiddenBySim = !hot;
      });

      // 8n prefetch beads pulse together once every core cycle (slow: clock / burstCycles)
      const corePhase = (clock / (sim.burstCycles * 0.25)) % 1;
      prefetchBeads.forEach((pb) => {
        pb.mesh.position.y = -0.07 - 0.14 * corePhase;
        const glow = corePhase < 0.35 ? 1 : 0.35;
        pb.mat.color.setRGB(0.18 * glow, 0.83 * glow, 0.75 * glow);
      });

      // DDR I/O serializer sweep across the 8 beats in a burst
      const ioPhase = (clock * beatRate * 0.5) % 1;
      ioPulse.position.x = -0.78 + ioPhase * 1.56;

      // 1T1C cell ACTIVATE -> CHARGE SHARING -> SENSE AMP RESTORE cycle (0..1)
      const cellPhase = (clock * 0.45) % 1;
      // 0.00-0.25 precharged full; 0.25-0.45 wordline raised + charge shares down; 0.45-0.78 sense amp amplifies & restores; 0.78-1.00 precharge
      let chargeLvl = 0.92;
      let wlOn = false;
      let saOn = false;
      if (cellPhase >= 0.22 && cellPhase < 0.46) {
        wlOn = true;
        const u = (cellPhase - 0.22) / 0.24;
        chargeLvl = 0.92 - 0.36 * u;
      } else if (cellPhase >= 0.46 && cellPhase < 0.78) {
        wlOn = true;
        saOn = true;
        const u = (cellPhase - 0.46) / 0.32;
        chargeLvl = 0.56 + 0.36 * u;
      }
      capCharge.scale.y = Math.max(0.2, chargeLvl);
      wordGlowMat.color.setHex(wlOn ? 0xfacc15 : 0x525866);
      bitGlowMat.color.setHex(saOn ? 0x38bdf8 : wlOn ? 0x60a5fa : 0x3a4354);
      saLedMat.color.setHex(saOn ? 0x2dd4bf : 0x374151);

      // Redraw telemetry board smoothly when quantized phase or sim settings change
      const wavePhase = (clock * 0.25) % 1;
      const quant = Math.floor(wavePhase * 16);
      const nextKey = `${sim.mode}:${sim.busClock}:${currentTheme}:${quant}:${stepIdx}`;
      if (nextKey !== drawnKey) {
        board.draw(sim, wavePhase, currentTheme === "dark");
        drawnKey = nextKey;
      }
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.8,
    cameraPresets: CAMERA_PRESETS,
    initialCamera: "hero",
    pixelRatioCap: 2,
  });

  const tall = () => canvas.clientHeight > canvas.clientWidth * 1.55;
  const fit = () => (canvas.clientWidth < canvas.clientHeight ? (tall() ? 0.56 : 0.72) : 1);
  const parts = build(stage);
  let shape = null;
  let lastPreset = "hero", lastZoom = CAMERA_PRESETS.hero.zoom;

  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    setReveal: (ids) => stage.setReveal(ids ?? null),
    setCamera(preset, zoom) {
      lastPreset = preset || "hero";
      lastZoom = zoom ?? CAMERA_PRESETS[lastPreset]?.zoom ?? 0.92;
      if (tall()) {
        // On portrait phones, keep the full vertical assembly large and centered between top tabs and bottom controls
        const phoneTarget = lastPreset === "cell"
          ? [-0.3, 1.05, 0]
          : lastPreset === "die"
            ? [0.25, 0.95, 0]
            : lastPreset === "pins" || lastPreset === "chips"
              ? [0, 0.15, 0]
              : [0, 0.02, 0];
        const phoneZoom = lastPreset === "hero" ? 1.18 : 1.24;
        stage.goToCamera(lastPreset, phoneZoom);
        stage.controls.target.set(...phoneTarget);
      } else {
        stage.goToCamera(lastPreset, lastZoom * fit());
      }
    },
    resetCamera: () => stage.resetCamera(),
    setTheme(theme) {
      const t = theme === "dark" ? "dark" : "light";
      stage.setTheme(t);
      parts.setTheme(t);
    },
    resize() {
      stage.resize();
      const t = tall();
      if (t !== shape) {
        shape = t;
        parts.layout(shape);
      }
    },
    getCalloutPos: (id) => stage.projectAnchor(id),
    update(dt, sim = {}, params = {}, step = null) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      const t = tall();
      if (t !== shape) {
        shape = t;
        parts.layout(shape);
        this.setCamera(lastPreset, lastZoom);
      }
      parts.update(d, sim, step);
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
