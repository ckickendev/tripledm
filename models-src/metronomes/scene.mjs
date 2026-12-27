import * as THREE from "three";
import { boxPlate, createStudioStage, createSurfaceMaterial } from "visualize-engine";
import { COUNT, OMEGA, RATE, SECONDS } from "./model.mjs";

/**
 * Five metronomes on a board. The board lies on two cans that can roll, or on two fixed blocks.
 * Swings and board movement come from model.mjs and run twice as fast as in life. The board movement is
 * drawn eight times too large, because the real one is about one millimetre.
 */
const TALL_FIT = 1.5, NARROW_FIT = 1.2;
const CAMERA_PRESETS = {
  hero: { position: [0.8, 1.6, 9], target: [0, 0.05, 0], zoom: 0.95 },
  close: { position: [-1.1, 1.2, 9], target: [0, 0, 0], zoom: 0.95 },
};
const FAST = 2, HOLD = 3, GAP = 0.82, MM = 4.4 / 260, MORE = 8, CAN = 0.17;  // speed, seconds, distance, drawn size of 1 mm
const COLORS = [0xc9402f, 0x3a68b5, 0xe0a52e, 0x2f8a5c, 0x7a55a8], INK = ["#c9402f", "#3a68b5", "#d1931a", "#2f8a5c", "#7a55a8"];

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tint = (hex, more = {}) => createSurfaceMaterial("clayMid", { tintHex: hex, darkTintHex: hex, lockColor: true, roughness: 0.55, ...more });
function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }
const disc = (r, d) => new THREE.CylinderGeometry(r, r, d, 96).rotateX(Math.PI / 2);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** Sign with large text. The canvas is 1200 wide, so 80 px letters stay readable on a phone. */
function makeBoard(w = 2.7, high = 900) {
  const c = document.createElement("canvas"); c.width = 1200; c.height = high;
  const k = c.getContext("2d"), map = new THREE.CanvasTexture(c), h = (w * high) / 1200;
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.z = 0.046;
  const group = new THREE.Group();
  group.add(boxPlate({ w: w + 0.12, h: h + 0.12, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel);
  const text = (s, x, y, size = 72, color = "#26282c", align = "left", weight = 700) => { k.font = `${weight} ${size}px sans-serif`; k.fillStyle = color; k.textAlign = align; k.textBaseline = "middle"; k.fillText(s, x, y); };
  const clear = () => { k.setTransform(1, 0, 0, 1, 0, 0); k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, 1200, high); k.lineJoin = k.lineCap = "round"; };
  return { group, k, text, clear, done: () => { map.needsUpdate = true; }, h };
}

function build(stage) {
  const model = new THREE.Group(), deck = new THREE.Group(), wood = tint(0xc9a26b), dark = tint(0x33363d), steel = tint(0xb9bec6, { metalness: 0.4, roughness: 0.35 });
  const board3 = mesh(box(4.4, 0.1, 0.62), wood), units = new THREE.Group(), rods = [];
  deck.add(board3, units);
  const front = new THREE.Shape(); front.moveTo(-0.29, 0); front.lineTo(0.29, 0); front.lineTo(0.17, 0.92); front.lineTo(-0.17, 0.92); front.closePath();
  const shell = new THREE.ExtrudeGeometry(front, { depth: 0.26, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 });
  for (let i = 0; i < COUNT; i++) {
    const u = new THREE.Group(), rod = new THREE.Group();
    u.position.set((i - 2) * GAP, 0.07, -0.18);
    u.add(mesh(shell, tint(COLORS[i])));
    rod.position.set(0, 0.2, 0.34);
    rod.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.72, 12), steel, 0, 0.36, 0), mesh(box(0.13, 0.12, 0.05), dark, 0, 0.52, 0));
    u.add(rod, mesh(disc(0.04, 0.06), dark, 0, 0.2, 0.34)); units.add(u); rods.push(rod);
  }
  const cans = new THREE.Group(), blocks = new THREE.Group(), floor = mesh(box(4.9, 0.06, 1), tint(0xd8d5cc), 0, -0.05 - 2 * CAN - 0.03, 0);
  for (const x of [-1.35, 1.35]) {
    const can = new THREE.Group(); can.position.set(x, -0.05 - CAN, 0);
    can.add(mesh(disc(CAN, 0.7), steel), mesh(disc(CAN * 0.8, 0.72), tint(0x7d9db8)), mesh(box(0.03, CAN * 1.4, 0.74), dark)); cans.add(can);
    blocks.add(mesh(box(0.42, 2 * CAN, 0.6), dark, x, -0.05 - CAN, 0));
  }
  const hold = (id, objs, more) => { const g = new THREE.Group(); g.add(...objs); stage.registerPart(id, g, more); return g; };
  const holders = [hold("metronomes", [deck], { anchor: [0, 1.1, 0.2], accent: "orange" }), hold("base", [cans, blocks, floor], { anchor: [0, -0.3, 0.5], accent: "cobalt" })];
  const sign = makeBoard(4.3, 500);
  stage.registerPart("board", sign.group, { anchor: [0, -0.8, 0.05], accent: "orange" });

  let key = null, clock = 0, drawn = -1;
  function paint(sim, i) {
    const { k, text, clear, done } = sign, gap = sim.gap[i], ok = sim.together && i >= sim.togetherAt * RATE; clear();
    // Clock: one round is one full swing. Each point is one metronome.
    const cx = 210, cy = 250, r = 165;
    k.strokeStyle = "#c9ccd1"; k.lineWidth = 8; k.beginPath(); k.arc(cx, cy, r, 0, 7); k.stroke();
    text(ok ? "In step" : "Not in", cx, ok ? cy : cy - 36, 72, ok ? "#1f7a4d" : "#4a4d52", "center"); if (!ok) text("step", cx, cy + 36, 72, "#4a4d52", "center");
    sim.angles[i].forEach((a, n) => {
      const v = (sim.angles[Math.min(i + 1, sim.angles.length - 1)][n] - sim.angles[Math.max(i - 1, 0)][n]) / (2 / RATE) / OMEGA, p = Math.atan2(-v, a);
      k.fillStyle = INK[n]; k.beginPath(); k.arc(cx + r * Math.sin(p), cy - r * Math.cos(p), 27, 0, 7); k.fill(); k.strokeStyle = "#fbfaf6"; k.lineWidth = 5; k.stroke();
    });
    // Time between the first and the last one
    const X0 = 470, X1 = 1150, Y = (g) => 415 - (Math.min(g, 0.58) / 0.58) * 250, x = (j) => X0 + ((X1 - X0) * j) / (SECONDS * RATE);
    text(`First to last: ${gap.toFixed(2)} s`, X0, 75, 76);
    k.strokeStyle = "#1f7a4d"; k.lineWidth = 6; k.beginPath(); k.moveTo(X0, Y(0)); k.lineTo(X1, Y(0)); k.stroke();
    k.strokeStyle = "#d9601c"; k.lineWidth = 11; k.beginPath(); for (let j = 0; j <= i; j += 3) k.lineTo(x(j), Y(sim.gap[j])); k.stroke();
    text(`${Math.floor(i / RATE)} of 60 s`, X1, 460, 66, "#4a4d52", "right", 600);
    done();
  }

  return {
    layout(t) { for (const h of holders) h.position.y = t ? 1.0 : 0.62; sign.group.position.set(0, t ? -1.0 : -1.22, 0); },
    update(d, sim) {
      if (!sim.angles) return;
      const next = `${sim.loose}:${sim.differ}:${sim.moves}`;
      if (next !== key) { key = next; clock = 0; drawn = -1; }
      clock += d; if (clock * FAST > SECONDS + HOLD * FAST) { clock = 0; drawn = -1; }
      const last = sim.angles.length - 1, n = Math.min(last, clock * FAST * RATE), i = Math.floor(n), j = Math.min(last, i + 1), f = n - i;
      rods.forEach((rod, q) => { rod.rotation.z = -(sim.angles[i][q] + (sim.angles[j][q] - sim.angles[i][q]) * f); });
      const x = (sim.baseMm[i] + (sim.baseMm[j] - sim.baseMm[i]) * f) * MM * MORE;
      deck.position.x = x;
      for (const c of cans.children) c.rotation.z = -x / (2 * CAN);
      for (const [g, on] of [[cans, sim.moves === 1], [blocks, sim.moves !== 1]]) { g.visible = on; g.userData.hiddenBySim = !on; }
      if (i - drawn >= 2 || drawn < 0 || (i === last && drawn !== last)) { paint(sim, i); drawn = i; }
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  // A tall phone screen has room to put the sign under the model and draw both larger.
  const tall = () => canvas.clientHeight > canvas.clientWidth * 1.9;
  const fit = () => (canvas.clientWidth < canvas.clientHeight ? (tall() ? TALL_FIT : NARROW_FIT) : 1);
  const parts = build(stage);
  let shape = null;
  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    setReveal: (ids) => stage.setReveal(ids ?? null),
    setCamera: (preset, zoom) => stage.goToCamera(preset || "hero", (zoom ?? CAMERA_PRESETS[preset || "hero"].zoom) * fit()),
    resetCamera: () => stage.resetCamera(),
    setTheme: (theme) => stage.setTheme(theme === "dark" ? "dark" : "light"),
    resize: () => stage.resize(),
    getCalloutPos: (id) => stage.projectAnchor(id),
    update(dt, sim = {}) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      if (tall() !== shape) { shape = tall(); parts.layout(shape); }
      parts.update(d, sim);
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
