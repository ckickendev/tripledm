import * as THREE from "three";
import { boxPlate, createStudioStage, createSurfaceMaterial } from "visualize-engine";
import { pose, YEAR } from "./model.mjs";

/**
 * Seen from above: the Sun in the middle and Venus on its orbit, moving counter-clockwise.
 * A flag stands on the equator of Venus. A gray arrow keeps its direction, so one full spin is done when both match.
 * All angles come from model.mjs. Sizes and distances are not to scale.
 */
const TALL_FIT = 1.12, NARROW_FIT = 1.12;
const CAMERA_PRESETS = {
  hero: { position: [0.5, 0.9, 9], target: [0, 0, 0], zoom: 0.96 },
  close: { position: [-0.7, 0.7, 9], target: [0, 0, 0], zoom: 0.96 },
};
const ORBIT = 1.0, BALL = 0.33, FILM = 16, WAIT = 1, HOLD = 3;   // drawn sizes, and seconds on screen
const ORANGE = "#c2571a", BLUE = "#2f579b", GOLD = "#8a6410";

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

function build(stage) {
  const space = new THREE.Group(), sun = mesh(new THREE.SphereGeometry(0.3, 48, 32), tint(0xf2b134, { roughness: 0.9 })), rays = new THREE.Group();
  sun.castShadow = false;
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, m = mesh(box(0.1, 0.03, 0.03), tint(0xf2b134), 0.4 * Math.cos(a), 0.4 * Math.sin(a), 0); m.rotation.z = a; rays.add(m); }
  const path = mesh(new THREE.TorusGeometry(ORBIT, 0.01, 10, 128), tint(0x8d939c));
  const start = mesh(box(0.2, 0.025, 0.02), tint(0x5d636d), ORBIT, 0, -0.02);
  const venus = new THREE.Group(), light = new THREE.Group(), flag = new THREE.Group(), old = new THREE.Group();
  // Bright half toward the Sun, dark half away from it
  const half = (hex, turn) => { const m = mesh(new THREE.SphereGeometry(BALL, 48, 32, 0, Math.PI).rotateY(Math.PI / 2), tint(hex, { roughness: 0.85 })); m.rotation.z = turn; m.castShadow = m.receiveShadow = false; return m; };
  light.add(half(0xf0cf86, 0), half(0x3b3f4d, Math.PI));
  flag.add(mesh(box(0.27, 0.028, 0.028), tint(0x26282c), BALL + 0.11, 0, 0.02), mesh(box(0.13, 0.12, 0.02), tint(0xe0561f), BALL + 0.17, 0.07, 0.02));
  const gray = tint(0x9aa0a9);
  old.add(mesh(box(0.24, 0.03, 0.022), gray, BALL + 0.08, 0, -0.03), mesh(new THREE.ConeGeometry(0.055, 0.11, 20).rotateZ(-Math.PI / 2), gray, BALL + 0.24, 0, -0.03));
  venus.add(light, old, flag);
  const put = (id, objs, more) => { const g = new THREE.Group(); g.add(...objs); stage.registerPart(id, g, more); return g; };
  const holders = [put("sun", [sun, rays], { anchor: [0, 0.4, 0.2], accent: "orange" }), put("orbit", [path, start], { anchor: [-ORBIT, 0, 0], accent: "teal" }), put("venus", [venus], { anchor: [0, 0, 0.3], accent: "orange" })];
  const sign = makeBoard(2.6, 1080);
  stage.registerPart("board", sign.group, { anchor: [0, -1, 0.05], accent: "orange" });

  let key = "", clock = 0, drawn = -1;
  function paint(sim, day) {
    const { k, text, clear, done } = sign, up = pose(day, sim.exact, sim.way).height >= -1e-9; clear();
    text(`Earth day ${Math.floor(day)}`, 70, 95, 104);
    k.fillStyle = up ? "#f0cf86" : "#3b3f4d"; k.beginPath(); k.arc(112, 222, 40, 0, 7); k.fill();
    text(up ? "Light at the flag" : "Dark at the flag", 180, 224, 78, "#4a4d52", "left", 600);
    const X = 70, W = 1060, row = (name, total, y, color) => {
      const full = day >= total, long = total > sim.film;
      text(name, X, y, 76, color); text(full || long ? `${Math.round(total).toLocaleString("en-US")}` : "", X + W, y, 92, color, "right");
      k.fillStyle = "#e4e1d8"; k.fillRect(X, y + 58, W, 64);
      k.fillStyle = color; k.fillRect(X, y + 58, (W * Math.min(day, total)) / sim.film, 64);
      if (!long) { k.fillStyle = "#26282c"; k.fillRect(X + (W * total) / sim.film - 5, y + 48, 10, 84); }
    };
    row("Sunrise to sunrise", sim.sunrise, 370, ORANGE);
    row("One year", YEAR, 610, BLUE);
    row("One full spin", sim.exact, 850, GOLD);
    text("in Earth days", X + W, 1022, 62, "#6d7178", "right", 600);
    done();
  }

  return {
    layout(t) {
      for (const h of holders) { h.position.set(t ? 0 : -1.5, t ? 1.95 : 0, 0); h.scale.setScalar(t ? 1.16 : 1); }
      sign.group.position.set(t ? 0 : 1.5, t ? -1.75 : 0, -0.1); sign.group.scale.setScalar(t ? 1.42 : 1);
    },
    update(d, sim) {
      if (!sim.film) return;
      const next = `${sim.spin}:${sim.way}`;
      if (next !== key) { key = next; clock = 0; drawn = -1; }
      clock += d; if (clock > WAIT + FILM + HOLD) { clock = 0; drawn = -1; }
      const day = Math.max(0, Math.min(1, (clock - WAIT) / FILM)) * sim.film, p = pose(day, sim.exact, sim.way);
      venus.position.set(ORBIT * Math.cos(p.orbit), ORBIT * Math.sin(p.orbit), 0);
      light.rotation.z = p.sun; flag.rotation.z = p.flag; old.rotation.z = pose(0, sim.exact, sim.way).flag;
      if (Math.floor(day) !== drawn) { paint(sim, day); drawn = Math.floor(day); }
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
