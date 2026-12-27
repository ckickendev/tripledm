import * as THREE from "three";
import { boxPlate, createStudioStage, createSurfaceMaterial } from "visualize-engine";
import { DICE, NAMES } from "./model.mjs";

/**
 * Four dice in a ring. Each arrow points from a die to the one that it beats.
 * In the middle your die and my die are rolled. Every shown throw comes from the list in model.mjs.
 */
const TALL_FIT = 1.12, NARROW_FIT = 1.12;
const CAMERA_PRESETS = {
  hero: { position: [1.4, 1.5, 9], target: [0, 0, 0], zoom: 0.96 },
  close: { position: [-1.6, 1.3, 9], target: [0, 0, 0], zoom: 0.96 },
};
const RING = 1.25, THROW = 0.95, SPIN = 0.5, SHOWN = 10, HOLD = 2.6;   // drawn ring, and seconds on screen
const PAINT = { red: ["#c9402f", "#fff"], blue: ["#3a68b5", "#fff"], green: ["#2f8a5c", "#fff"], gold: ["#e6b43c", "#26282c"] };
const TURN = [[0, -Math.PI / 2], [0, Math.PI / 2], [Math.PI / 2, 0], [-Math.PI / 2, 0], [0, 0], [0, Math.PI]]; // turns face i of the box to the front

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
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

function faceTexture(n, [paper, ink]) {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const k = c.getContext("2d"), map = new THREE.CanvasTexture(c);
  k.fillStyle = paper; k.fillRect(0, 0, 256, 256); k.strokeStyle = "rgba(255,255,255,.35)"; k.lineWidth = 10; k.strokeRect(8, 8, 240, 240);
  k.fillStyle = ink; k.font = "800 190px sans-serif"; k.textAlign = "center"; k.textBaseline = "middle"; k.fillText(String(n), 128, 134);
  if (n === 6) k.fillRect(76, 216, 104, 12);       // a line under the 6, so that it is not read as a 9
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.45 });
}
const faceTurn = (i) => new THREE.Quaternion().setFromEuler(new THREE.Euler(TURN[i][0], TURN[i][1], 0));

function build(stage) {
  const table = new THREE.Group(), skins = {}, ringAt = {}, shape = box(1, 1, 1);
  for (const n of NAMES) skins[n] = DICE[n].faces.map((f) => faceTexture(f, PAINT[n]));
  const die = (n, size) => { const m = mesh(shape, skins[n]); m.scale.setScalar(size); return m; };

  // The ring: red on top, then clockwise. Each die beats the next one.
  const ring = new THREE.Group(), arrows = new THREE.Group(), dark = tint(0x4a4d55), halo = mesh(new THREE.TorusGeometry(0.44, 0.045, 16, 4).rotateZ(Math.PI / 4), tint(0x8d939c)), halo2 = halo.clone();
  NAMES.forEach((n, i) => {
    const a = (i * Math.PI) / 2, d = die(n, 0.5), p = V(RING * Math.sin(a), RING * Math.cos(a), 0);
    ringAt[n] = p; d.position.copy(p); d.quaternion.copy(faceTurn(4)); d.rotation.y = -0.25; d.rotation.x = 0.2; ring.add(d);
    const pts = []; for (let j = 0; j <= 16; j++) { const b = a + 0.36 + (0.72 * j) / 16; pts.push(V(RING * Math.sin(b), RING * Math.cos(b), -0.05)); }
    const end = pts[16], dir = end.clone().sub(pts[15]).normalize(), tip = mesh(new THREE.ConeGeometry(0.105, 0.24, 28), dark);
    tip.position.copy(end).addScaledVector(dir, 0.08); tip.quaternion.setFromUnitVectors(UP, dir);
    arrows.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.032, 12), dark), tip);
  });
  const holdRing = new THREE.Group(), holdArrows = new THREE.Group(); holdRing.add(ring, halo, halo2); holdArrows.add(arrows);
  stage.registerPart("ring", holdRing, { anchor: [0, 1.6, 0.3], accent: "cobalt" });
  stage.registerPart("arrows", holdArrows, { anchor: [0.95, 0.95, 0], accent: "orange" });

  // Rolling pair in the middle
  const pair = new THREE.Group(), yours = {}, mine = {};
  for (const n of NAMES) { yours[n] = die(n, 0.56); mine[n] = die(n, 0.56); yours[n].position.x = -0.42; mine[n].position.x = 0.42; pair.add(yours[n], mine[n]); }
  const tag = (s, x) => {
    const c = document.createElement("canvas"); c.width = 320; c.height = 120; const k = c.getContext("2d");
    k.fillStyle = "#26282c"; k.fillRect(0, 0, 320, 120); k.fillStyle = "#fff"; k.font = "700 84px sans-serif"; k.textAlign = "center"; k.textBaseline = "middle"; k.fillText(s, 160, 66);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2325), new THREE.MeshBasicMaterial({ map, toneMapped: false })); m.position.set(x, -0.52, 0.1); return m;
  };
  pair.add(tag("You", -0.42), tag("Me", 0.42));
  stage.registerPart("pair", pair, { anchor: [0, 0.35, 0.3], accent: "orange" });
  const board = makeBoard(2.6, 1080);
  stage.registerPart("board", board.group, { anchor: [0, -1, 0.05], accent: "orange" });

  let key = "", clock = 0, drawn = -2;
  const dark2 = { red: "#b83526", blue: "#2f579b", green: "#23734b", gold: "#8a6410" };
  function sign(sim, n) {
    const { k, text, clear, done } = board; clear();
    const row = (who, name, y) => {
      text(`${who}: ${DICE[name].label}`, 70, y, 84, dark2[name]);
      DICE[name].faces.forEach((f, i) => { k.fillStyle = PAINT[name][0]; k.fillRect(70 + i * 178, y + 62, 158, 128); text(String(f), 149 + i * 178, y + 130, 100, PAINT[name][1], "center"); });
    };
    row("You", sim.yours, 85); row("Me", sim.mine, 375);
    const won = n ? sim.list[n - 1][2] : 0;
    text(`I win ${won} of ${n}`, 70, 700, 120);
    const w = 1060, part = n ? won / n : 0;
    k.fillStyle = PAINT[sim.yours][0]; k.fillRect(70, 795, w, 90); k.fillStyle = PAINT[sim.mine][0]; k.fillRect(70, 795, w * part, 90);
    k.fillStyle = "#26282c"; k.fillRect(70 + (w * sim.exact) / 36 - 5, 775, 10, 130);
    text(`Exact chance: ${sim.exact} of 36`, 70, 985, 84, "#4a4d52");
    done();
  }

  return {
    layout(t) {
      const x = t ? 0 : -1.5, y = t ? 1.95 : 0, s = t ? 1.02 : 1;
      for (const g of [holdRing, holdArrows, pair]) { g.position.set(x, y, g === pair ? 0.1 : 0); g.scale.setScalar(s); }
      board.group.position.set(t ? 0 : 1.55, t ? -1.85 : 0, -0.1); board.group.scale.setScalar(t ? 1.45 : 1);
    },
    update(d, sim) {
      if (!sim.list) return;
      const next = `${sim.yours}:${sim.rolls}:${sim.game}`;
      if (next !== key) { key = next; clock = 0; drawn = -2; halo.position.copy(ringAt[sim.yours]); halo2.position.copy(ringAt[sim.mine]); }
      clock += d;
      if (clock > SHOWN * THROW + HOLD) { clock = 0; drawn = -2; }
      // Ten throws are shown. With more rolls, each shown throw is the last of a batch.
      const shown = Math.min(SHOWN - 1, Math.floor(clock / THROW)), batch = sim.rolls / SHOWN, roll = sim.list[(shown + 1) * batch - 1];
      const f = Math.min(1, Math.max(0, clock - shown * THROW) / SPIN), left = 1 - f, still = left * left * 9;
      for (const n of NAMES) for (const [set, who, i, k] of [[yours, sim.yours, roll[0], 1], [mine, sim.mine, roll[1], -1]]) {
        const m = set[n]; m.visible = n === who; m.userData.hiddenBySim = n !== who;
        if (n !== who) continue;
        m.quaternion.setFromEuler(new THREE.Euler(0.12 + still, -0.12 * k + still * 0.8 * k, still * 0.3)).multiply(faceTurn(i));
        m.position.y = 0.1 + Math.sin(Math.PI * f) * 0.3;
      }
      const n = f >= 1 ? (shown + 1) * batch : shown * batch;
      if (n !== drawn) { sign(sim, n); drawn = n; }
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
