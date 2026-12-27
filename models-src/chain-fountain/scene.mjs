import * as THREE from "three";
import { baseMount, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";
import { ALPHA, arch, BETA, grow, MEASURED, steady } from "./model.mjs";

/**
 * Heights are to scale: the jar above the floor and the top of the arch. The growth of the arch comes from the model.
 * Drawing choices: the size of the beads and the jar, the width of the arch, the slow motion, and the end that starts on the floor.
 */
const X = 1.95, GY = -2.2, U = 0.9, JR = 0.3, LIP = 0.075, OUT = 0.3, SLOW = 0.3, WAIT = 1, RUN = 6;
const CAMERA_PRESETS = { hero: { position: [2.8, 1.4, 10], target: [-0.42, -0.45, 0], zoom: 0.96 } };
const add = (g, ...items) => { for (const it of items) g.add(it); return g; };
function mesh(geo, mat, shadow = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = shadow; return m; }
const tint = (hex, more = {}) => createSurfaceMaterial("clayDark", { tintHex: hex, lockColor: true, ...more });
function many(geo, mat, max) { const m = new THREE.InstancedMesh(geo, mat, max); m.castShadow = true; m.frustumCulled = false; m.count = 0; return m; }
function paper(w, h, wide) { // a canvas on a flat plane
  const c = document.createElement("canvas"), k = c.getContext("2d");
  c.width = w; c.height = h;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(wide, (wide * h) / w), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  const say = (text, x, y, color = "#3c3f45", align = "left", size = 74, weight = 600) => { k.font = `${weight} ${size}px sans-serif`; k.fillStyle = color; k.textAlign = align; k.textBaseline = "middle"; k.fillText(text, x, y); };
  const line = (pts, color, width, dash = []) => { k.setLineDash(dash); k.strokeStyle = color; k.lineWidth = width; k.lineJoin = k.lineCap = "round"; k.beginPath(); pts.forEach(([x, y], i) => k[i ? "lineTo" : "moveTo"](x, y)); k.stroke(); k.setLineDash([]); };
  return { plane, k, say, line, clear: () => { k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, w, h); }, done: () => { map.needsUpdate = true; } };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, { theme: ctx.theme === "dark" ? "dark" : "light", frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2 });
  stage.root.add(baseMount({ y: GY - 0.24, radius: 2.4 }));
  const floor = boxPlate({ w: 2.3, h: 0.14, d: 1.7, tone: "clayMid", bevel: 0.03 }); floor.position.set(X - 0.3, GY - 0.07, 0);
  stage.registerPart("floor", add(new THREE.Group(), floor), { anchor: [X + 0.6, GY, 0.5], accent: "gold" });

  const steel = new THREE.MeshStandardMaterial({ color: 0xc9a45c, metalness: 0.75, roughness: 0.32 }), dark = new THREE.MeshStandardMaterial({ color: 0x5a5f68, metalness: 0.7, roughness: 0.35 });
  const jar = new THREE.Group(), glass = new THREE.MeshPhysicalMaterial({ color: 0xbcd3ea, transparent: true, opacity: 0.28, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
  const wall = mesh(new THREE.CylinderGeometry(JR, JR * 0.9, 0.4, 64, 1, true), glass, false); wall.position.y = LIP - 0.2;
  const lip = mesh(new THREE.TorusGeometry(JR, 0.014, 12, 64), new THREE.MeshPhysicalMaterial({ color: 0x9db9d6, roughness: 0.1 }), false); lip.rotation.x = Math.PI / 2; lip.position.y = LIP;
  const plate = mesh(new THREE.CylinderGeometry(JR * 1.15, JR * 1.15, 0.05, 64), tint(0x4a4e55)); plate.position.y = LIP - 0.425;
  const heap = many(new THREE.SphereGeometry(0.034, 12, 10), steel, 260), m4 = new THREE.Matrix4();
  for (let i = 0; i < 260; i++) { // a fixed heap of beads, filled from the bottom
    const r = JR * 0.86 * Math.sqrt(((i * 0.618034) % 1)), a = i * 2.39996;
    m4.makeTranslation(r * Math.cos(a), LIP - 0.37 + (i / 260) * 0.33, r * Math.sin(a)); heap.setMatrixAt(i, m4);
  }
  heap.count = 260;
  add(jar, wall, lip, plate, heap); jar.position.x = X;
  const pole = mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 24), tint(0x4a4e55)); pole.position.x = X;
  stage.root.add(pole);
  stage.registerPart("jar", jar, { anchor: [JR, LIP - 0.2, 0.1], accent: "cobalt" });

  const chain = new THREE.Group(), balls = many(new THREE.SphereGeometry(1, 16, 12), steel, 260), rods = many(new THREE.CylinderGeometry(1, 1, 1, 8), dark, 700);
  const floorHeap = many(new THREE.SphereGeometry(0.034, 12, 10), steel, 220);
  add(chain, balls, rods, floorHeap); chain.position.x = X;
  stage.registerPart("chain", chain, { anchor: [0, 0, 0], accent: "orange" });
  const topPart = new THREE.Group(); // the label follows the top of the chain
  stage.registerPart("top", topPart, { anchor: [0, 0, 0], accent: "orange" });

  const bar = (hex) => { const m = mesh(new THREE.BoxGeometry(0.62, 0.022, 0.022), tint(hex)); m.position.set(X + 0.02, 0, -0.34); stage.root.add(m); return m; };
  const low = bar(0x2450d6), high = bar(0xe0531a);
  const push = new THREE.Group(), orange = tint(0xe0531a);
  const stem = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 20), orange), head = mesh(new THREE.ConeGeometry(0.1, 0.18, 28), orange);
  stem.position.y = 0.15; head.position.y = 0.38; add(push, stem, head);
  stage.registerPart("push", push, { anchor: [0, 0.46, 0.05], accent: "orange" });

  const p = paper(1120, 900, 3.3), board = add(new THREE.Group(), boxPlate({ w: 3.44, h: 2.8, d: 0.08, tone: "clayMid", bevel: 0.03 }), p.plane);
  p.plane.position.z = 0.046; board.position.set(-1.9, -0.05, -0.2); board.rotation.y = 0.22;
  for (const x of [-1.15, 1.15]) board.add(strut({ from: [x, -1.3, -0.06], to: [x, GY - 0.12, -0.06], r: 0.038, tone: "clayDark" }));
  stage.registerPart("board", board, { anchor: [0, 1.4, 0.05], accent: "orange" });
  function drawBoard(sim) {
    const X0 = 200, X1 = 1070, Y0 = 720, Y1 = 230, x = (m) => X0 + ((X1 - X0) * m) / 5.5, y = (cm) => Y0 - ((Y0 - Y1) * cm) / 80;
    p.clear();
    p.say(sim.riseText, 60, 105, "#c94813", "left", 150, 700); p.say("above the jar", 1070, 105, "#c94813", "right", 78);
    for (const c of [0, 40, 80]) { p.line([[X0, y(c)], [X1, y(c)]], c ? "#d4d1c7" : "#9b9a92", 4); p.say(c === 80 ? "80 cm" : `${c}`, X0 - 16, y(c), undefined, "right", c === 80 ? 62 : 74); }
    for (const m of [1, 2, 3, 4, 5]) p.say(`${m} m`, x(m), Y0 + 54, undefined, "center", 70);
    p.say("Jar above the floor", (X0 + X1) / 2, 846, undefined, "center");
    p.line([[x(0), y(0)], [x(5.4), y(sim.push ? steady(5.4).rise * 100 : 0)]], "#d9531a", 12);
    p.k.fillStyle = sim.push ? "#1f2126" : "#b9b8b2";
    for (const [m, r] of MEASURED) p.k.fillRect(x(m) - 17, y(r * 100) - 17, 34, 34);
    p.say("measured", x(3.1), y(24), sim.push ? "#1f2126" : "#8b8e94"); p.k.fillStyle = sim.push ? "#1f2126" : "#b9b8b2"; p.k.fillRect(x(2.8) - 17, y(24) - 17, 34, 34);
    p.k.fillStyle = "#d9531a"; p.k.strokeStyle = "#fbfaf6"; p.k.lineWidth = 7; p.k.beginPath(); p.k.arc(x(sim.drop), y(sim.riseCm), 27, 0, 7); p.k.fill(); p.k.stroke();
    p.done();
  }

  let key = "", clock = -WAIT, s = null, rows = null, run = 0, top = [0, 0];
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), mid = new THREE.Vector3(), sc = new THREE.Vector3();
  /** The path of the chain in scene units, as points at equal steps: pile, arch, floor. */
  function path(riseM) {
    const rise = Math.max(riseM * U, LIP + 0.05), drop = s.drop * U, g = arch(rise, drop), wide = Math.max(1, OUT / (2 * g.b));
    const from = -JR + 0.16;
    // walk along the arc length: for y = c - a cosh(u), the length is a sinh(u)
    const l0 = -g.a * Math.sinh(g.b / g.a), l1 = g.a * Math.sinh((g.w - g.b) / g.a);
    return { length: l1 - l0, at: (l) => { const h = Math.asinh((l0 + l) / g.a); return [from - (g.b + g.a * h) * wide, g.c - g.a * Math.cosh(h)]; }, top: -l0 };
  }
  function draw(riseM, moved) {
    const loose = !s.push, c = path(riseM), gap = loose ? 0.24 : 0.078, r = loose ? 0.05 : 0.031;
    let n = 0, k = 0, last = null;
    for (let l = (((moved * U) % gap) + gap) % gap; l < c.length && n < 260; l += gap) { const [x, y] = c.at(l); m4.makeScale(r, r, r).setPosition(x, y, 0); balls.setMatrixAt(n++, m4); }
    for (let l = 0; l <= c.length + 0.02 && k < 700; l += Math.min(0.05, c.length / 60)) {
      const [x, y] = c.at(Math.min(l, c.length)), now = new THREE.Vector3(x, y, 0);
      if (last) { v.subVectors(now, last); const len = v.length(); if (len > 1e-5) { q.setFromUnitVectors(up, v.divideScalar(len)); mid.addVectors(now, last).multiplyScalar(0.5); sc.set(0.011, len * 1.05, 0.011); m4.compose(mid, q, sc); rods.setMatrixAt(k++, m4); } }
      last = now;
    }
    balls.count = n; rods.count = k; balls.instanceMatrix.needsUpdate = rods.instanceMatrix.needsUpdate = true;
    const [x, y] = c.at(c.top); top = [x, y];
    const [fx] = c.at(c.length), many2 = Math.min(220, Math.floor(moved * 9));
    for (let i = 0; i < many2; i++) { const a = i * 2.39996, R = 0.05 + 0.02 * Math.sqrt(i) * 1.1; m4.makeTranslation(fx + R * Math.cos(a), -s.drop * U + 0.03 + 0.05 * (1 - i / 220) * ((i * 7) % 3), R * Math.sin(a)); floorHeap.setMatrixAt(i, m4); }
    floorHeap.count = many2; floorHeap.instanceMatrix.needsUpdate = true;
    return y;
  }
  const level = () => GY + s.drop * U;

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
        const next = `${sim.variant}:${sim.drop}:${step ?? 0}`;
        if (next !== key) {
          key = next; clock = -WAIT; run = 0; s = { ...sim }; drawBoard(sim);
          rows = grow(sim.drop, ALPHA, BETA, RUN);
          jar.position.y = chain.position.y = push.position.y = low.position.y = level(); push.position.set(X + 0.12, level() - 0.02, 0.16);
          const foot = level() + LIP - 0.45; pole.scale.y = foot - GY; pole.position.y = (foot + GY) / 2;
          high.visible = sim.push === 1; high.position.y = level() + steady(sim.drop).rise * U;
        }
      }
      if (s) {
        clock += d;
        if (clock * SLOW > RUN) { clock = -WAIT; run = 0; }
        const row = rows[Math.min(rows.length - 1, Math.max(0, Math.round((clock * SLOW) / 0.02)))];
        const steadyNow = steady(s.drop, s.push ? ALPHA : 0, BETA);
        const share = steady(s.drop).rise / steady(s.drop, ALPHA, BETA, 0).rise; // the drawn jar is tilted a little
        run += d * SLOW * (s.push ? (row[2] + row[3]) / 2 : steadyNow.speed * Math.min(1, Math.max(0, clock * SLOW) / 0.6));
        const y = draw(s.push ? row[1] * share : 0, run);
        topPart.position.set(X + top[0], level() + y, 0.04);
      }
      stage.render(d);
    },
  };
}
globalThis.STUDIO_SCENE = { mount };
