import * as THREE from "three";
import { addArchitecturalEdges, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";
import { FALL_M, FALL_S, pose } from "./model.mjs";

/**
 * A toy cat in two halves on one long axis, after the model of Essén and Nordmark (2018).
 * x runs from tail to head, y is up. The view falls with the cat, so the ground comes up.
 * Angles, leg timing and drop height come from model.mjs. The cat's looks and size are illustrative.
 */
const RAD = Math.PI / 180, S = 5.6;            // S: scene units per metre
const CAT_Y = -0.42, FOOT = 1.2, FOLD = 0.5;   // drawn foot distance with legs out and fully in
const SLOW = 7, START = 0.9, HOLD = 1.6;       // seconds on screen for the fall, before it and after it
const ORANGE = 0xe8894a, BLUE = 0x6f93c9;

const CAMERA_PRESETS = {
  hero: { position: [4.2, 1.9, 8.4], target: [0, 0.12, 0], zoom: 0.92 },
  close: { position: [3.4, 1.2, 8.6], target: [0, -0.28, 0], zoom: 1.12 },
  nose: { position: [8.2, 1.5, 4.4], target: [0, 0.05, 0], zoom: 0.95 },
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tint = (hex, more = {}) => createSurfaceMaterial("clayMid", { tintHex: hex, darkTintHex: hex, lockColor: true, roughness: 0.62, ...more });
function mesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; }
function ball(x, y, z, r, mat, sx = 1, sy = 1, sz = 1) { const m = mesh(new THREE.SphereGeometry(r, 40, 28), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; }
const UP = V(0, 1, 0);

/** A bone whose ends can move every frame. */
function bone(ra, rb, mat) {
  const m = mesh(new THREE.CylinderGeometry(rb, ra, 1, 22), mat);
  m.userData.set = (a, b) => { const d = b.clone().sub(a), L = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(UP, d.normalize()); };
  return m;
}

/** Four-part leg: hip, knee, ankle, paw. bend = +1 puts the knee forward. */
function makeLeg(x, z, bend, mat, pawMat) {
  const g = new THREE.Group(), L1 = 0.5, L2 = 0.52;
  const up = bone(0.15, 0.105, mat), low = bone(0.1, 0.075, mat), knee = ball(0, 0, 0, 0.108, mat);
  const paw = ball(0, 0, 0, 0.125, pawMat, 1.35, 0.72, 1), hip = ball(x, -0.18, z, 0.19, mat);
  g.add(up, low, knee, paw, hip);
  g.userData.set = (foot) => {
    const h = V(x, -0.18, z), f = V(x, -foot + 0.07, z * 1.02), d = Math.min(f.distanceTo(h), L1 + L2 - 0.002);
    const k = (L1 * L1 - L2 * L2 + d * d) / (2 * d), s = Math.sqrt(Math.max(0, L1 * L1 - k * k));
    const n = V(x + bend * s, h.y - k, z);
    up.userData.set(h, n); low.userData.set(n, f); knee.position.copy(n); paw.position.set(f.x + 0.05, f.y, f.z);
  };
  return g;
}

/** Curved arrow around the long axis. Its length shows how fast that half turns. */
function makeSpinArrow(hex) {
  const g = new THREE.Group(), mat = tint(hex, { roughness: 0.4 });
  let now = "";
  g.userData.set = (rate, face) => {
    const size = Math.min(1, Math.abs(rate));
    g.visible = size > 0.02;
    const sweep = 0.22 + 2.1 * Math.round(size * 20) / 20, key = sweep + ":" + Math.sign(rate);
    if (g.visible && key !== now) {
      now = key;
      for (const c of [...g.children]) { c.geometry.dispose(); g.remove(c); }
      const R = 0.98, dir = Math.sign(rate), pts = [];
      for (let i = 0; i <= 30; i++) { const a = (i / 30 - 0.5) * sweep * dir; pts.push(V(0, R * Math.cos(a), -R * Math.sin(a))); }
      g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.045, 12), mat));
      const tip = mesh(new THREE.ConeGeometry(0.13, 0.27, 24), mat), e = pts[30], d = e.clone().sub(pts[29]).normalize();
      tip.position.copy(e).addScaledVector(d, 0.1); tip.quaternion.setFromUnitVectors(UP, d);
      g.add(tip);
    }
    g.rotation.x = face;
  };
  return g;
}

function makeBoard() {
  const c = document.createElement("canvas");
  c.width = 1400; c.height = 430;
  const k = c.getContext("2d"), map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const X0 = 300, X1 = 1350, Y0 = 230, Y1 = 56, x = (p) => X0 + (X1 - X0) * p, y = (a) => Y0 + ((Y1 - Y0) * a) / 180;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 1.32), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.z = 0.046;
  const group = new THREE.Group();
  group.add(boxPlate({ w: 4.44, h: 1.46, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel);
  return {
    group,
    draw(sim, p) {
      k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, 1400, 430);
      k.textBaseline = "middle"; k.font = "600 42px sans-serif"; k.textAlign = "right"; k.lineWidth = 3;
      for (const [a, t] of [[180, "Feet down"], [90, "On its side"], [0, "Feet up"]]) {
        k.strokeStyle = "#cfccc2"; k.beginPath(); k.moveTo(X0, y(a)); k.lineTo(X1, y(a)); k.stroke();
        k.fillStyle = "#4a4d52"; k.fillText(t, X0 - 18, y(a));
      }
      k.font = "600 38px sans-serif"; k.textAlign = "left";
      k.fillStyle = "#c2571a"; k.fillText("Front half", X0, 396);
      k.fillStyle = "#3c64a8"; k.fillText("Back half", X0 + 230, 396);
      k.fillStyle = "#4a4d52"; k.textAlign = "right"; k.fillText("One fall, in slow motion", X1, 396);
      const N = 160, n = Math.round(p * N);
      for (const [part, color] of [["rear", "#3c64a8"], ["front", "#d9601c"]]) {
        k.strokeStyle = k.fillStyle = color; k.lineWidth = 9; k.lineJoin = k.lineCap = "round"; k.beginPath();
        let a = 0;
        for (let i = 0; i <= n; i++) { a = pose(i / N, sim)[part]; k[i ? "lineTo" : "moveTo"](x(i / N), y(a)); }
        k.stroke(); k.beginPath(); k.arc(x(n / N), y(a), 13, 0, 7); k.fill();
      }
      map.needsUpdate = true;
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  // An upright phone screen has spare height, so the narrow scene can be shown larger there.
  const fit = () => (canvas.clientWidth < canvas.clientHeight ? 1.5 : 1);
  const half = (id, anchor, accent) => {
    const root = new THREE.Group(), spin = new THREE.Group();
    root.position.y = CAT_Y; root.add(spin);
    stage.registerPart(id, root, { anchor, accent });
    return spin;
  };
  const coatF = tint(ORANGE), coatB = tint(BLUE), pale = tint(0xf6e7d6), ink = tint(0x2c2e33, { roughness: 0.3 }), pink = tint(0xd98a86);

  // Front half: chest, neck, head, front legs
  const front = half("front", [0.85, -0.42, 0.25], "orange");
  front.add(ball(0.72, 0, 0, 0.5, coatF, 1.12, 0.96, 0.92));
  const neck = bone(0.33, 0.27, coatF); neck.userData.set(V(1.0, 0.1, 0), V(1.45, 0.34, 0));
  const head = new THREE.Group(); head.position.set(1.58, 0.42, 0);
  head.add(ball(0, 0, 0, 0.36, coatF, 1, 0.94, 1.08), ball(0.27, -0.1, 0, 0.17, pale, 0.9, 0.75, 1.2), ball(0.42, -0.04, 0, 0.045, pink, 1, 0.8, 1.3));
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.15, 0.3, 28), coatF); ear.position.set(-0.03, 0.36, 0.2 * s); ear.rotation.x = 0.28 * s;
    const inner = mesh(new THREE.ConeGeometry(0.09, 0.2, 24), pink); inner.position.set(0.045, 0.35, 0.2 * s); inner.rotation.x = 0.28 * s;
    head.add(ear, inner, ball(0.3, 0.07, 0.15 * s, 0.062, ink, 0.6, 1.15, 0.9));
    for (const a of [-0.1, 0.06]) head.add(strut({ from: [0.33, -0.09, 0.14 * s], to: [0.36, -0.09 + a, 0.52 * s], r: 0.008, tone: "graphite", segments: 8 }));
  }
  const legsF = [-1, 1].map((s) => makeLeg(0.86, 0.23 * s, -1, coatF, pale));
  front.add(neck, head, ...legsF);

  // Back half: hips, tail, back legs
  const rear = half("rear", [-0.8, 0.55, 0.2], "cobalt");
  rear.add(ball(-0.74, 0, 0, 0.5, coatB, 1.15, 0.96, 0.94));
  const tail = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-1.2, 0.12, 0), V(-1.5, 0.3, 0), V(-1.72, 0.62, 0), V(-1.7, 0.95, 0)]), 40, 0.085, 16), coatB);
  const legsB = [-1, 1].map((s) => makeLeg(-0.86, 0.25 * s, 1, coatB, pale));
  rear.add(tail, ball(-1.7, 0.95, 0, 0.085, coatB), ...legsB);

  // Waist: a stack of rings. A light mark on each ring makes the twist visible.
  const waist = new THREE.Group(), rings = [], N = 9, ca = new THREE.Color(BLUE), cb = new THREE.Color(ORANGE);
  waist.position.y = CAT_Y;
  for (let i = 0; i < N; i++) {
    const f = (i + 0.5) / N, g = new THREE.Group(), r = 0.4 - 0.05 * Math.sin(Math.PI * f);
    const disc = mesh(new THREE.CylinderGeometry(r, r, 0.076, 48), tint(ca.clone().lerp(cb, f).getHex()));
    disc.rotation.z = Math.PI / 2; addArchitecturalEdges(disc, 40);
    const mark = mesh(new THREE.BoxGeometry(0.078, 0.07, 0.13), pale); mark.position.y = r;
    g.add(disc, mark); g.position.x = -0.37 + 0.74 * f;
    rings.push([g, f]); waist.add(g);
  }
  stage.registerPart("waist", waist, { anchor: [0, -0.4, 0.1], accent: "gold" });

  const arrows = new THREE.Group(), arrowF = makeSpinArrow(0xd9601c), arrowB = makeSpinArrow(0x3c64a8);
  arrows.position.y = CAT_Y; arrowF.position.x = 0.36; arrowB.position.x = -0.36;
  arrows.add(arrowF, arrowB);
  stage.registerPart("arrows", arrows, { anchor: [0.36, 0.98, 0], accent: "orange" });

  // Ground cushion and height ruler, both seen from the falling cat
  const pad = new THREE.Group();
  const cushion = mesh(new THREE.CylinderGeometry(1.75, 1.82, 0.26, 96), createSurfaceMaterial("clayLight", { roughness: 0.9 }));
  addArchitecturalEdges(cushion, 40); cushion.position.y = -0.13; pad.add(cushion);
  stage.registerPart("pad", pad, { anchor: [1.2, 0, 1.2], accent: "teal" });

  const ruler = new THREE.Group(), marks = new THREE.Group(), TOP = 1.02, LOW = -2.3;
  ruler.position.set(-2.3, 0, -0.5);
  ruler.add(boxPlate({ w: 0.16, h: TOP - LOW, d: 0.06, tone: "clayMid", bevel: 0.02 }), marks);
  ruler.children[0].position.y = (TOP + LOW) / 2;
  for (let i = 0; i <= 15; i++) {
    const big = i % 5 === 0, t = mesh(new THREE.BoxGeometry(big ? 0.36 : 0.24, 0.035, 0.09), big ? ink : createSurfaceMaterial("graphite"));
    t.userData.down = i * 0.1 * S; marks.add(t);
  }
  stage.registerPart("ruler", ruler, { anchor: [0, -2.2, 0.05], accent: "cobalt" });

  const board = makeBoard();
  board.group.position.set(-0.05, 1.86, -0.75);
  board.group.rotation.y = 0.3;
  stage.registerPart("board", board.group, { anchor: [2.2, 0.1, 0.05], accent: "orange" });

  // Lowest point of a half that has turned by a degrees, below the long axis
  const reach = (a, foot) => Math.max(0.5, -Math.cos(a * RAD) * foot, Math.cos(a * RAD) * 0.92);
  let key = "", clock = -START, drawn = -1;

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
      const next = `${sim.takeTurns}:${sim.tuckPct}:${sim.twistDeg}`;
      if (next !== key) { key = next; clock = -START; drawn = -1; }
      clock += d;
      if (clock > SLOW + HOLD) { clock = -START; drawn = -1; }
      const p = Math.max(0, Math.min(1, clock / SLOW)), s = pose(p, sim);

      front.rotation.x = Math.PI - s.front * RAD;
      rear.rotation.x = Math.PI - s.rear * RAD;
      for (const [g, f] of rings) g.rotation.x = Math.PI - (s.rear + (s.front - s.rear) * f) * RAD;
      const foot = (r) => FOLD + (FOOT - FOLD) * r;
      for (const l of legsF) l.userData.set(foot(s.r1));
      for (const l of legsB) l.userData.set(foot(s.r2));
      const top = 1.8 * 180 / 0.26;           // fastest possible turn, sets the longest arrow
      arrowF.userData.set(s.wf / top, 0.35); arrowB.userData.set(s.wb / top, 0.35);

      const time = p * FALL_S, fallen = 0.5 * 9.81 * time * time;
      const end = pose(1, sim), stop = CAT_Y - Math.max(reach(end.front, FOOT), reach(end.rear, FOOT));
      pad.position.y = stop - (FALL_M - fallen) * S;
      pad.userData.hiddenBySim = pad.position.y < -3.4;
      pad.visible = !pad.userData.hiddenBySim;
      for (const t of marks.children) {
        t.position.set(0, CAT_Y + fallen * S - t.userData.down, 0.02);
        t.visible = t.position.y < TOP - 0.03 && t.position.y > LOW + 0.03;
      }
      const f = Math.round(p * 160);
      if (f !== drawn) { board.draw(sim, p); drawn = f; }
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
