import * as THREE from "three";
import { boxPlate, createStudioStage, createSurfaceMaterial } from "visualize-engine";
import { GAP, LAPS, ORBIT, SAMPLES } from "./model.mjs";

/**
 * Earth from above, with both ships going round clockwise. The start is at the top.
 * Paths come from model.mjs. Heights above and below the shared orbit are drawn seven times too large,
 * because the real difference would be thinner than the line. Ships and Earth are not to scale.
 */
const TALL_FIT = 1.12, NARROW_FIT = 1.12;
const CAMERA_PRESETS = {
  hero: { position: [0.6, 1.2, 9], target: [0, 0, 0], zoom: 0.96 },
  close: { position: [-0.9, 0.9, 9], target: [0, 0, 0], zoom: 0.98 },
};
const R = 1.36, STRETCH = 7, LAP = 5, START = 1.3, HOLD = 2.4;  // drawn orbit, and seconds on screen
const ORANGE = 0xe07a35, BLUE = 0x3f69b0;

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tint = (hex, more = {}) => createSurfaceMaterial("clayMid", { tintHex: hex, darkTintHex: hex, lockColor: true, roughness: 0.55, ...more });
function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }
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

/** Small capsule that flies along its local x axis. */
function makeShip(hex) {
  const g = new THREE.Group(), body = tint(hex), white = tint(0xf4f1ea);
  g.add(mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 32).rotateZ(-Math.PI / 2), body), mesh(new THREE.ConeGeometry(0.085, 0.13, 32).rotateZ(-Math.PI / 2), white, 0.145, 0, 0));
  for (const s of [-1, 1]) g.add(mesh(box(0.1, 0.19, 0.02), white, -0.02, 0.17 * s, 0));
  return g;
}
const drawR = (r) => R * (1 + (STRETCH * (r - ORBIT)) / ORBIT);
const spot = (angle, r) => V(drawR(r) * Math.sin(angle), drawR(r) * Math.cos(angle), 0);
const tube = (pts, r, mat, closed) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), 160, r, 8, closed), mat);

function build(stage) {
  const sky = new THREE.Group(), orange = tint(ORANGE), blue = tint(BLUE);
  const earth = new THREE.Group(), pale = tint(0xcfe0ea);
  earth.add(mesh(new THREE.SphereGeometry(0.92, 64, 48), tint(0x7fb0c9, { roughness: 0.8 })));
  for (let i = 0; i < 3; i++) { const m = mesh(new THREE.TorusGeometry(0.922, 0.007, 8, 96), pale); m.rotation.set(0.35, (i * Math.PI) / 3 + 0.3, 0); earth.add(m); }
  for (const s of [-0.45, 0, 0.45]) { const m = mesh(new THREE.TorusGeometry(Math.sqrt(1 - s * s) * 0.922, 0.007, 8, 96).rotateX(Math.PI / 2), pale, 0, s * 0.92, 0); earth.add(m); }
  const shared = tube([...Array(48)].map((_, i) => spot((i / 48) * 2 * Math.PI, ORBIT)), 0.012, blue, true);
  const target = makeShip(BLUE), chaser = makeShip(ORANGE), trail = new THREE.Group();
  const flame = mesh(new THREE.ConeGeometry(0.06, 0.3, 24).rotateZ(Math.PI / 2), tint(0xffd24a, { roughness: 0.3 }));
  chaser.add(flame);
  const part = (id, obj, more) => { const g = new THREE.Group(); g.add(obj); stage.registerPart(id, g, more); return g; };
  const holders = [part("earth", earth, { anchor: [0, 0, 0.95], accent: "teal" }), part("orbit", shared, { anchor: [-1.36, 0, 0], accent: "cobalt" }), part("trail", trail, { anchor: [0, 0, 0], accent: "orange" })];
  stage.registerPart("target", target, { anchor: [0, 0.2, 0.1], accent: "cobalt" });
  stage.registerPart("chaser", chaser, { anchor: [0, 0.2, 0.1], accent: "orange" });
  const board = makeBoard(2.6, 1080);
  stage.registerPart("board", board.group, { anchor: [0, -1, 0.05], accent: "orange" });

  let key = "", clock = 0, drawn = -1, cx = 0, cy = 0, size = 1;
  const fmt = (n) => Math.abs(Math.round(n / 10) * 10).toLocaleString("en-US");

  function sign(sim, i) {
    const { k, text, clear, done } = board, gap = sim.ahead[i]; clear();
    const near = Math.abs(gap) < 60;
    text(near ? "Side by side" : gap > 0 ? "Friend is ahead by" : "You are ahead by", 70, 100, 88);
    text(`${fmt(gap)} km`, 70, 270, 210, near ? "#1f7a4d" : "#c2571a");
    // Gap against laps
    const X0 = 70, X1 = 1130, Y = (g) => 860 - ((Math.max(-1200, Math.min(5400, g)) + 0) / 5400) * 440, x = (n) => X0 + ((X1 - X0) * n) / (LAPS * SAMPLES);
    k.lineWidth = 5; k.strokeStyle = "#1f7a4d"; k.beginPath(); k.moveTo(X0, Y(0)); k.lineTo(X1, Y(0)); k.stroke();
    k.strokeStyle = "#b9bcc2"; k.setLineDash([18, 16]); k.beginPath(); k.moveTo(X0, Y(GAP)); k.lineTo(X1, Y(GAP)); k.stroke(); k.setLineDash([]);
    k.strokeStyle = "#d9601c"; k.lineWidth = 13; k.beginPath(); for (let j = 0; j <= i; j++) k.lineTo(x(j), Y(sim.ahead[j])); k.stroke();
    k.fillStyle = "#d9601c"; k.beginPath(); k.arc(x(i), Y(gap), 20, 0, 7); k.fill();
    text("Start gap", X1, Y(GAP) - (sim.sign > 0 || !sim.burn ? -46 : 46), 62, "#6d7178", "right", 600);
    text("Same place", sim.sign > 0 ? X1 : X0, Y(0) + (sim.sign > 0 ? -46 : 50), 62, "#1f7a4d", sim.sign > 0 ? "right" : "left", 600);
    text("Burn", X0, 1015, 66, "#4a4d52", "left", 600); text(`${LAPS} trips around Earth`, X1, 1015, 66, "#4a4d52", "right", 600);
    done();
  }

  return {
    layout(t) {
      cx = t ? 0 : -1.45; cy = t ? 1.98 : 0; size = t ? 1.08 : 1; key = "";
      for (const h of holders) { h.position.set(cx, cy, 0); h.scale.setScalar(size); }
      board.group.position.set(t ? 0 : 1.52, t ? -1.85 : 0, -0.1); board.group.scale.setScalar(t ? 1.45 : 1);
    },
    update(d, sim) {
      if (!sim.path) return;
      const next = `${sim.burn}:${sim.sign}`;
      if (next !== key) {
        key = next; clock = 0; drawn = -1;
        for (const c of [...trail.children]) { c.geometry.dispose(); trail.remove(c); }
        // Exact ellipse of the ship: one lap of the calculated path
        trail.add(tube(sim.path.filter((p, i) => i % 5 === 0 && p[0] < 2 * Math.PI - 0.1).map((p) => spot(p[0], p[1])), 0.016, orange, true));
      }
      clock += d;
      if (clock > START + LAPS * LAP + HOLD) { clock = 0; drawn = -1; }
      const n = Math.max(0, Math.min(sim.path.length - 1, ((clock - START) / LAP) * SAMPLES)), i = Math.floor(n), j = Math.min(sim.path.length - 1, i + 1), f = n - i;
      const a = sim.path[i][0] + (sim.path[j][0] - sim.path[i][0]) * f, r = sim.path[i][1] + (sim.path[j][1] - sim.path[i][1]) * f;
      const b = GAP / ORBIT + (2 * Math.PI * n) / SAMPLES;
      const put = (ship, angle, rr, z) => { const p = spot(angle, rr).multiplyScalar(size); ship.position.set(cx + p.x, cy + p.y, z); ship.rotation.z = -angle; ship.scale.setScalar(size); };
      put(chaser, a, r, 0.05); put(target, b, ORBIT, -0.02);
      const lit = sim.burn > 0 && clock > START - 0.9 && clock < START + 0.15;
      flame.visible = lit; flame.userData.hiddenBySim = !lit;
      flame.position.x = sim.sign > 0 ? -0.23 : 0.36; flame.rotation.z = sim.sign > 0 ? 0 : Math.PI;
      if (i >> 1 !== drawn) { sign(sim, i); drawn = i >> 1; }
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
