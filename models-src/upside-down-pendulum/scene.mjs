import * as THREE from "three";
import { addArchitecturalEdges, boxPlate, createStudioStage, createSurfaceMaterial } from "visualize-engine";
import { LENGTH, SAMPLE_S, speedNeeded } from "./model.mjs";

/**
 * A pendulum on a slider that a motor moves up and down. The motor turns at a steady rate and senses nothing.
 * Lean and base height come from model.mjs at one common scale. Time runs SLOW times slower than real time.
 */
const U = 15, L = LENGTH * U;                  // scene units per metre, drawn rod length
const PIVOT = 0.05, WHEEL = -1.12, FRONT = 0.42;
const SLOW = 8, HOLD = 1.6, AFTER = 0.28;      // screen seconds per real second, pause at the end, real seconds shown after a fall
const RAD = Math.PI / 180;

const CAMERA_PRESETS = {
  hero: { position: [1.6, 1.3, 9], target: [0, 0, 0], zoom: 0.9 },
  close: { position: [-0.6, 1.0, 9], target: [-0.1, 0, 0], zoom: 0.94 },
  side: { position: [3.2, 1.8, 8.4], target: [0, 0, 0], zoom: 0.9 },
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tint = (hex, more = {}) => createSurfaceMaterial("clayMid", { tintHex: hex, darkTintHex: hex, lockColor: true, roughness: 0.55, ...more });
function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }
const disc = (r, d) => new THREE.CylinderGeometry(r, r, d, 64).rotateX(Math.PI / 2);

function makeBoard() {
  const c = document.createElement("canvas"); c.width = 1000; c.height = 1240;
  const k = c.getContext("2d"), map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 3.348), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.z = 0.046;
  const group = new THREE.Group();
  group.add(boxPlate({ w: 2.84, h: 3.49, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel);
  const INK = "#26282c", SOFT = "#4a4d52", HOT = "#d9601c", BLUE = "#3c64a8";
  const X0 = 90, X1 = 940;
  return {
    group,
    draw(sim, i, lastI) {
      k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, 1000, 1240);
      k.textBaseline = "middle"; k.textAlign = "left"; k.lineJoin = k.lineCap = "round";
      // Lean against time
      const y = (a) => 330 - Math.max(-60, Math.min(100, a)) * 2.1, x = (n) => X0 + ((X1 - X0) * n) / 2000;
      k.fillStyle = INK; k.font = "700 50px sans-serif"; k.fillText("Lean", 40, 50);
      k.lineWidth = 3; k.font = "600 38px sans-serif";
      for (const [a, t] of [[90, "Lies flat"], [0, "Upright"]]) {
        k.strokeStyle = "#cfccc2"; k.beginPath(); k.moveTo(X0, y(a)); k.lineTo(X1, y(a)); k.stroke();
        k.fillStyle = SOFT; k.textAlign = "right"; k.fillText(t, X1, y(a) - 28); k.textAlign = "left";
      }
      k.strokeStyle = HOT; k.lineWidth = 8; k.beginPath();
      const flat = sim.path.findIndex((a) => Math.abs(a) > 98), end = Math.min(i, flat < 0 ? lastI : flat), sign = flat >= 0 && sim.path[flat] < 0 ? -1 : 1;
      for (let j = 0; j <= end; j += 4) k.lineTo(x(j), y(sign * sim.path[j]));
      k.stroke(); k.fillStyle = HOT; k.beginPath(); k.arc(x(end), y(sign * sim.path[end]), 13, 0, 7); k.fill();
      k.fillStyle = SOFT; k.fillText("Start", X0, 500); k.textAlign = "right"; k.fillText("2 seconds", X1, 500); k.textAlign = "left";
      // Map of shake speed and shake size
      const Y0 = 1130, Y1 = 690, mx = (h) => X0 + ((X1 - X0) * h) / 60, my = (s) => Y0 - ((Y0 - Y1) * s) / 32;
      k.fillStyle = INK; k.font = "700 50px sans-serif"; k.fillText("Shake size and shake rate", 40, 620);
      k.fillStyle = "#f7dcc8"; k.fillRect(X0, Y1, X1 - X0, Y0 - Y1);
      const need = (speedNeeded(sim.leanDeg) * 1000) / (2 * Math.PI);
      k.fillStyle = "#cfdcf0"; k.beginPath(); k.moveTo(X1, Y1);
      for (let h = 60; h > need / 32; h -= 0.5) k.lineTo(mx(h), my(need / h));
      k.lineTo(mx(need / 32), Y1); k.fill();
      k.strokeStyle = BLUE; k.lineWidth = 6; k.beginPath();
      for (let h = 60; h > need / 32; h -= 0.5) k.lineTo(mx(h), my(need / h));
      k.stroke();
      k.font = "700 46px sans-serif"; k.fillStyle = BLUE; k.fillText("Stays up", mx(38), my(24)); k.fillStyle = "#b14a10"; k.fillText("Falls", mx(3), my(3.5));
      k.fillStyle = INK; k.beginPath(); k.arc(mx(sim.hz), my(sim.sizeMm), 20, 0, 7); k.fill();
      k.strokeStyle = "#fff"; k.lineWidth = 5; k.stroke();
      k.fillStyle = SOFT; k.font = "600 38px sans-serif"; k.fillText("Slow", X0, 1180); k.textAlign = "right"; k.fillText("60 shakes a second", X1, 1180);
      k.save(); k.translate(48, (Y0 + Y1) / 2); k.rotate(-Math.PI / 2); k.textAlign = "center"; k.fillText("Bigger shake", 0, 0); k.restore(); k.textAlign = "left";
      map.needsUpdate = true;
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  const fit = () => (canvas.clientWidth < canvas.clientHeight ? 1.25 : 1);
  const frame = tint(0xb9bcc2), dark = tint(0x3a3d44), blue = tint(0x3c64a8), brass = tint(0xd8b25a, { roughness: 0.35 }), red = tint(0xd9601c, { roughness: 0.35 });
  const rig = -1.5;                            // x of the whole machine

  const base = new THREE.Group(); base.position.x = rig;
  base.add(boxPlate({ w: 1.7, h: 0.16, d: 1.3, tone: "clayMid", bevel: 0.03 }));
  base.children[0].position.y = -2.02;
  const back = boxPlate({ w: 1.15, h: 2.2, d: 0.14, tone: "clayLight", bevel: 0.03 }); back.position.set(0, -0.95, -0.42); base.add(back);
  for (const s of [-1, 1]) base.add(mesh(new THREE.BoxGeometry(0.09, 0.62, 0.2), frame, 0.16 * s, -0.3, -0.24));   // guide rails
  stage.registerPart("frame", base, { anchor: [0, -1.72, -0.34], accent: "teal" });

  const wheel = new THREE.Group(); wheel.position.set(rig, WHEEL, -0.26);
  const rim = mesh(disc(0.52, 0.12), blue); addArchitecturalEdges(rim, 40);
  const pin = mesh(disc(0.055, 0.24), brass, 0, 0, 0.14);
  wheel.add(rim, mesh(disc(0.09, 0.16), dark), pin);
  for (let i = 0; i < 3; i++) { const a = (i * 2 * Math.PI) / 3 + 0.5; wheel.add(mesh(disc(0.07, 0.13), dark, 0.36 * Math.cos(a), 0.36 * Math.sin(a), 0.004)); }
  stage.registerPart("motor", wheel, { anchor: [0, -0.46, 0.1], accent: "cobalt" });

  // Slider: a slotted bar on the wheel pin, a stem, and the block that carries the pivot. y = 0 is the pivot.
  const slider = new THREE.Group(); slider.position.x = rig;
  const drop = WHEEL - PIVOT;
  for (const s of [-1, 1]) slider.add(mesh(new THREE.BoxGeometry(1.06, 0.055, 0.08), frame, 0, drop + 0.09 * s, -0.09));
  for (const s of [-1, 1]) slider.add(mesh(new THREE.BoxGeometry(0.07, 0.235, 0.08), frame, 0.53 * s, drop, -0.09));
  slider.add(mesh(new THREE.BoxGeometry(0.13, -drop - 0.1, 0.09), frame, 0, drop / 2 + 0.05, -0.12));
  slider.add(mesh(new THREE.BoxGeometry(0.34, 0.26, 0.22), dark, 0, 0, -0.12), mesh(disc(0.055, FRONT + 0.12), brass, 0, 0, (FRONT + 0.12) / 2 - 0.06));
  stage.registerPart("slider", slider, { anchor: [-0.17, 0, 0], accent: "gold" });

  const rod = new THREE.Group();
  rod.add(mesh(disc(0.1, 0.1), dark), mesh(new THREE.CylinderGeometry(0.034, 0.034, L, 24), frame, 0, L / 2, 0), mesh(new THREE.SphereGeometry(0.19, 48, 32), red, 0, L, 0));
  stage.registerPart("pendulum", rod, { anchor: [-0.19, L, 0], accent: "orange" });

  const board = makeBoard(); board.group.position.set(1.32, -0.02, -0.3);
  stage.registerPart("board", board.group, { anchor: [-0.9, 0.1, 0.05], accent: "cobalt" });

  let key = "", clock = 0, drawn = -1;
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
      if (!sim.path) { stage.render(d); return; }
      const next = `${sim.sizeMm}:${sim.hz}:${sim.leanDeg}`;
      if (next !== key) { key = next; clock = 0; drawn = -1; }
      clock += d;
      const lastI = sim.path.length - 1, endT = sim.fallS ? Math.min(lastI * SAMPLE_S, sim.fallS + AFTER) : lastI * SAMPLE_S;
      if (clock > endT * SLOW + HOLD) { clock = 0; drawn = -1; }
      const t = Math.min(endT, clock / SLOW), at = t / SAMPLE_S, i = Math.min(lastI, Math.floor(at)), j = Math.min(lastI, i + 1);
      const lean = sim.path[i] + (sim.path[j] - sim.path[i]) * (at - i);
      const turn = 2 * Math.PI * sim.hz * t, r = (sim.sizeMm / 1000) * U, up = r * Math.cos(turn);
      wheel.rotation.z = -turn;
      pin.position.set(0, r, 0.14);              // the pin goes round with the wheel, so its height is r cos(turn)
      slider.position.y = PIVOT + up;
      rod.position.set(rig, PIVOT + up, FRONT); rod.rotation.z = lean * RAD;
      const step = Math.floor(i / 8);
      if (step !== drawn) { board.draw(sim, i, lastI); drawn = step; }
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
