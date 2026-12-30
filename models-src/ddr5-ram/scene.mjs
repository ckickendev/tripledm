import * as THREE from "three";
import { addArchitecturalEdges, boxPlate, createStudioStage, createSurfaceMaterial, strutBatch } from "visualize-engine";
import { BEATS, RATE, READS, STICK } from "./model.mjs";

/**
 * A 16 GB DDR5-6400 CUDIMM (outline and parts from Kingston's drawing of KVR64A52BS8-16), the bytes that fall out of
 * each chip into the PC, and a sign with the time line of eight reads. Every count and time comes from model.mjs.
 */
const MM = 0.036, L = STICK.length * MM, H = STICK.height * MM, D = 0.05, FACE = D / 2;
const X = (mm) => (mm - STICK.length / 2) * MM, Y = (mm) => (mm - STICK.height / 2) * MM;
const SECONDS_PER_NS = 0.65, HOLD = 2.4, LONGEST = (READS * BEATS * 1000) / RATE.min;
const A = 0xf0691a, B = 0x3b82f6, WASTE = 0x8b919c, EMPTY = 0x39404d;
const CAMERA_PRESETS = {
  hero: { position: [-1.1, 2.9, 10.2], target: [0.08, -0.12, 0], zoom: 1.0 },
  stick: { position: [-0.9, 1.0, 10.2], target: [-0.35, -0.1, 0], zoom: 1.08 },
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tint = (hex, more = {}) => createSurfaceMaterial("clayMid", { tintHex: hex, darkTintHex: hex, lockColor: true, roughness: 0.55, ...more });
const flat = (hex, more = {}) => new THREE.MeshBasicMaterial({ color: hex, toneMapped: false, ...more });
function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const show = (o, on) => { o.visible = on; o.userData.hiddenBySim = !on; };

/** Outline from the drawing: rounded top corners, two holding notches on each side, a stepped lower edge and the key notch. */
function outline() {
  const s = new THREE.Shape(), W = STICK.length, T = STICK.height, n = STICK.notch, w = STICK.notchWidth / 2, p = (x, y) => s.lineTo(X(x), Y(y));
  s.moveTo(X(0.6), Y(0.5));
  p(36.075, 0.5); p(45.425, 0); p(n - w, 0); p(n - w, STICK.notchTop - w); s.absarc(X(n), Y(STICK.notchTop - w), w * MM, Math.PI, 0, true); p(n + w, 0);
  p(101.525, 0); p(110.875, 0.5); p(W - 0.6, 0.5); p(W, 1.1);
  for (const [lo, hi] of [[8, 11], [14.6, 17.6]]) { p(W, lo); p(W - 2.1, lo); p(W - 2.1, hi); p(W, hi); }
  p(W, T - 1.5); s.absarc(X(W - 1.5), Y(T - 1.5), 1.5 * MM, 0, Math.PI / 2, false); p(1.5, T); s.absarc(X(1.5), Y(T - 1.5), 1.5 * MM, Math.PI / 2, Math.PI, false);
  for (const [hi, lo] of [[17.6, 14.6], [11, 8]]) { p(0, hi); p(2.1, hi); p(2.1, lo); p(0, lo); }
  p(0, 1.1); s.closePath();
  for (const x of [1.75, 131.6]) { const h = new THREE.Path(); h.absarc(X(x), Y(2.2), 0.75 * MM, 0, Math.PI * 2, false); s.holes.push(h); }
  return s;
}
const edgeY = (x) => (x <= 36.075 || x >= 110.875 ? 0.5 : x < 45.425 ? 0.5 * (1 - (x - 36.075) / 9.35) : x > 101.525 ? (0.5 * (x - 101.525)) / 9.35 : 0);

/** A flat label. draw(k, width, height) paints it, and can be called again. */
function label(w, h, px, draw, clear = false) {
  const c = document.createElement("canvas"); c.width = px; c.height = Math.round((px * h) / w);
  const k = c.getContext("2d"), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flat(0xffffff, { map, transparent: clear, depthWrite: !clear }));
  m.userData.paint = (f = draw) => { k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, c.width, c.height); f(k, c.width, c.height); map.needsUpdate = true; };
  m.userData.paint(); return m;
}
const say = (text, size, color, bg) => (k, w, h) => { if (bg) { k.fillStyle = bg; k.fillRect(0, 0, w, h); } k.fillStyle = color; k.font = `700 ${size}px sans-serif`; k.textAlign = "center"; k.textBaseline = "middle"; k.fillText(text, w / 2, h / 2 + size * 0.04); };

/** The sign. Its canvas is 1200 wide, so letters of 66 px and more stay readable on a phone. */
function makeSign(w = 2.5, high = 1130) {
  const c = document.createElement("canvas"); c.width = 1200; c.height = high;
  const k = c.getContext("2d"), map = new THREE.CanvasTexture(c), h = (w * high) / 1200; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flat(0xffffff, { map })); panel.position.z = 0.046;
  const group = new THREE.Group(); group.add(boxPlate({ w: w + 0.12, h: h + 0.12, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel);
  const text = (s, x, y, size, color, align = "left", weight = 700) => { k.font = `${weight} ${size}px sans-serif`; k.fillStyle = color; k.textAlign = align; k.textBaseline = "middle"; k.fillText(s, x, y); };
  function draw(sim, ns, ask, dark) {
    const bg = dark ? "#181c24" : "#fbfaf6", ink = dark ? "#f2f1ec" : "#22252b", soft = dark ? "#a7aebb" : "#565b65", rule = dark ? "#333b4a" : "#dcd9ce", grey = dark ? "#565e6c" : "#c3c5c9", cols = [dark ? "#fb8b3c" : "#d95b12", dark ? "#6aa6fb" : "#2f6fe0"];
    k.setTransform(1, 0, 0, 1, 0, 0); k.fillStyle = bg; k.fillRect(0, 0, 1200, high);
    if (ask) {
      text("Your PC asks for", 600, 150, 84, soft, "center"); text("64 bytes", 600, 320, 190, ink, "center", 800);
      text("Which chips", 600, 560, 110, cols[0], "center", 800); text("answer?", 600, 690, 110, cols[0], "center", 800);
      for (let i = 0; i < 8; i++) { const x = 120 + i * 122; k.fillStyle = rule; k.fillRect(x, 830, 104, 130); text("?", x + 52, 898, 84, soft, "center", 800); }
      map.needsUpdate = true; return;
    }
    text(`${sim.reads} reads take`, 60, 80, 76, soft); text(sim.timeText, 60, 218, 180, ink, "left", 800);
    text("Chips for", 1140, 150, 66, soft, "right"); text("one read", 1140, 222, 66, soft, "right"); text(sim.chipsText, 1140, 312, 92, cols[0], "right", 800);
    // Time line: one row for each half of the stick
    const x0 = 60, x1 = 1140, x = (t) => x0 + ((x1 - x0) * t) / LONGEST, two = sim.halves === 2, rows = two ? ["Half A", "Half B"] : [sim.wasted ? "All 8 chips together" : "The only half"];
    rows.forEach((name, r) => {
      const y = (two ? 440 : 500) + r * 215;
      text(name, x0, y, 70, cols[r]); k.fillStyle = rule; k.fillRect(x0, y + 48, x1 - x0, 100);
      if (!sim.queues[r]) text("rests", x0 + 24, y + 100, 66, soft);
      for (let i = 0; i < sim.queues[r]; i++) {
        const a = i * sim.burstNs, b = a + sim.burstNs, on = ns >= a, xa = x(a) + 3, wide = x(b) - x(a) - 6;
        k.fillStyle = on ? cols[r] : grey; k.fillRect(xa, y + 48, wide, 100);
        if (sim.wasted) { k.fillStyle = on ? (dark ? "#7d8592" : "#969ba5") : rule; k.fillRect(xa + wide / 2, y + 48, wide / 2, 100); }
        text(`${i + 1}`, xa + (sim.wasted ? wide / 4 : wide / 2), y + 101, sim.wasted ? 50 : 66, on ? "#ffffff" : ink, "center");
      }
    });
    if (sim.wasted) { k.fillStyle = dark ? "#7d8592" : "#969ba5"; k.fillRect(x0, 692, 54, 54); text("bytes nobody asked for", x0 + 78, 721, 66, soft); }
    k.strokeStyle = ink; k.lineWidth = 7; k.beginPath(); k.moveTo(x(ns), two ? 470 : 530); k.lineTo(x(ns), two ? 822 : 665); k.stroke();
    text("0", x0, 868, 60, soft); for (const t of [10, 20]) text(`${t} ns`, x(t), 868, 60, soft, "center");
    k.fillStyle = rule; k.fillRect(60, 922, 1080, 5);
    text("Useful speed", 60, 1020, 72, soft); text(sim.speedText, 1140, 1018, 104, ink, "right", 800);
    map.needsUpdate = true;
  }
  return { group, draw, h };
}

function build(stage) {
  const pcb = tint(0x14403a, { roughness: 0.6, metalness: 0.05 }), gold = tint(0xe0b03a, { roughness: 0.28, metalness: 0.7 }), copper = tint(0x2b6a5c, { roughness: 0.5, metalness: 0.2 }), black = tint(0x1c1f25, { roughness: 0.42, metalness: 0.15 });
  const silver = tint(0xbfc4cc, { roughness: 0.3, metalness: 0.7 }), sand = tint(0xc8a878), coil = tint(0x4a4e57, { roughness: 0.5, metalness: 0.3 }), plate = tint(0x1d2430, { roughness: 0.6 });
  const rig = new THREE.Group(), stick = new THREE.Group(), board = new THREE.Group(), pins = new THREE.Group(), chips = new THREE.Group(), helpers = new THREE.Group(), lens = new THREE.Group(), die = new THREE.Group(), bytes = new THREE.Group(), pc = new THREE.Group(), marks = new THREE.Group();
  const put = new THREE.Object3D();
  const many = (geo, mat, list) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, sx = 1, sy = 1], i) => { put.position.set(x, y, z); put.scale.set(sx, sy, 1); put.rotation.set(0, 0, 0); put.updateMatrix(); m.setMatrixAt(i, put.matrix); }); m.castShadow = m.receiveShadow = true; return m; };

  // The board
  const geo = new THREE.ExtrudeGeometry(outline(), { depth: D, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2, curveSegments: 10 }); geo.translate(0, 0, -D / 2);
  const body = mesh(geo, pcb); addArchitecturalEdges(body, 40); board.add(body);
  const print = label(1.62, 0.17, 1300, (k, w, h) => { k.fillStyle = "#dfe9e4"; k.font = "700 82px sans-serif"; k.textBaseline = "middle"; k.fillText("16 GB  DDR5-6400  CUDIMM", 0, h / 2); }, true); print.position.set(X(4.5) + 0.81, Y(27.6), FACE + 0.008); board.add(print);
  // Pins: 75 + 69 on each side
  const pin = [], pitch = 0.85, add = (x) => { for (const z of [1, -1]) pin.push([X(x), Y(edgeY(x) + 1.55), z * (FACE + 0.007)]); };
  for (let i = 0; i < STICK.leftPins; i++) add(66.6 - 0.45 - i * pitch); for (let i = 0; i < STICK.rightPins; i++) add(72.35 + i * pitch);
  pins.add(many(box(0.021, 0.078, 0.008), gold, pin));

  // Eight memory chips in two groups of four, with their wires to the pins
  const cw = STICK.chipW * MM, ch = STICK.chipH * MM, chipList = [], wires = [], cy = Y(STICK.chipY);
  STICK.chipX.forEach((mm, i) => {
    const g = new THREE.Group(), b = mesh(box(cw, ch, 0.04), black, 0, 0, 0.026), half = i < 4 ? 0 : 1; g.position.set(X(mm), cy, FACE); addArchitecturalEdges(b, 40);
    const face = label(cw * 0.94, ch * 0.94, 300, (k, w, h) => { k.fillStyle = "#1a1d23"; k.fillRect(0, 0, w, h); k.fillStyle = "#e3e7ee"; k.textAlign = "center"; k.font = "800 74px sans-serif"; k.fillText("DDR5", w / 2, 110); k.fillStyle = "#a9b1bf"; k.font = "700 54px sans-serif"; k.fillText("2G x 8", w / 2, 190); k.beginPath(); k.arc(w - 34, h - 34, 13, 0, 7); k.fill(); }); face.position.z = 0.048;
    const glow = new THREE.Group(), gm = flat(half ? B : A), t = 0.022; for (const [w, h, x, y] of [[cw + t, t, 0, ch / 2], [cw + t, t, 0, -ch / 2], [t, ch, cw / 2, 0], [t, ch, -cw / 2, 0]]) glow.add(new THREE.Mesh(box(w, h, 0.05), gm).translateX(x).translateY(y).translateZ(0.03));
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(cw * 1.01, ch * 1.01), flat(0x6f7a80, { transparent: true, opacity: 0.62, depthWrite: false })); veil.position.z = 0.051;
    const full = new THREE.Group(); full.add(b, face, glow, veil);
    const pads = []; for (const s of [-1, 1]) for (let c = 0; c < 3; c++) for (let r = 0; r < 13; r++) pads.push([s * (0.07 + c * 0.029), (r - 6) * 0.029, 0.003]);
    const empty = new THREE.Group(); empty.add(many(new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 10).rotateX(Math.PI / 2), silver, pads)); g.add(full, empty); chips.add(g); chipList.push({ full, empty, glow, gm, veil, half });
    for (let w = 0; w < 8; w++) wires.push([X(mm) + (w - 3.5) * 0.036, (cy - ch / 2 + Y(2.8)) / 2, FACE + 0.003, 1, cy - ch / 2 - Y(2.8)]);
  });
  board.add(many(box(0.01, 1, 0.004), copper, wires));
  // Small parts around the middle, each one placed as in the drawing
  const part = (a, mat, d) => { const m = mesh(box(a[2] * MM, a[3] * MM, d), mat, X(a[0]), Y(a[1]), FACE + d / 2); addArchitecturalEdges(m, 40); return m; };
  helpers.add(part(STICK.clock, tint(0x0f766e, { roughness: 0.4 }), 0.03), part(STICK.power, black, 0.03), part(STICK.setup, black, 0.026));
  for (const [x, y] of STICK.coils) helpers.add(part([x, y, 1.5, 3], silver, 0.03), part([x - 1.15, y, 1.1, 3.1], coil, 0.042), part([x + 1.15, y, 1.1, 3.1], coil, 0.042));
  const tiny = [[60.3, 25.8], [60.3, 24.2], [60.3, 22.4], [60.3, 20.9], [60.3, 18.2]].map(([x, y]) => [x, y, 1.6, 0.8]).concat([[66.6, 27.8], [68, 27.8], [71.1, 27.8], [72.7, 27.8], [76.8, 25.4], [76.8, 22.6], [67.3, 17.7], [68.9, 17.7], [73.3, 17.2]].map(([x, y]) => [x, y, 0.8, 1.6]));
  helpers.add(many(box(1, 1, 0.022), sand, tiny.map(([x, y, w, h]) => [X(x), Y(y), FACE + 0.011, w * MM * 0.55, h * MM * 0.55 + (h > w ? 0.012 : 0)])), many(box(1, 1, 0.018), silver, tiny.map(([x, y, w, h]) => [X(x), Y(y), FACE + 0.009, w * MM, h * MM])));
  stick.add(board, pins, chips, helpers);

  // Colored bars that name the two halves
  const bar = (i, j, col, text, k = j) => { const x0 = X(STICK.chipX[i]) - cw / 2, x1 = X(STICK.chipX[j]) + cw / 2, g = new THREE.Group(), y = cy + ch / 2 + 0.07; g.add(new THREE.Mesh(box(x1 - x0, 0.026, 0.02), flat(col)).translateX((x0 + x1) / 2).translateY(y).translateZ(FACE + 0.01)); const l = label(1.5, 0.17, 1200, say(text, 100, "#ffffff"), true); l.position.set((x0 + X(STICK.chipX[k]) + cw / 2) / 2, y + 0.115, FACE + 0.012); g.add(l); marks.add(g); return g; };
  const barA = bar(0, 3, A, "HALF A · 32 WIRES"), barB = bar(4, 7, B, "HALF B · 32 WIRES"), barAll = bar(0, 7, A, "ONE TEAM · 64 WIRES", 3); stick.add(marks);

  // Bytes: 16 slots under each chip, filled one by one
  const TW = 0.158, TH = 0.088, PX = 0.18, PY = 0.102, TOP = -H / 2 - 0.2, slots = [];
  const slot = (c, b) => [X(STICK.chipX[c]) + (b % 2 ? 0.5 : -0.5) * PX, TOP - (7 - Math.floor(b / 2)) * PY - TH / 2];
  for (let c = 0; c < 8; c++) for (let b = 0; b < BEATS; b++) slots.push([...slot(c, b), 0]);
  const tiles = many(box(TW, TH, 0.12), flat(0xffffff), slots), color = new THREE.Color(); tiles.castShadow = false; for (let i = 0; i < slots.length; i++) tiles.setColorAt(i, color.setHex(EMPTY)); bytes.add(tiles);
  const fly = []; for (let c = 0; c < 8; c++) { const m = new THREE.Mesh(box(TW, TH, 0.125), flat(A)); m.position.z = 0.004; bytes.add(m); fly.push(m); }
  const trayBottom = TOP - 8 * PY - 0.02;
  // The PC under it
  const pcLabel = label(4.62, 0.24, 1900, say("", 70, "#fff", "#232a36")); pcLabel.position.set(0, trayBottom - 0.17, 0.05); pcLabel.position.z = 0.236; const deck = mesh(box(4.78, 0.3, 0.46), plate, 0, trayBottom - 0.17, 0); addArchitecturalEdges(deck, 40); pc.add(deck, pcLabel, mesh(box(4.6, 0.012, 0.3), tint(0x4b5668), 0, trayBottom - 0.014, 0));
  let pcText = ""; const tellPc = (s) => { if (s !== pcText) { pcText = s; pcLabel.userData.paint(say(s, 72, "#f4f2ea", "#232a36")); } };
  // The request of the first step
  const ask = new THREE.Group(), card = label(1.72, 0.5, 860, (k, w, h) => { k.fillStyle = "#d95b12"; k.fillRect(0, 0, w, h); k.fillStyle = "#fff"; k.textAlign = "center"; k.textBaseline = "middle"; k.font = "800 84px sans-serif"; k.fillText("READ 64 BYTES", w / 2, h / 2 + 4); }); card.position.z = 0.03; ask.add(mesh(box(1.78, 0.56, 0.05), plate), card); pc.add(ask);

  // Close look 1: the helper chips, drawn larger
  const LY = -1.42, wall = (g, w, h, x, title, mat = plate) => { const back = mesh(box(w, h, 0.08), mat, x, LY, -0.015); addArchitecturalEdges(back, 40); g.add(back); const l = label(w - 0.08, 0.17, Math.round((w - 0.08) * 420), say(title, 58, "#f4f2ea")); l.userData.paint(say(title, 58, "#f4f2ea", "#1d2430")); l.position.set(x, LY + h / 2 - 0.12, 0.03); g.add(l); };
  wall(lens, 2.62, 1.36, -1.09, "THREE HELPERS IN THE MIDDLE", tint(0x1f5a50, { roughness: 0.6 }));
  const big = (x, w, h, mat, a, b, col) => { const m = mesh(box(w, h, 0.09), mat, x, LY + 0.06, 0.07); addArchitecturalEdges(m, 40); lens.add(m); const feet = []; for (let i = 0; i < 6; i++) for (const e of [-1, 1]) feet.push([x + e * (w / 2 + 0.018), LY + 0.06 + ((i - 2.5) * h) / 6.6, 0.036]); lens.add(many(box(0.05, 0.034, 0.02), silver, feet)); const dot = new THREE.Mesh(new THREE.CircleGeometry(0.018, 16), flat(0x9aa3b1)); dot.position.set(x - w / 2 + 0.05, LY + 0.06 + h / 2 - 0.05, 0.117); lens.add(dot); const l = label(0.84, 0.3, 420, (k, cwid, chgt) => { k.fillStyle = "#1d2430"; k.fillRect(0, 0, cwid, chgt); k.textAlign = "center"; k.textBaseline = "middle"; k.fillStyle = col; k.font = "800 62px sans-serif"; k.fillText(a, cwid / 2, 42); k.fillStyle = "#cfd5df"; k.font = "600 50px sans-serif"; k.fillText(b, cwid / 2, 108); }); l.position.set(x, LY - 0.5, 0.03); lens.add(l); };
  big(-1.95, 0.28, 0.6, tint(0x0f766e, { roughness: 0.4 }), "CLOCK", "clean beat", "#5fd3c4"); big(-1.09, 0.42, 0.55, black, "POWER", "1.1 volts", "#ffc267"); big(-0.23, 0.48, 0.32, black, "SETUP", "stored data", "#a9c9ff");
  const tick = new THREE.Mesh(box(0.06, 0.06, 0.03), flat(0x5fd3c4)); tick.position.set(-1.95, LY, 0.13); lens.add(tick);
  // Close look 2: one opened memory chip with 8 groups of 4 banks and its error check
  const DX = 1.36; wall(die, 2.02, 1.36, DX, "ONE CHIP: 32 BANKS"); const bank = [], BK = (g, b) => [DX - 0.77 + g * 0.22, LY + 0.3 - b * 0.165];
  for (let g = 0; g < 8; g++) for (let b = 0; b < 4; b++) bank.push([...BK(g, b), 0.05]);
  const banks = many(box(0.17, 0.125, 0.06), flat(0xffffff), bank); bank.forEach((_, i) => banks.setColorAt(i, color.setHex(0x3c5f8f))); banks.castShadow = false; die.add(banks);
  const check = label(1.86, 0.3, 930, (k, w, h) => { k.fillStyle = "#134e4a"; k.fillRect(0, 0, w, h); k.fillStyle = "#c9f5ec"; k.textAlign = "center"; k.textBaseline = "middle"; k.font = "700 60px sans-serif"; k.fillText("ERROR CHECK", w / 2, 44); k.font = "600 52px sans-serif"; k.fillText("8 extra bits for 128 bits", w / 2, 108); }); check.position.set(DX, LY - 0.5, 0.03); die.add(check);
  const legs = (g, list) => g.add(strutBatch({ segments: list.map(([from, to]) => ({ from, to })), r: 0.009, tone: "clayDark" }));
  legs(lens, [[[X(60), Y(16), FACE], [-2.3, LY + 0.68, 0]], [[X(75), Y(16), FACE], [0.12, LY + 0.68, 0]]].map(([a, b]) => [[a[0], -H / 2, 0], b]));
  legs(die, [[[X(STICK.chipX[5]) - cw / 2, -H / 2, 0], [DX - 0.95, LY + 0.68, 0]], [[X(STICK.chipX[5]) + cw / 2, -H / 2, 0], [DX + 0.95, LY + 0.68, 0]]]);

  rig.add(stick, bytes, pc, lens, die); const sign = makeSign(); stage.root.add(rig);
  for (const [id, o, anchor, accent] of [["board", board, [X(20), Y(29), 0.06], "teal"], ["pins", pins, [X(100), Y(1.5), 0.06], "gold"], ["chips", chips, [X(STICK.chipX[6]), cy + ch / 2, 0.08], "cobalt"], ["helpers", helpers, [X(69), Y(28), 0.06], "teal"], ["marks", marks, [0, cy + ch / 2, 0.05], "orange"], ["bytes", bytes, [X(STICK.chipX[1]) + 0.2, TOP - 0.4, 0.08], "orange"], ["pc", pc, [0, trayBottom - 0.17, 0.08], "cobalt"], ["lens", lens, [-1.95, LY + 0.36, 0.1], "teal"], ["die", die, [DX, LY + 0.36, 0.1], "cobalt"], ["sign", sign.group, [0, 0.6, 0.06], "orange"]]) stage.registerPart(id, o, { anchor, accent });

  let theme = "light", clock = 0, key = "", drawn = "", fitted = 8;
  return {
    layout(tall) {
      if (tall) { rig.position.set(0, 2.24, 0); rig.scale.setScalar(0.84); rig.rotation.set(0, 0, 0); sign.group.position.set(0, -1.3, 0); sign.group.scale.setScalar(1.3); sign.group.rotation.set(0, 0, 0); }
      else { rig.position.set(-1.3, 0.75, 0); rig.scale.setScalar(1); rig.rotation.set(0, 0, 0); sign.group.position.set(2.62, -0.02, 0); sign.group.scale.setScalar(1); sign.group.rotation.set(0, -0.1, 0); }
      drawn = "";
    },
    setTheme(t) { theme = t; drawn = ""; },
    update(dt, sim, stepNo) {
      if (!sim?.queues) return;
      const now = `${sim.mode}:${sim.rate}:${sim.sideA}:${stepNo}`; if (now !== key) { key = now; clock = 0; }
      clock += dt; const asking = stepNo === 0, runS = sim.timeNs * SECONDS_PER_NS; if (clock > runS + HOLD) clock = 0;
      const ns = Math.min(sim.timeNs, clock / SECONDS_PER_NS), over = clock >= runS, wide = sim.wasted > 0;
      show(barA, !asking && !wide); show(barB, !asking && sim.halves === 2); show(barAll, !asking && wide);
      show(ask, asking); tiles.visible = !asking; tiles.userData.hiddenBySim = asking;
      // What each half is doing now
      const state = sim.queues.map((q) => { const total = q * BEATS, beat = (ns / sim.burstNs) * BEATS, on = beat < total && !over; return { q, on, read: Math.min(q - 1, Math.floor(beat / BEATS)), beat: on ? Math.floor(beat % BEATS) : BEATS, part: beat % 1 }; });
      chipList.forEach((c, i) => {
        const s = state[wide ? 0 : c.half], there = i < sim.fitted, on = there && !asking && s?.q > 0;
        show(c.full, there); show(c.empty, !there); show(c.glow, on); show(c.veil, there && !asking && !on); c.gm.color.setHex(!wide && c.half ? B : A);
        for (let b = 0; b < BEATS; b++) {
          const here = on && b < s.beat, waste = wide && b >= BEATS / 2;
          tiles.setColorAt(i * BEATS + b, color.setHex(!here ? EMPTY : waste ? WASTE : !wide && c.half ? B : A));
        }
        const f = fly[i], flying = on && s.on; show(f, flying);
        if (flying) { const [x, y] = slot(i, s.beat), from = -H / 2 - 0.02; f.position.x = x; f.position.y = from + (y - from) * s.part; f.material.color.setHex(wide && s.beat >= BEATS / 2 ? WASTE : !wide && c.half ? B : A); }
      });
      tiles.instanceColor.needsUpdate = true;
      if (sim.fitted !== fitted) { fitted = sim.fitted; slots.forEach(([x, y, z], i) => { put.position.set(x, y, z); put.scale.setScalar(i < fitted * BEATS ? 1 : 0); put.updateMatrix(); tiles.setMatrixAt(i, put.matrix); }); tiles.instanceMatrix.needsUpdate = true; }
      const done = state.reduce((n, s) => n + (over || !s.on ? s.q : s.read), 0);
      tellPc(asking ? "YOUR PC" : done >= sim.reads ? `YOUR PC HAS ALL ${sim.reads} READS` : `YOUR PC HAS ${done} OF ${sim.reads} READS`);
      if (asking) { const u = Math.min(1, (clock % 5) / 1.6), e = 1 - (1 - u) ** 3; ask.position.set(0, trayBottom + 0.05 + e * 0.52, 0.09); }
      tick.material.color.setHex(Math.floor(clock * 3) % 2 ? 0x5fd3c4 : 0x1f5f58);
      const hot = Math.floor(clock * 4) % 32; for (let i = 0; i < 32; i++) banks.setColorAt(i, color.setHex(i === (hot % 8) * 4 + Math.floor(hot / 8) ? 0x9cc7ff : 0x3c5f8f)); banks.instanceColor.needsUpdate = true;
      const picture = `${now}:${theme}:${asking ? 0 : Math.floor(ns * 12)}`; if (picture !== drawn) { sign.draw(sim, ns, asking, theme === "dark"); drawn = picture; }
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  const tall = () => canvas.clientHeight > canvas.clientWidth * 1.55;
  // The scene is 1.6 times as wide as it is high. A narrower window shows it smaller, so nothing is cut off.
  const fit = () => (tall() ? 1.3 : Math.min(1, canvas.clientWidth / Math.max(1, canvas.clientHeight) / 1.6));
  const parts = build(stage); parts.setTheme(ctx.theme === "dark" ? "dark" : "light");
  let shape = null, preset = "hero", zoom = 1, fitted = 0;
  const go = () => { fitted = fit(); stage.goToCamera(preset, zoom * fit()); };
  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    setReveal: (ids) => stage.setReveal(ids ?? null),
    setCamera(p, z) { preset = tall() ? "hero" : p || "hero"; zoom = z ?? CAMERA_PRESETS[preset].zoom; go(); },
    resetCamera: () => stage.resetCamera(),
    setTheme(theme) { const t = theme === "dark" ? "dark" : "light"; stage.setTheme(t); parts.setTheme(t); },
    resize() { stage.resize(); if (Math.abs(fit() - fitted) > 0.02) go(); },
    getCalloutPos: (id) => stage.projectAnchor(id),
    update(dt, sim = {}, params = {}, step = null) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      if (tall() !== shape) { shape = tall(); parts.layout(shape); go(); }
      parts.update(d, sim, typeof step === "number" ? step : step?.step ?? 0);
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
