import * as THREE from "three";
import { addArchitecturalEdges, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";

/**
 * A toy woodpecker head on a rail, after the pecking model of Van Wassenbergh et al. (2022).
 * x points at the tree, y is up. The tree is cut open along the plane of the beak.
 * Every movement during the hit comes from model.mjs. The looks of the bird are illustrative.
 */
const U = 0.032;                               // scene units per millimetre
const FACE = 1.05, HEAD_Y = -0.62;             // x of the tree surface, height of the beak
const BEAK = 1.35, GAP = 0.52, R = 0.66;       // beak length, spring gap at rest, head size
const BACK = 16;                               // mm the head starts away from the tree
const REST = 0.5, SWING = 0.45, SLOW = 0.75, HOLD = 1.9, RETURN = 0.7; // seconds; SLOW is seconds per millisecond

const CAMERA_PRESETS = {
  hero: { position: [1.1, 1.7, 9], target: [-0.05, 0.12, 0], zoom: 0.98 },
  close: { position: [1.6, 1.5, 8.8], target: [0.1, 0.05, 0], zoom: 1.08 },
  brain: { position: [-2.2, 1.6, 8.8], target: [-0.15, 0.08, 0], zoom: 1.02 },
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tint = (hex, more = {}) => createSurfaceMaterial("clayMid", { tintHex: hex, darkTintHex: hex, lockColor: true, roughness: 0.6, ...more });
function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }
function ball(x, y, z, r, mat, sx = 1, sy = 1, sz = 1) { const m = mesh(new THREE.SphereGeometry(r, 48, 32), mat, x, y, z); m.scale.set(sx, sy, sz); return m; }

/** Cut face of the tree: grain lines and a ruler for the depth of the hole. */
function woodTexture(w, h) {
  const c = document.createElement("canvas"), px = 420;
  c.width = Math.round(w * px); c.height = Math.round(h * px);
  const k = c.getContext("2d"), map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  k.fillStyle = "#e6c79a"; k.fillRect(0, 0, c.width, c.height);
  for (let i = 1; i < 16; i++) {
    const x = (i / 16) * c.width;
    k.strokeStyle = i % 3 ? "#d8b380" : "#c99d64"; k.lineWidth = i % 3 ? 4 : 7; k.beginPath();
    for (let y = 0; y <= c.height; y += 12) k.lineTo(x + 5 * Math.sin(y / 90 + i * 1.7), y);
    k.stroke();
  }
  return { k, c, px, map };
}

function makeTree() {
  const w = 1.3, h = 2.05, g = new THREE.Group(), T = woodTexture(w, h), { k, c, px, map } = T;
  const rulerY = c.height * 0.74;
  k.fillStyle = "#fbfaf6"; k.fillRect(0, rulerY, 0.66 * px, 0.42 * px);
  k.fillStyle = k.strokeStyle = "#26282c"; k.lineWidth = 6; k.font = `600 ${0.13 * px}px sans-serif`; k.textBaseline = "top";
  for (let mm = 0; mm <= 15; mm += 5) { const x = mm * U * px; k.beginPath(); k.moveTo(x + 3, rulerY); k.lineTo(x + 3, rulerY + 0.12 * px); k.stroke(); }
  k.textAlign = "center"; k.fillText("10", 10 * U * px, rulerY + 0.15 * px); k.textAlign = "left"; k.fillText("mm", 12.6 * U * px, rulerY + 0.15 * px);
  k.fillText("0", 0.02 * px, rulerY + 0.15 * px);
  map.needsUpdate = true;
  const shape = new THREE.Shape(); shape.absellipse(w * 0.5, 0, w * 0.5, 0.75, Math.PI, 2 * Math.PI, false, 0); // half trunk behind the cut
  const trunk = mesh(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 48 }), tint(0x7c5a3c, { roughness: 0.95 }));
  trunk.rotation.x = Math.PI / 2; trunk.position.y = h / 2; trunk.position.z = -0.012;
  addArchitecturalEdges(trunk, 40);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.85 }));
  face.position.set(w / 2, 0, 0); face.receiveShadow = true;
  g.add(trunk, face);
  return g;
}

/** Coil between beak and head. Stiffer springs get thicker wire. */
function makeSpring() {
  const g = new THREE.Group(), steel = tint(0xd9601c, { roughness: 0.35 }), bone = tint(0xeadfca);
  let kind = null, part = null;
  g.userData.set = (stiff, x, len) => {
    if (kind !== stiff) {
      if (part) { part.geometry.dispose(); g.remove(part); }
      kind = stiff;
      if (stiff >= 1000) part = mesh(new THREE.CylinderGeometry(0.27, 0.27, 1, 48).rotateZ(Math.PI / 2).translate(-0.5, 0, 0), bone);
      else {
        const turns = 5, pts = [];
        for (let i = 0; i <= turns * 24; i++) { const a = (i / 24) * 2 * Math.PI; pts.push(V(-i / (turns * 24), 0.23 * Math.cos(a), 0.23 * Math.sin(a))); }
        part = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, 0.022 + 0.012 * Math.log2(stiff / 15), 12), steel);
      }
      g.add(part);
    }
    g.position.x = x; part.scale.x = len;
  };
  return g;
}

function makeBoard() {
  const c = document.createElement("canvas"); c.width = 1700; c.height = 470;
  const k = c.getContext("2d"), map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 1.41), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.z = 0.046;
  const group = new THREE.Group();
  group.add(boxPlate({ w: 5.24, h: 1.55, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel);
  const GRAY = "#7a7f87", HOT = "#d9601c", INK = "#26282c";
  return {
    group,
    draw(sim, i) {
      k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, 1700, 470);
      k.textBaseline = "middle"; k.textAlign = "left"; k.lineJoin = k.lineCap = "round";
      k.font = "700 46px sans-serif"; k.fillStyle = INK;
      k.fillText("Hole", 50, 52); k.fillText("Jolt on the brain", 800, 52);
      // Two holes, drawn as wedges cut into a strip of wood
      const mm = 42, bar = (y, name, depth, color, text) => {
        k.font = "600 38px sans-serif"; k.fillStyle = color; k.fillText(name, 50, y - 4);
        k.fillStyle = "#e6c79a"; k.fillRect(50, y + 28, 640, 82);
        k.fillStyle = color; k.beginPath(); k.moveTo(50, y + 38); k.lineTo(50 + depth * mm, y + 69); k.lineTo(50, y + 100); k.fill();
        k.fillStyle = INK; k.textAlign = "right"; k.fillText(text, 690, y - 4); k.textAlign = "left";
      };
      const now = sim.path[Math.min(i, sim.path.length - 1)], deep = i < 0 ? 0 : Math.max(0, ...sim.path.slice(0, i + 1).map((p) => p[0]));
      bar(128, "Stiff head", sim.refDepth, GRAY, `${sim.refDepth.toFixed(1)} mm`);
      bar(302, "This head", deep, HOT, `${deep.toFixed(1)} mm`);
      // Slowing of the head against time
      const X0 = 800, X1 = 1650, Y0 = 400, Y1 = 110, x = (n) => X0 + ((X1 - X0) * n * sim.sampleMs) / 7, y = (a) => Y0 - ((Y0 - Y1) * Math.max(0, a)) / 2000;
      k.strokeStyle = "#cfccc2"; k.lineWidth = 3; k.beginPath(); k.moveTo(X0, Y1); k.lineTo(X0, Y0); k.lineTo(X1, Y0); k.stroke();
      const line = (path, n, color, w) => { k.strokeStyle = color; k.lineWidth = w; k.beginPath(); for (let j = 0; j <= n; j++) k.lineTo(x(j), y(path[j][2])); k.stroke(); };
      line(sim.refPath, sim.refPath.length - 1, GRAY, 6);
      if (i >= 0) { const n = Math.min(i, sim.path.length - 1); line(sim.path, n, HOT, 9); k.fillStyle = HOT; k.beginPath(); k.arc(x(n), y(now[2]), 13, 0, 7); k.fill(); }
      k.fillStyle = "#4a4d52"; k.font = "600 34px sans-serif"; k.fillText("Beak hits", X0, 436); k.textAlign = "right"; k.fillText("7 thousandths of a second", X1, 436); k.textAlign = "left";
      map.needsUpdate = true;
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  const fit = () => (canvas.clientWidth < canvas.clientHeight ? 1.2 : 1);
  const black = tint(0x3b3f47, { roughness: 0.7 }), red = tint(0xc8352b), ivory = tint(0xe9dcc0, { roughness: 0.4 }), pink = tint(0xe59a9a, { roughness: 0.5 }), bone = tint(0xf1e8d6), ink = tint(0x17181b, { roughness: 0.25 });

  const tree = makeTree(); tree.position.set(FACE, -0.76, 0);
  stage.registerPart("tree", tree, { anchor: [0.95, 0.75, 0.1], accent: "gold" });

  // Beak: a long cone whose tip is at x = 0
  const beak = new THREE.Group();
  beak.add(mesh(new THREE.ConeGeometry(0.235, BEAK, 48).rotateZ(-Math.PI / 2), ivory, -BEAK / 2, 0, 0));
  beak.add(mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.09, 48).rotateZ(Math.PI / 2), black, -BEAK, 0, 0));
  beak.position.y = HEAD_Y;
  stage.registerPart("beak", beak, { anchor: [-0.75, -0.15, 0.1], accent: "gold" });

  const spring = makeSpring(); spring.position.y = HEAD_Y;
  stage.registerPart("spring", spring, { anchor: [-0.24, -0.26, 0.1], accent: "orange" });

  // Head: x = 0 is the front of the skull
  const head = new THREE.Group(); head.position.y = HEAD_Y;
  head.add(ball(-R * 1.12, 0.12, 0, R, black, 1.16, 0.95, 0.86));
  head.add(mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.1, 48).rotateZ(Math.PI / 2), black, -0.03, 0, 0));
  const crest = mesh(new THREE.SphereGeometry(R * 1.02, 48, 24, 0, Math.PI * 2, 0, 0.82), red, -R * 1.2, 0.14, 0); crest.scale.set(1.16, 0.98, 0.86); crest.rotation.z = 0.12;
  const tuft = mesh(new THREE.ConeGeometry(0.2, 0.55, 32), red, -R * 2.12, 0.55, 0); tuft.rotation.z = 1.15;
  head.add(crest, tuft, ball(-0.36, 0.2, 0.44, 0.1, bone, 1, 1, 0.6), ball(-0.35, 0.2, 0.5, 0.05, ink, 1, 1, 0.6));
  stage.registerPart("head", head, { anchor: [-0.36, 0.2, 0.5], accent: "cobalt" });

  // Window in the side of the head with the brain behind it
  const brain = new THREE.Group(); brain.position.y = HEAD_Y;
  brain.add(mesh(new THREE.TorusGeometry(0.29, 0.045, 20, 64), bone, -0.95, 0.12, 0.52), ball(-0.95, 0.12, 0.46, 0.26, pink, 1, 1, 0.55));
  for (const s of [-1, 0, 1]) { const m = mesh(new THREE.TorusGeometry(0.13 + 0.03 * Math.abs(s), 0.014, 10, 32, 2.2), tint(0xc46f74), -0.95 + 0.1 * s, 0.06 + 0.04 * s, 0.592); m.rotation.z = 0.5 + s * 0.4; brain.add(m); }
  stage.registerPart("brain", brain, { anchor: [-0.95, -0.02, 0.6], accent: "red" });

  // Carriage on a rail, and the push of the neck
  const rail = new THREE.Group();
  rail.add(boxPlate({ w: 2.9, h: 0.12, d: 0.5, tone: "graphite", bevel: 0.02 })); rail.position.set(-1.2, -1.72, 0);
  stage.registerPart("rail", rail, { anchor: [-1.4, 0.06, 0.25], accent: "teal" });
  const cart = new THREE.Group(); cart.position.y = HEAD_Y;
  cart.add(strut({ from: [-0.8, -1.0, 0], to: [-0.8, -0.35, 0], r: 0.13, tone: "clayMid", segments: 32 }), mesh(new THREE.BoxGeometry(0.62, 0.14, 0.44), tint(0x9aa0a8), -0.8, -0.98, 0));
  const arrow = new THREE.Group(), blue = tint(0x3c64a8);
  arrow.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 28).rotateZ(Math.PI / 2).translate(-0.5, 0, 0), blue), mesh(new THREE.ConeGeometry(0.17, 0.3, 32).rotateZ(-Math.PI / 2).translate(0.13, 0, 0), blue));
  arrow.position.set(-1.84, -0.1, 0); cart.add(arrow);
  stage.registerPart("push", cart, { anchor: [-2.05, -0.2, 0], accent: "cobalt" });

  const board = makeBoard(); board.group.position.set(-0.2, 1.3, -0.95);
  stage.registerPart("board", board.group, { anchor: [0.6, -0.7, 0.05], accent: "orange" });

  let key = "", clock = 0, drawn = null;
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
      const next = `${sim.stiff}:${sim.sameHole}`;
      if (next !== key) { key = next; clock = 0; drawn = null; }
      clock += d;
      const last = sim.path.length - 1, hit = last * sim.sampleMs * SLOW, t0 = REST + SWING;
      if (clock > t0 + hit + HOLD + RETURN) { clock = 0; drawn = null; }

      let i = -1, tip, skull;                      // millimetres past the tree surface
      if (clock < t0) { const s = Math.max(0, (clock - REST) / SWING); tip = skull = -BACK * (1 - s * s); }
      else {
        const f = Math.min(last, (clock - t0) / SLOW / sim.sampleMs); i = Math.floor(f);
        const a = sim.path[i], b = sim.path[Math.min(last, i + 1)];
        tip = a[0] + (b[0] - a[0]) * (f - i); skull = a[1] + (b[1] - a[1]) * (f - i);
        const back = (clock - t0 - hit - HOLD) / RETURN;
        if (back > 0) { const s = back * back * (3 - 2 * back); tip += (-BACK - tip) * s; skull += (-BACK - skull) * s; }
      }
      const beakX = FACE + tip * U, skullX = FACE + skull * U - BEAK - GAP;
      beak.position.x = beakX;
      spring.userData.set(sim.stiff, beakX - BEAK, Math.max(0.1, beakX - BEAK - skullX));
      head.position.x = brain.position.x = cart.position.x = skullX;
      arrow.children[0].scale.x = 0.34 * sim.energyPct / 100;
      if (i !== drawn) { board.draw(sim, i); drawn = i; }
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
