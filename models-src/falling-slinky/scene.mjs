import * as THREE from "three";
import { addArchitecturalEdges, baseMount, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";
import { fall, HZ, TOP } from "./model.mjs";

/**
 * All heights come from model.mjs, drawn at 2 units per metre. The coil is drawn almost four times
 * wider than a real Slinky, so that its turns can be seen. Stand, clamp, ruler board and ball size are illustrative.
 */
const S = 2, GY = -2.35, PRE = 1.2, HOLD = 1.6;
const R = 0.26, W = 0.06, SEG = 44;                 // drawn coil radius, ribbon width, pieces per turn
const BALL_X = 0.72, BALL_R = 0.11, CX = 0.35;     // drawn places
const COL = { wait: 0x2f6fd6, fall: 0xe0641f, ball: 0xb3261e, gold: 0xd69624 };
const Y = (metres) => GY + metres * S;
const LOCK = (hex) => ({ tintHex: hex, lockColor: true });

const CAMERA_PRESETS = {
  hero: { position: [2.4, 1.0, 10.5], target: [-0.8, -0.02, 0], zoom: 0.9 },
  bottom: { position: [2.8, 0.2, 9.6], target: [0.45, -0.75, 0], zoom: 1.12 },
  coil: { position: [3.2, 1.6, 9.8], target: [0.4, 0.05, 0], zoom: 0.9 },
};

const add = (g, ...items) => { for (const it of items) g.add(it); return g; };
function mesh(geo, mat, edges = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  if (edges) addArchitecturalEdges(m, edges);
  return m;
}
function canvasPlane(w, h, px, py) {
  const c = document.createElement("canvas");
  c.width = px; c.height = py;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  return { panel, k: c.getContext("2d"), map };
}

/** A flat wire wound into a coil. Only the heights and colours change from frame to frame. */
function makeCoil(N) {
  const rows = (N - 1) * SEG + 1, faces = 4, count = rows * faces * 2;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const index = [];
  const corner = [[-1, 1], [1, 1], [1, -1], [-1, -1]]; // (radial, vertical) corners of the wire
  const normal = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  for (let j = 0; j < rows; j++) {
    const a = (j / SEG) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    for (let f = 0; f < faces; f++) for (let e = 0; e < 2; e++) {
      const [r] = corner[(f + e) % 4], q = (j * faces * 2 + f * 2 + e) * 3, rad = R + (r * W) / 2;
      pos[q] = rad * c; pos[q + 2] = rad * s;
      nor[q] = normal[f][0] * c; nor[q + 1] = normal[f][1]; nor[q + 2] = normal[f][0] * s;
    }
    if (j < rows - 1) for (let f = 0; f < faces; f++) {
      const p = j * 8 + f * 2, n = p + 8;
      index.push(p, n, p + 1, p + 1, n, n + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(index);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.25, side: THREE.FrontSide }));
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  const blue = new THREE.Color(COL.wait), orange = new THREE.Color(COL.fall), H = 0.007;
  return {
    mesh: m,
    set(heights, start) {
      for (let j = 0; j < rows; j++) {
        const i = Math.min(N - 2, Math.floor(j / SEG)), w = j / SEG - i;
        const y = Y(heights[i] + (heights[i + 1] - heights[i]) * w);
        const c = start[i] - heights[i] > 0.002 ? orange : blue; // 2 mm lower counts as falling
        for (let f = 0; f < 4; f++) for (let e = 0; e < 2; e++) {
          const q = (j * 8 + f * 2 + e) * 3;
          pos[q + 1] = y + (corner[(f + e) % 4][1] * H) / 2;
          col[q] = c.r; col[q + 1] = c.g; col[q + 2] = c.b;
        }
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
  };
}

function makeBoard() {
  const { panel, k, map } = canvasPlane(2.74, 2.5, 1096, 1000);
  const X0 = 150, X1 = 1050, Y0 = 860, Y1 = 90, T = 0.6;
  const x = (t) => X0 + ((X1 - X0) * t) / T, y = (h) => Y0 - ((Y0 - Y1) * h) / TOP;
  panel.position.z = 0.046;
  const group = add(new THREE.Group(), boxPlate({ w: 2.88, h: 2.64, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel);
  const line = (data, n, color, width) => {
    k.strokeStyle = color; k.lineWidth = width; k.lineJoin = k.lineCap = "round"; k.beginPath();
    for (let i = 0; i <= n; i++) k[i ? "lineTo" : "moveTo"](x(i / HZ), y(data(i)));
    k.stroke();
    k.fillStyle = color; k.beginPath(); k.arc(x(n / HZ), y(data(n)), 13, 0, 7); k.fill();
  };
  return {
    group,
    draw(run, ballAt, t) {
      k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, 1096, 1000);
      k.fillStyle = "#4a4d52"; k.strokeStyle = "#d4d1c7"; k.lineWidth = 2; k.textBaseline = "middle";
      k.font = "600 38px sans-serif"; k.textAlign = "right";
      for (const h of [0, 0.5, 1, 1.5, 2]) {
        k.beginPath(); k.moveTo(X0, y(h)); k.lineTo(X1, y(h)); k.stroke();
        k.fillText(h ? `${h} m` : "floor", X0 - 16, y(h));
      }
      k.textAlign = "center";
      for (const s of [0, 0.2, 0.4, 0.6]) k.fillText(`${s} s`, x(s), Y0 + 42);
      k.fillText("Height after letting go", (X0 + X1) / 2, 960);
      k.textAlign = "left";
      k.fillText("1", 0, -100);
      const n = Math.min(run.bottom.length - 1, Math.floor(t * HZ)), last = Math.min(n, Math.floor(T * HZ));
      line((i) => run.top[i], last, "#d9601c", 9);
      line((i) => run.bottom[i], last, "#2f6fd6", 9);
      line((i) => ballAt(i / HZ), last, "#b3261e", 6);
      k.fillStyle = "#c2551a"; k.fillText("Top", x(0.015), y(run.top[0]) - 36);
      k.fillStyle = "#2a62bd"; k.fillText("Bottom", x(0.015), y(run.bottom[0]) - 36);
      k.fillStyle = "#b3261e"; k.fillText("Ball", x(0.02), y(run.bottom[0]) + 50);
      map.needsUpdate = true;
    },
  };
}

function makeRuler() {
  const H = TOP * S;
  const { panel, k, map } = canvasPlane(0.34, H, 136, 1760);
  k.fillStyle = "#f4f2ec"; k.fillRect(0, 0, 136, 1760);
  k.strokeStyle = k.fillStyle = "#55585d"; k.font = "600 30px sans-serif"; k.textBaseline = "middle"; k.textAlign = "right";
  for (let cm = 0; cm <= 220; cm += 5) {
    const y = 1760 - cm * 8;
    k.lineWidth = cm % 10 ? 2 : 4;
    k.beginPath(); k.moveTo(0, y); k.lineTo(cm % 50 === 0 ? 50 : cm % 10 ? 18 : 32, y); k.stroke();
    if (cm % 50 === 0 && cm) k.fillText(`${cm}`, 122, y);
  }
  map.needsUpdate = true;
  const plate = boxPlate({ w: 0.4, h: H + 0.3, d: 0.07, tone: "clayMid", bevel: 0.02 });
  plate.position.y = 0.12;
  panel.position.z = 0.04;
  return add(new THREE.Group(), plate, panel);
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  stage.root.add(baseMount({ y: GY - 0.13, radius: 2.9 }));

  const floor = mesh(new THREE.CylinderGeometry(1.55, 1.6, 0.12, 96), createSurfaceMaterial("clayLight"), 30);
  floor.position.set(CX, GY - 0.06, 0);
  stage.registerPart("floor", add(new THREE.Group(), floor), { anchor: [CX + 1.2, GY, 0.4], accent: "cobalt" });

  // Stand: a ruler plate behind the coil, with an arm that reaches over it.
  const stand = new THREE.Group(), ruler = makeRuler();
  ruler.position.set(CX - 0.62, GY + (TOP * S) / 2, -0.42);
  const post = mesh(new THREE.CylinderGeometry(0.045, 0.045, TOP * S + 0.55, 28), createSurfaceMaterial("graphite", { metalness: 0.5 }));
  post.position.set(CX - 0.62, GY + (TOP * S + 0.55) / 2, -0.53);
  const armY = Y(TOP) + 0.38;
  add(stand, ruler, post, strut({ from: [CX - 0.62, armY, -0.53], to: [CX, armY, 0], r: 0.04, tone: "graphite" }),
    strut({ from: [CX - 0.62, armY - 0.42, -0.53], to: [CX - 0.2, armY, -0.17], r: 0.025, tone: "clayDark" }));
  stage.registerPart("stand", stand, { anchor: [CX - 0.62, Y(1.5), -0.38], accent: "gold" });

  // Clamp: two jaws hold the first turn and swing open at the release.
  const clamp = new THREE.Group(), jaws = [];
  const block = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.14, 36), createSurfaceMaterial("clayDark"), 30);
  block.position.set(CX, armY - 0.04, 0);
  clamp.add(block);
  for (const s of [-1, 1]) {
    const jaw = new THREE.Group();
    jaw.position.set(CX + 0.1 * s, armY - 0.08, 0);
    add(jaw, strut({ from: [0, 0, 0], to: [(R + 0.045 - 0.1) * s, -0.2, 0], r: 0.022, tone: "graphite" }),
      strut({ from: [(R + 0.045 - 0.1) * s, -0.2, 0], to: [(R + 0.045 - 0.1) * s, -0.315, 0], r: 0.022, tone: "graphite" }));
    const tooth = boxPlate({ w: 0.1, h: 0.028, d: 0.12, tone: "clayDark", bevel: 0.008 });
    tooth.position.set((R - 0.12) * s, -0.317, 0);
    jaw.add(tooth);
    jaws.push({ jaw, s });
    clamp.add(jaw);
  }
  stage.registerPart("clamp", clamp, { anchor: [CX + 0.16, armY - 0.1, 0.05], accent: "gold" });

  // The coil itself. The two kinds have a different number of turns.
  const coils = { metal: makeCoil(86), plastic: makeCoil(39) };
  const coilPart = new THREE.Group();
  for (const c of Object.values(coils)) { c.mesh.position.set(CX, 0, 0); coilPart.add(c.mesh); }
  const coilAnchor = new THREE.Object3D(), bottomAnchor = new THREE.Object3D();
  stage.registerPart("coil", coilPart, { anchor: [CX + R, Y(1.75), 0.02], accent: "orange" });
  stage.registerPart("bottom", bottomAnchor, { anchor: [CX - R - 0.03, 0, 0.05], accent: "cobalt" });
  stage.registerPart("top", coilAnchor, { anchor: [CX + R + 0.03, 0, 0.05], accent: "orange" });

  // Balance point of the whole coil
  const ring = mesh(new THREE.TorusGeometry(R + 0.075, 0.022, 14, 72), createSurfaceMaterial("clayDark", LOCK(COL.gold)));
  ring.rotation.x = Math.PI / 2;
  const centre = add(new THREE.Group(), ring);
  centre.position.x = CX;
  stage.registerPart("centre", centre, { anchor: [R + 0.09, 0, 0.02], accent: "gold" });

  // Ball on a small flap at the height of the lowest turn
  const ballPart = new THREE.Group();
  const ball = mesh(new THREE.SphereGeometry(BALL_R, 40, 28), createSurfaceMaterial("clayDark", { ...LOCK(COL.ball), roughness: 0.35 }));
  ballPart.add(ball);
  ballPart.position.x = CX + BALL_X;
  stage.registerPart("ball", ballPart, { anchor: [BALL_R, 0, 0.02], accent: "ember" });
  const ballStand = new THREE.Group(), holder = new THREE.Group(), flap = new THREE.Group();
  const plate = boxPlate({ w: 0.2, h: 0.022, d: 0.16, tone: "graphite", bevel: 0.006 });
  plate.position.z = 0.08;
  flap.add(plate);
  flap.position.set(BALL_X, -0.012, -0.1);
  const HX = BALL_X + 0.34; // its own post, so that nothing seems to hold the coil from below
  const heldBy = mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 24), createSurfaceMaterial("graphite", { metalness: 0.5 }));
  heldBy.position.set(CX + HX, 0, -0.1);
  add(holder, strut({ from: [HX, -0.03, -0.1], to: [BALL_X, -0.03, -0.1], r: 0.02, tone: "graphite" }), flap);
  ballStand.add(holder, heldBy);
  holder.position.x = CX;
  stage.registerPart("holder", ballStand, { anchor: [CX + 1.06, GY + 0.4, -0.1], accent: "gold" });

  const board = makeBoard();
  board.group.position.set(-2.15, 0.25, -0.25);
  board.group.rotation.y = 0.24;
  for (const x of [-0.95, 0.95]) board.group.add(strut({ from: [x, -1.2, -0.06], to: [x, GY - 0.25 - 0.12, -0.06], r: 0.035, tone: "clayDark" }));
  stage.registerPart("board", board.group, { anchor: [0.4, 1.32, 0.05], accent: "orange" });

  let key = "", clock = -PRE, drawn = -2, run = null, name = "metal", g = 9.81;
  const ballAt = (t) => Math.max(BALL_R / S, run.bottom[0] - (g / 2) * t * t);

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
        const next = `${sim.variant}:${sim.stiffPct}:${sim.slowBy}:${step ?? 0}`;
        if (next !== key) { key = next; clock = -PRE; drawn = -2; name = sim.variant; run = fall(name, sim.stiffPct); }
      }
      if (run) {
        // The clock before and after the fall runs at normal speed. The fall runs in slow motion.
        const end = (run.bottom.length - 1) / HZ;
        clock += clock >= 0 && clock < end ? d / sim.slowBy : d;
        if (clock > end + HOLD) { clock = -PRE; drawn = -2; }
        const t = Math.max(0, Math.min(end, clock));
        const f = t * HZ, i = Math.floor(f), j = Math.min(run.frames.length - 1, i + 1), w = f - i;
        const now = run.frames[i].map((h, q) => h + (run.frames[j][q] - h) * w);
        for (const [id, c] of Object.entries(coils)) c.mesh.visible = id === name;
        coils[name].set(now, run.frames[0]);
        coilAnchor.position.y = Y(now[0]);
        bottomAnchor.position.y = Y(now[now.length - 1]);
        centre.position.y = Y(run.centre[i] + (run.centre[j] - run.centre[i]) * w);
        const open = clock < 0 ? 0 : Math.min(1, (clock * sim.slowBy) / 0.18);
        for (const { jaw, s } of jaws) jaw.rotation.z = 0.5 * s * open;
        ballPart.position.y = Y(ballAt(t));
        holder.position.y = Y(run.bottom[0]) - BALL_R;
        const post = holder.position.y - GY;
        heldBy.scale.y = post; heldBy.position.y = GY + post / 2;
        flap.rotation.x = 1.45 * open;
        const n = Math.floor(f);
        if (n !== drawn) { board.draw(run, ballAt, t); drawn = n; }
      }
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
