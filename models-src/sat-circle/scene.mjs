import * as THREE from "three";
import { addArchitecturalEdges, boxPlate, createStudioStage, createSurfaceMaterial } from "visualize-engine";

/**
 * Two flat circles on a wall, seen from the front. x is right, y is up.
 * The path and the turns come from model.mjs. In every view the sizes of the two circles are to scale.
 */
const TALL_FIT = 1.12, NARROW_FIT = 1.12;
const CAMERA_PRESETS = {
  hero: { position: [0.9, 0.9, 9], target: [0, 0, 0], zoom: 0.96 },
  close: { position: [-0.7, 0.7, 9], target: [0, 0, 0], zoom: 0.98 },
};
const REACH = 1.68, LINE = 5.3, PER_TURN = 1.7, START = 0.8, HOLD = 2.6; // drawn size, and seconds
const ORANGE = 0xe07a35, BLUE = 0x3f69b0;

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

function arrowShape() {
  const s = new THREE.Shape(), p = [[-0.13, -0.68], [0.13, -0.68], [0.13, 0.1], [0.4, 0.1], [0, 0.74], [-0.4, 0.1], [-0.13, 0.1]];
  p.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
}

function build(stage) {
  const rig = new THREE.Group(), white = tint(0xfbf6ec, { roughness: 0.4 }), gold = tint(0xe0b13e, { roughness: 0.35 });
  const big = new THREE.Group(), plate = mesh(disc(1, 0.22), tint(BLUE)), rim = mesh(new THREE.TorusGeometry(0.985, 0.022, 16, 128), white, 0, 0, 0.1);
  addArchitecturalEdges(plate, 40); big.add(plate, rim);
  const small = new THREE.Group(), coin = mesh(disc(1, 0.6), tint(ORANGE)), arrow = mesh(arrowShape(), white, 0, 0, 0.3);
  addArchitecturalEdges(coin, 40); small.add(coin, arrow);
  const track = mesh(box(LINE + 0.7, 0.09, 0.3), tint(BLUE)), pins = new THREE.Group();
  for (let i = 0; i < 6; i++) pins.add(mesh(disc(0.075, 0.1), gold));
  stage.registerPart("big", big, { anchor: [0, -0.2, 0.14], accent: "cobalt" });
  stage.registerPart("small", small, { anchor: [0, 0, 0.35], accent: "orange" });
  stage.registerPart("track", track, { anchor: [0, -0.05, 0.1], accent: "cobalt" });
  stage.registerPart("pins", pins, { anchor: [0, 0, 0], accent: "gold" });
  const board = makeBoard(2.55, 1000);
  stage.registerPart("board", board.group, { anchor: [0, -1, 0.05], accent: "orange" });

  let isTall = false, key = "", clock = 0, drawn = "";
  const place = (sim) => {
    const line = sim.way === "line", R = line ? LINE / (2 * Math.PI) : (REACH * sim.ratio) / (sim.ratio + 2), r = R / sim.ratio;
    const s = isTall ? 1.22 : 1;
    rig.userData = line ? { x: 0, y: isTall ? 0.62 : -1.3, r: r * (isTall ? 1.08 : 1) } : { x: isTall ? 0 : -1.42, y: isTall ? 1.55 : -0.02, r: r * s };
    if (line) { const q = isTall ? 1.08 : 1; big.position.set(isTall ? 0 : -1.42, isTall ? 2.55 : 0.68, -0.14); big.scale.set(R * q, R * q, 1); track.scale.x = q; }
    else { big.position.set(rig.userData.x, rig.userData.y, 0); big.scale.set(R * s, R * s, 1); }
    small.scale.set(r * (line && isTall ? 1.08 : s), r * (line && isTall ? 1.08 : s), 0.42);
    track.position.set(0, (rig.userData.y || 0) - 0.045, 0);
    track.visible = line; track.userData.hiddenBySim = !line;
    board.group.position.set(isTall ? 0 : 1.5, isTall ? -1.95 : line ? 0.55 : 0, -0.1);
    board.group.scale.setScalar(isTall ? 1.5 : 1);
  };
  const at = (p, sim) => { const u = rig.userData; return [u.x + (sim.way === "line" ? p[0] - Math.PI * sim.ratio : p[0]) * u.r, u.y + p[1] * u.r]; };

  function sign(sim, turns) {
    const { k, text, clear, done } = board; clear();
    text("Turns so far", 70, 105, 88);
    text(turns.toFixed(1), 70, 335, 300, "#c2571a");
    text("of " + sim.turns, 1130, 400, 120, "#4a4d52", "right");
    // One block for each turn: blue for the length of the path, orange for the trip around
    const w = 1060 / 6, y = 560;
    for (let i = 0; i < sim.turns; i += 0.5) {
      const from = sim.rolled, blue = i < from, half = Math.min(0.5, sim.turns - i), on = turns > i + 0.02;
      k.globalAlpha = on ? 1 : 0.22; k.fillStyle = blue ? "#3c64a8" : "#d9601c"; k.fillRect(70 + i * w, y, half * w + (i % 1 ? -12 : 1), 110); k.globalAlpha = 1;
    }
    if (sim.rolled) text(`${sim.rolled} from the length`, 70, 770, 84, "#3c64a8");
    text(sim.extra ? `${sim.extra} from going around` : "0 from going around", 70, sim.rolled ? 890 : 770, 84, sim.extra ? "#c2571a" : "#6d7178");
    done();
  }

  return {
    layout(t) { isTall = t; key = ""; },
    update(d, sim) {
      if (!sim.path) return;
      const next = `${sim.ratio}:${sim.way}`;
      if (next !== key) { key = next; clock = 0; drawn = ""; place(sim); }
      clock += d;
      const run = PER_TURN * sim.turns + 0.6;
      if (clock > START + run + HOLD) { clock = 0; drawn = ""; }
      const f = Math.max(0, Math.min(1, (clock - START) / run)), e = f * f * (3 - 2 * f), n = e * (sim.path.length - 1), i = Math.floor(n), j = Math.min(sim.path.length - 1, i + 1);
      const p = sim.path[i].map((v, q) => v + (sim.path[j][q] - v) * (n - i)), [x, y] = at(p, sim), turns = p[2] / (2 * Math.PI);
      small.position.set(x, y, 0.06); small.rotation.z = -p[2];
      const lastPin = Math.floor(turns + 0.001);
      pins.children.forEach((m, q) => {
        const show = q + 1 <= lastPin && q < 6;
        m.visible = show; m.userData.hiddenBySim = !show;
        if (show) { const s = sim.path[Math.round(((q + 1) / sim.turns) * (sim.path.length - 1))], c = at(s, sim); m.position.set(c[0], c[1], -0.13); }
      });
      const label = turns.toFixed(1);
      if (label !== drawn) { sign(sim, turns); drawn = label; }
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
