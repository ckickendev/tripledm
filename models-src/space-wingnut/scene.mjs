import * as THREE from "three";
import { addArchitecturalEdges, baseMount, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";
import { BALANCE, HZ, NUT, SECONDS, spin, VARIANTS } from "./model.mjs";

/**
 * The nut has exactly the outline used in model.mjs, with a small bevel. Its attitude comes from the model.
 * The bolt, the wall plate, the arrows and the painted mark are drawing choices.
 */
const S = 0.05, GY = -2.3, MID = new THREE.Vector3(0.75, 0.2, 0);
const COL = { still: 0x2f6fd6, own: 0xe0641f, long: 0x0d9488, flat: 0x8a4fc7 };
const LOCK = (hex) => ({ tintHex: hex, lockColor: true });

const CAMERA_PRESETS = {
  hero: { position: [4.4, 2.2, 9.4], target: [-0.6, -0.15, 0], zoom: 0.86 },
  close: { position: [4.2, 2.4, 8.6], target: [0.75, 0.0, 0], zoom: 1.02 },
};

const add = (g, ...items) => { for (const it of items) g.add(it); return g; };
function mesh(geo, mat, edges = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  if (edges) addArchitecturalEdges(m, edges);
  return m;
}
/** Arrow from the origin along +Y. */
function arrow(length, r, hex) {
  const mat = createSurfaceMaterial("clayDark", LOCK(hex)), g = new THREE.Group();
  const rod = mesh(new THREE.CylinderGeometry(r, r, length - 6 * r, 24), mat), tip = mesh(new THREE.ConeGeometry(r * 2.8, 6 * r, 32), mat);
  rod.position.y = (length - 6 * r) / 2; tip.position.y = length - 3 * r;
  return add(g, rod, tip);
}

/** Drawn in the frame of model.mjs: x along the wings, y through them, z along the hole. */
function makeNut() {
  const g = new THREE.Group(), { rOuter, rInner, height } = NUT.hub;
  const metal = createSurfaceMaterial("clayMid", { roughness: 0.28, metalness: 0.75, clearcoat: 0.3 });
  const b = 0.8; // bevel, mm
  const ring = new THREE.LatheGeometry([
    [rInner + b, 0], [rOuter - b, 0], [rOuter, b], [rOuter, height - b], [rOuter - b, height], [rInner + b, height], [rInner, height - b], [rInner, b], [rInner + b, 0],
  ].map(([r, y]) => new THREE.Vector2(r * S, y * S)), 72).rotateX(Math.PI / 2);
  g.add(mesh(ring, metal, 40));
  for (let i = 0; i < 6; i++) { // screw thread inside the hole
    const t = mesh(new THREE.TorusGeometry(rInner * S, 0.014, 8, 48), createSurfaceMaterial("graphite", { metalness: 0.6 }));
    t.position.z = (1.6 + i * 1.4) * S;
    g.add(t);
  }
  for (const side of [1, -1]) {
    const pts = NUT.wing.map(([x, z]) => new THREE.Vector2(side * x * S, z * S));
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y, 0)), true, "catmullrom", 0.35).getPoints(90);
    const shape = new THREE.Shape(curve.map((p) => new THREE.Vector2(p.x, p.y)));
    const t = NUT.thick * S;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t - 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: 4 });
    geo.translate(0, 0, -(t - 0.06) / 2).rotateX(Math.PI / 2); // outline up along z, thickness along y
    g.add(mesh(geo, metal, 40));
  }
  // Painted ring: shows which end is the front
  const paint = mesh(new THREE.TorusGeometry((rOuter - 1.6) * S, 0.035, 14, 64), createSurfaceMaterial("clayDark", LOCK(COL.own)));
  paint.position.z = height * S;
  g.add(paint);
  g.position.z = -BALANCE * S;
  return g;
}

function makeBoard() {
  const c = document.createElement("canvas");
  c.width = 1160; c.height = 720;
  const k = c.getContext("2d"), map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const X0 = 236, X1 = 1110, Y0 = 560, Y1 = 90;
  const x = (t) => X0 + ((X1 - X0) * t) / SECONDS, y = (d) => Y0 - ((Y0 - Y1) * d) / 180;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.8), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.z = 0.046;
  return {
    group: add(new THREE.Group(), boxPlate({ w: 3.04, h: 1.94, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel),
    draw(angle, n) {
      k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, 1160, 720);
      k.strokeStyle = "#d4d1c7"; k.fillStyle = "#4a4d52"; k.lineWidth = 2; k.textBaseline = "middle"; k.font = "600 40px sans-serif";
      k.textAlign = "right";
      for (const [d, label] of [[0, "as at start"], [90, "sideways"], [180, "flipped"]]) {
        k.beginPath(); k.moveTo(X0, y(d)); k.lineTo(X1, y(d)); k.stroke();
        k.fillText(label, X0 - 18, y(d));
      }
      k.textAlign = "center";
      for (const t of [0, 5, 10, 15, 20]) k.fillText(`${t} s`, x(t), Y0 + 50);
      k.fillText("Which way the orange arrow points", (X0 + X1) / 2 - 60, 672);
      k.strokeStyle = k.fillStyle = "#d9601c"; k.lineWidth = 8; k.lineJoin = k.lineCap = "round"; k.beginPath();
      for (let i = 0; i <= n; i++) k[i ? "lineTo" : "moveTo"](x(i / HZ), y(angle[i]));
      k.stroke();
      k.beginPath(); k.arc(x(n / HZ), y(angle[n]), 13, 0, 7); k.fill();
      map.needsUpdate = true;
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  stage.root.add(baseMount({ y: GY - 0.17, radius: 2.7 }));

  // Wall plate with the bolt that the nut has just left
  const wall = new THREE.Group(), plate = mesh(new THREE.CylinderGeometry(1.35, 1.42, 0.16, 96), createSurfaceMaterial("clayLight"), 30);
  plate.position.set(MID.x, GY - 0.08, 0);
  const bolt = mesh(new THREE.CylinderGeometry(4.7 * S, 4.7 * S, 0.5, 48), createSurfaceMaterial("graphite", { metalness: 0.6, roughness: 0.4 }), 30);
  bolt.position.set(MID.x, GY + 0.25, 0);
  add(wall, plate, bolt);
  for (let i = 0; i < 7; i++) {
    const t = mesh(new THREE.TorusGeometry(4.7 * S, 0.014, 8, 56), createSurfaceMaterial("clayDark", { metalness: 0.6 }));
    t.rotation.x = Math.PI / 2; t.position.set(MID.x, GY + 0.07 + i * 0.065, 0);
    wall.add(t);
  }
  stage.registerPart("wall", wall, { anchor: [MID.x + 0.24, GY + 0.36, 0.05], accent: "gold" });

  const pose = (obj) => { const g = new THREE.Group(); g.position.copy(MID); g.add(obj); return g; };
  const turning = [];
  const nutPart = pose(makeNut());
  turning.push(nutPart);
  stage.registerPart("nut", nutPart, { anchor: [0, 0, 0], accent: "gold" });

  // The orange arrow belongs to the nut and marks the axis it was spun about.
  const ownPart = new THREE.Group(), own = arrow(1.75, 0.038, COL.own);
  ownPart.position.copy(MID);
  ownPart.add(own);
  turning.push(ownPart);
  const tip = new THREE.Group(), stillTip = new THREE.Group();
  stage.registerPart("own", ownPart, { anchor: [0, 0, 0], accent: "orange" });
  stage.registerPart("tip", tip, { anchor: [0, 0, 0.02], accent: "orange" });
  const UP = new THREE.Vector3(0, 1, 0), AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

  // The blue arrow is the total spin. It never moves, so it stands beside the nut.
  const still = arrow(2.6, 0.042, COL.still);
  still.position.set(MID.x + 1.95, MID.y - 1.3, 0);
  stage.registerPart("still", add(stillTip, still), { anchor: [MID.x + 1.95, MID.y - 1.3, 0.03], accent: "cobalt" });

  // Three axes, for the step that explains them
  const axes = new THREE.Group();
  axes.position.copy(MID);
  for (const [i, hex, len] of [[0, COL.long, 1.85], [1, COL.flat, 1.5]]) for (const s of [1, -1]) {
    const a = arrow(len, 0.03, hex);
    a.quaternion.setFromUnitVectors(UP, AXES[i].clone().multiplyScalar(s));
    axes.add(a);
  }
  const back = arrow(1.75, 0.03, COL.own);
  back.quaternion.setFromUnitVectors(UP, AXES[2].clone().negate());
  axes.add(back);
  turning.push(axes);
  stage.registerPart("axes", axes, { anchor: [0, 0, 0], accent: "teal" });

  const board = makeBoard();
  board.group.position.set(-2.35, 0.3, -0.3);
  board.group.rotation.y = 0.36;
  for (const x of [-1.0, 1.0]) board.group.add(strut({ from: [x, -0.85, -0.06], to: [x, GY - 0.3 - 0.14, -0.06], r: 0.035, tone: "clayDark" }));
  stage.registerPart("board", board.group, { anchor: [0, 0.97, 0.05], accent: "orange" });

  let key = "", clock = 0, drawn = -1, run = null;
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), v = new THREE.Vector3();
  const at = (i, q) => q.set(...run.attitude[i]);

  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    setReveal: (ids) => stage.setReveal(ids ?? null),
    setCamera: (preset, zoom) => stage.goToCamera(preset || "hero", zoom),
    resetCamera: () => stage.resetCamera(),
    setTheme: (theme) => stage.setTheme(theme === "dark" ? "dark" : "light"),
    resize: () => stage.resize(),
    getCalloutPos: (id) => stage.projectAnchor(id),
    update(dt, sim = {}, params, step) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      if (sim.variant) {
        const next = `${sim.variant}:${sim.tiltDeg}:${sim.turns}:${step ?? 0}`;
        if (next !== key) {
          key = next; clock = 0; drawn = -1;
          run = spin(sim.variant, sim.tiltDeg, sim.turns);
          own.quaternion.setFromUnitVectors(UP, AXES[VARIANTS[sim.variant].axis]);
        }
      }
      if (run) {
        clock += d;
        if (clock > SECONDS + 1) { clock = 0; drawn = -1; }
        const f = Math.min(run.attitude.length - 1, clock * HZ), i = Math.floor(f), j = Math.min(run.attitude.length - 1, i + 1);
        at(i, qa).slerp(at(j, qb), f - i);
        for (const g of turning) g.quaternion.copy(qa);
        v.copy(AXES[VARIANTS[sim.variant].axis]).applyQuaternion(qa);
        tip.position.copy(MID).addScaledVector(v, 1.78);
        const n = Math.floor(i / 4) * 4;
        if (n !== drawn) { board.draw(run.angle, n); drawn = n; }
      }
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
