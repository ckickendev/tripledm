import * as THREE from "three";
import { boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";

/**
 * A toy town on a table. Home is on the left, work is on the right. x is right, z is toward the viewer, y is up.
 * Cars on each way, minutes on each road and the speed of the cars come from model.mjs.
 * The town, the river, the shape of the roads and the size of the cars are illustrative.
 */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HOME = [-2.25, 0], NORTH = [-0.95, -1.22], SOUTH = [0.95, 1.22], WORK = [2.25, 0];
const ORANGE = "#d9601c", BLUE = "#3565b5", TEAL = "#11857a";
const SEC = 0.085;          // seconds on screen for each minute of driving
const GAP = 1.1;            // seconds between two toy cars for every 100 cars of traffic
const CAMERA_PRESETS = {
  hero: { position: [0.55, 7.4, 7.6], target: [0, 0.12, 0.02], zoom: 0.98 },
  bridge: { position: [1.1, 7.0, 7.9], target: [0, 0.12, 0.02], zoom: 1.02 },
};
const tint = (hex, more = {}) => createSurfaceMaterial("clayMid", { tintHex: new THREE.Color(hex).getHex(), darkTintHex: new THREE.Color(hex).getHex(), lockColor: true, roughness: 0.75, ...more });
const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; };
const curve = (...p) => new THREE.CatmullRomCurve3(p.map(([x, z]) => V(x, 0, z)), false, "catmullrom", 0.5);

const ROADS = {
  homeNorth: { line: curve(HOME, [-1.7, -0.75], NORTH), w: 0.17 },
  northWork: { line: curve(NORTH, [0.6, -1.42], [1.7, -0.95], WORK), w: 0.36 },
  homeSouth: { line: curve(HOME, [-1.7, 0.95], [-0.6, 1.42], SOUTH), w: 0.36 },
  southWork: { line: curve(SOUTH, [1.7, 0.75], WORK), w: 0.17 },
  bridge: { line: curve(NORTH, [0, 0], SOUTH), w: 0.26 },
};
const WAYS = { north: ["homeNorth", "northWork"], south: ["homeSouth", "southWork"], short: ["homeNorth", "bridge", "southWork"] };

function ribbon(line, width, y, from = 0, to = 1, N = 60) {
  const p = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = from + ((to - from) * i) / N, c = line.getPointAt(u), t = line.getTangentAt(u);
    p.push(c.x - (t.z * width) / 2, y, c.z + (t.x * width) / 2, c.x + (t.z * width) / 2, y, c.z - (t.x * width) / 2);
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function sheet(w, h) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return { k: c.getContext("2d"), map, w, h };
}
function sign(w, h, pw, ph) {
  const s = sheet(pw, ph), g = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: s.map, toneMapped: false }));
  face.position.z = 0.031; g.add(boxPlate({ w: w + 0.06, h: h + 0.06, d: 0.055, tone: "clayMid", bevel: 0.015 }), face);
  return { ...s, group: g };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  const fit = () => (canvas.clientWidth < canvas.clientHeight ? 1.18 : 1);

  // Ground and river
  const land = new THREE.Group(), table = boxPlate({ w: 5.55, h: 0.2, d: 3.65, tone: "clayLight", bevel: 0.06, tintHex: 0xd5dccb, darkTintHex: 0xa9b39d, lockColor: true });
  table.position.y = -0.1; land.add(table);
  const river = curve([1.35, -1.8], [0.75, -0.95], [0.12, -0.12], [-0.45, 0.7], [-1.15, 1.8]);
  const water = new THREE.Mesh(ribbon(river, 0.42, 0.004), tint("#9cc3d8", { roughness: 0.25, side: THREE.DoubleSide })); water.receiveShadow = true; land.add(water);
  const leaf = tint("#7f9c70"), trunk = tint("#8d6f53");
  for (const [x, z, s] of [[-2.55, -0.75, 0.8], [-0.35, -0.75, 0.9], [2.6, 0.72, 0.7], [0.12, 0.95, 0.7], [-1.5, 0.0, 0.8], [-2.5, 1.55, 0.9], [2.55, -1.5, 0.9], [1.15, 0.15, 0.7]]) {
    const t = mesh(new THREE.CylinderGeometry(0.02 * s, 0.025 * s, 0.12 * s, 10), trunk), c = mesh(new THREE.ConeGeometry(0.12 * s, 0.34 * s, 20), leaf);
    t.position.set(x, 0.06 * s, z); c.position.set(x, 0.28 * s, z); land.add(t, c);
  }
  stage.registerPart("land", land, { anchor: [0, 0, 1.8], accent: "teal" });

  const asphalt = tint("#6b6f75", { roughness: 0.9, side: THREE.DoubleSide }), paint = tint("#f3f0e6", { side: THREE.DoubleSide });
  const roads = {};
  for (const [id, r] of Object.entries(ROADS)) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const top = new THREE.Mesh(ribbon(r.line, r.w, id === "bridge" ? 0.024 : 0.014), asphalt); top.receiveShadow = true; body.add(top);
    if (r.w > 0.2) for (let i = 1; i < 22; i++) body.add(new THREE.Mesh(ribbon(r.line, 0.016, 0.03, i / 22, i / 22 + 0.022, 2), paint));
    roads[id] = { ...r, group: g, body, length: r.line.getLength() };
    stage.registerPart(id, g, { anchor: r.line.getPointAt(0.5).toArray(), accent: id === "bridge" ? "teal" : r.w > 0.2 ? "cobalt" : "orange" });
  }
  // The new road: dashes and barriers while it is closed, side rails over the river when it is open
  const ghost = new THREE.Group(), rails = new THREE.Group(), line = ROADS.bridge.line;
  for (let i = 0; i < 16; i++) ghost.add(new THREE.Mesh(ribbon(line, 0.1, 0.012, 0.06 + i * 0.056, 0.06 + i * 0.056 + 0.03, 3), tint("#b9bcae", { side: THREE.DoubleSide })));
  for (const u of [0.13, 0.87]) {
    const c = line.getPointAt(u), t = line.getTangentAt(u), bar = new THREE.Group();
    for (let i = 0; i < 6; i++) { const b = mesh(new THREE.BoxGeometry(0.085, 0.085, 0.04), tint(i % 2 ? "#f4f1ea" : "#cf3b2e")); b.position.set((i - 2.5) * 0.085, 0.2, 0); bar.add(b); }
    for (const x of [-0.2, 0.2]) bar.add(strut({ from: [x, 0, 0], to: [x, 0.2, 0], r: 0.014, tone: "graphite" }));
    bar.position.copy(c); bar.rotation.y = Math.atan2(t.x, t.z); ghost.add(bar);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const at = (u) => { const c = line.getPointAt(u), t = line.getTangentAt(u); return [c.x - t.z * 0.15 * s, 0.1, c.z + t.x * 0.15 * s]; };
    const a = at(0.4 + i * 0.025), b = at(0.4 + (i + 1) * 0.025);
    rails.add(strut({ from: a, to: b, r: 0.014, tone: "clayLight" }), strut({ from: [a[0], 0, a[2]], to: a, r: 0.01, tone: "clayLight" }));
  }
  roads.bridge.group.add(ghost); roads.bridge.body.add(rails);

  // Home and work
  const home = new THREE.Group(), wall = tint("#efe6d6"), roof = tint("#b9654a");
  for (const [x, z, a] of [[-2.52, -0.38, 0.3], [-2.55, 0.34, -0.2], [-2.62, -0.02, 0]]) {
    const b = mesh(new THREE.BoxGeometry(0.24, 0.17, 0.2), wall), r = mesh(new THREE.CylinderGeometry(0.001, 0.19, 0.15, 4, 1), roof);
    b.position.set(x, 0.085, z); b.rotation.y = a; r.position.set(x, 0.24, z); r.rotation.y = a + Math.PI / 4; home.add(b, r);
  }
  for (const [word, x, group] of [["HOME", -2.4, home], ["WORK", 2.36, land]]) { // written on the ground
    const s = sheet(256, 96), p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.225), new THREE.MeshBasicMaterial({ map: s.map, transparent: true, depthWrite: false }));
    s.k.font = "800 78px sans-serif"; s.k.textAlign = "center"; s.k.textBaseline = "middle"; s.k.fillStyle = "#3d4a38"; s.k.fillText(word, 128, 52); s.map.needsUpdate = true;
    p.rotation.x = -Math.PI / 2; p.position.set(x, 0.008, x < 0 ? 0.98 : -1.24); group.add(p);
  }
  stage.registerPart("home", home, { anchor: [-2.58, 0.3, -0.1], accent: "gold" });
  const work = new THREE.Group(), glass = tint("#a9b7c4", { roughness: 0.3 }), pane = tint("#e9eef2");
  for (const [x, z, h] of [[2.52, -0.36, 0.62], [2.58, 0.02, 0.86], [2.5, 0.38, 0.5]]) {
    const b = mesh(new THREE.BoxGeometry(0.24, h, 0.24), glass); b.position.set(x, h / 2, z); work.add(b);
    for (let y = 0.1; y < h - 0.05; y += 0.12) { const p = mesh(new THREE.BoxGeometry(0.25, 0.03, 0.25), pane); p.position.set(x, y, z); work.add(p); }
  }
  stage.registerPart("work", work, { anchor: [2.55, 0.86, 0], accent: "gold" });

  // Signs with the minutes on each road
  const signs = {}, places = { homeNorth: [-2.03, -1.16], northWork: [1.42, -1.6], homeSouth: [-0.95, 0.86], southWork: [2.12, 1.62], bridge: [0.72, -0.12] };
  const SIGN = { homeNorth: "narrow", southWork: "narrow", northWork: "wide", homeSouth: "wide", bridge: "new" };
  for (const [id, [x, z]] of Object.entries(places)) {
    const s = sign(0.95, 0.42, 390, 172); s.group.position.set(x, 0.36, z); s.group.rotation.x = -0.62;
    const g = new THREE.Group(); g.add(s.group, strut({ from: [x, 0, z - 0.03], to: [x, 0.3, z - 0.03], r: 0.02, tone: "clayDark" }));
    signs[id] = { ...s, holder: g }; roads[id].group.add(g);
  }
  // Board with the whole trip
  const board = sign(4.3, 0.92, 1720, 368);
  board.group.position.set(0, 1.02, -2.3); board.group.rotation.x = -0.5;
  const boardPart = new THREE.Group(); boardPart.add(board.group);
  for (const x of [-1.7, 1.7]) boardPart.add(strut({ from: [x, -0.15, -2.3], to: [x, 0.8, -2.32], r: 0.035, tone: "clayDark" }));
  stage.registerPart("board", boardPart, { anchor: [2.1, 0.8, -2.1], accent: "orange" });

  // Cars
  const MAX = 260, paintCar = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.135, 0.05, 0.075), paintCar(), MAX);
  const tops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.04, 0.064), paintCar(), MAX);
  const traffic = new THREE.Group();
  for (const m of [bodies, tops]) { m.castShadow = true; m.frustumCulled = false; traffic.add(m); }
  stage.registerPart("traffic", traffic, { anchor: [-1.7, 0.15, -0.75], accent: "orange" });
  const COLORS = { north: new THREE.Color(ORANGE), south: new THREE.Color(BLUE), short: new THREE.Color(TEAL) }, light = new THREE.Color("#fbfaf6");

  const round = (x) => Math.round(x * 10) / 10;
  function drawSigns(sim) {
    for (const [id, s] of Object.entries(signs)) {
      const { k, w, h, map } = s; k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, w, h); k.textAlign = "center"; k.textBaseline = "middle";
      k.fillStyle = id === "bridge" ? TEAL : "#33363b"; const text = `${round(sim.roads[id])} min`; k.font = `800 ${text.length > 7 ? 74 : 90}px sans-serif`; k.fillText(text, w / 2, 60);
      k.font = "600 46px sans-serif"; k.fillStyle = "#5a5d63"; k.fillText(`${SIGN[id]} road`, w / 2, 132); map.needsUpdate = true;
    }
    const { k, w, h, map } = board; k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, w, h); k.textBaseline = "middle";
    const X = 640, U = (w - X - 250) / 120;
    [["New road closed", sim.beforeMin, !sim.open, BLUE], ["New road open", sim.afterMin, sim.open, TEAL]].forEach(([label, min, on, c], i) => {
      const y = 104 + i * 160; k.globalAlpha = on ? 1 : 0.38; k.textAlign = "right"; k.fillStyle = "#33363b"; k.font = `${on ? 700 : 600} 68px sans-serif`; k.fillText(label, X - 34, y);
      k.fillStyle = c; k.fillRect(X, y - 50, min * U, 100); k.textAlign = "left"; k.font = "800 76px sans-serif"; k.fillText(`${min}`, X + min * U + 22, y + 4);
    });
    k.globalAlpha = 1; k.textAlign = "right"; k.fillStyle = "#5a5d63"; k.font = "600 46px sans-serif"; k.fillText("minutes", w - 24, h / 2); map.needsUpdate = true;
  }

  /** Which way each new car takes, in the same shares as the model. */
  function lineUp(flow) {
    const ids = Object.keys(WAYS), owed = { north: 0, south: 0, short: 0 }, total = flow.north + flow.south + flow.short, out = [];
    for (let n = 0; n < 400; n++) {
      for (const k of ids) owed[k] += flow[k] / total;
      const pick = ids.reduce((a, b) => (owed[b] > owed[a] + 1e-9 ? b : a)); owed[pick] -= 1; out.push(pick);
    }
    return out;
  }
  let key = "", clock = 0, now = null;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = V(0, 1, 0), one = V(1, 1, 1);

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
      if (!sim.flow) return stage.render(d);
      const next = `${sim.open}:${sim.cars}`;
      if (next !== key) {
        key = next; drawSigns(sim);
        const legs = {};
        for (const [way, ids] of Object.entries(WAYS)) legs[way] = { legs: ids.map((id) => ({ id, sec: sim.roads[id] * SEC })), total: ids.reduce((s, id) => s + sim.roads[id] * SEC, 0) };
        now = { order: lineUp(sim.flow), gap: GAP / (sim.cars / 100), legs, longest: Math.max(...Object.values(legs).map((l) => l.total)) };
        if (!clock) clock = now.longest + 1; // the roads are already full at the start
      }
      clock += d;
      roads.bridge.body.visible = !!sim.open; ghost.visible = !sim.open; signs.bridge.holder.visible = !!sim.open;
      let n = 0;
      const newest = Math.floor(clock / now.gap);
      for (let i = newest; i >= 0 && n < MAX; i--) {
        let age = clock - i * now.gap;
        if (age > now.longest) break;
        const way = now.order[i % 400], { legs, total } = now.legs[way];
        if (age >= total) continue;
        let leg = legs[0];
        for (leg of legs) { if (age < leg.sec) break; age -= leg.sec; }
        const r = roads[leg.id], u = Math.min(1, age / leg.sec), c = r.line.getPointAt(u), t = r.line.getTangentAt(u), y = leg.id === "bridge" ? 0.055 : 0.045;
        q.setFromAxisAngle(UP, Math.atan2(-t.z, t.x));
        bodies.setMatrixAt(n, m4.compose(V(c.x, y, c.z), q, one)); bodies.setColorAt(n, COLORS[way]);
        tops.setMatrixAt(n, m4.compose(V(c.x, y + 0.042, c.z), q, one)); tops.setColorAt(n, light); n++;
      }
      for (const m of [bodies, tops]) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
