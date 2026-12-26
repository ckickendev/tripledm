import * as THREE from "three";
import { baseMount, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";
import { CAR, HZ, LENGTH, run, SECONDS } from "./model.mjs";

/**
 * The ring and the length of the cars are to scale. Car width and shape, colours, signs and the island are drawing choices.
 * Colour shows speed: blue is fast, orange stands still. Seen from above, the cars go round clockwise.
 */
const RING = 2.02, S = (2 * Math.PI * RING) / LENGTH, CX = 1.22, CZ = 0, GY = -1.0;
const RATE = 6, START = 1.5, HOLD = 3; // one second on screen is 6 seconds of the drive
const FAST = new THREE.Color(0x2450d6), MID = new THREE.Color(0x9fb0c9), SLOW = new THREE.Color(0xe0531a);
const VMAX = 10.2, PAGE = 120, DIPS = 80; // seconds on one page of the board

const CAMERA_PRESETS = { hero: { position: [2.4, 6.0, 9.2], target: [-0.5, -0.35, 0], zoom: 0.89 } };
const add = (g, ...items) => { for (const it of items) g.add(it); return g; };
function mesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; }
const paint = (speed, out) => { const f = Math.max(0, Math.min(1, speed / VMAX)); return f < 0.5 ? out.copy(SLOW).lerp(MID, f * 2) : out.copy(MID).lerp(FAST, f * 2 - 1); };
/** Place on the ring for a distance along the road, in metres. */
const angle = (m) => -(m / LENGTH) * 2 * Math.PI;
const onRing = (obj, m, r = RING) => { const a = angle(m); obj.position.set(CX + r * Math.cos(a), GY, CZ - r * Math.sin(a)); obj.rotation.y = a; return obj; };

function carShape() {
  const s = new THREE.Shape(), L = CAR * S, H = 1.5 * S; // side view: x forwards
  const p = [[-0.5, 0.2], [-0.49, 0.62], [-0.36, 0.7], [-0.27, 1], [0.08, 1], [0.24, 0.66], [0.46, 0.55], [0.5, 0.2]];
  p.forEach(([x, y], i) => s[i ? "lineTo" : "moveTo"](x * L, y * H));
  s.closePath();
  const w = 1.9 * S, geo = new THREE.ExtrudeGeometry(s, { depth: w - 0.012, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 2 });
  geo.translate(0, 0, -(w - 0.012) / 2);
  geo.rotateY(Math.PI / 2); // forwards is now -z, so that an object turned by "angle" drives clockwise
  return geo;
}
const arrow = (r, from, to, y, color, width) => { // flat arrow along a circle, from one angle to another
  const s = new THREE.Shape(), n = 40, way = Math.sign(to - from), tip = 0.17 / r;
  for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n; s[i ? "lineTo" : "moveTo"]((r + width) * Math.cos(a), (r + width) * Math.sin(a)); }
  s.lineTo((r + width * 2.6) * Math.cos(to), (r + width * 2.6) * Math.sin(to));
  s.lineTo(r * Math.cos(to + way * tip), r * Math.sin(to + way * tip));
  s.lineTo((r - width * 2.6) * Math.cos(to), (r - width * 2.6) * Math.sin(to));
  for (let i = n; i >= 0; i--) { const a = from + ((to - from) * i) / n; s.lineTo((r - width) * Math.cos(a), (r - width) * Math.sin(a)); }
  const m = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: 40 }), createSurfaceMaterial("clayDark", { tintHex: color, lockColor: true }));
  m.rotation.x = -Math.PI / 2; m.position.set(CX, y, CZ);
  return m;
};

function makeBoard() {
  const c = document.createElement("canvas"), k = c.getContext("2d");
  c.width = 1120; c.height = 880;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.2), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.z = 0.046;
  const X0 = 190, X1 = 1070, Y0 = 720, Y1 = 170, ink = new THREE.Color();
  const say = (text, x, y, color = "#4a4d52", align = "left", font = "600 38px sans-serif") => { k.font = font; k.fillStyle = color; k.textAlign = align; k.fillText(text, x, y); };
  const base = () => { k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, 1120, 880); k.textBaseline = "middle"; k.lineJoin = k.lineCap = "round"; };
  const rule = (x0, y0, x1, y1, color = "#d4d1c7", w = 2) => { k.strokeStyle = color; k.lineWidth = w; k.beginPath(); k.moveTo(x0, y0); k.lineTo(x1, y1); k.stroke(); };
  let done = 0, page = -1;
  const clockText = (t) => { k.fillStyle = "#fbfaf6"; k.fillRect(0, 20, 400, 118); say(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")} min`, 60, 78, "#33363b", "left", "700 66px sans-serif"); };
  return {
    group: add(new THREE.Group(), boxPlate({ w: 2.94, h: 2.34, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel),
    /** Place on the ring against time: one line for each car. Only the new part is drawn. */
    paths(r, t, fresh) {
      const now = Math.min(SECONDS / PAGE - 1, Math.floor(t / PAGE));
      const x = (s) => X0 + ((X1 - X0) * (s - now * PAGE)) / PAGE, y = (m) => Y0 - ((Y0 - Y1) * m) / LENGTH;
      if (fresh || now !== page) {
        base(); page = now; done = now * PAGE * HZ;
        rule(X0, Y0, X1, Y0); rule(X0, Y1, X0, Y0);
        for (let m = now * 2; m <= now * 2 + 2; m++) say(`${m} min`, x(m * 60) - (m === now * 2 + 2 ? 30 : 0), Y0 + 44, undefined, "center");
        say("Each line is one car", 440, 58); say("blue: fast", 440, 108, "#2450d6"); say("orange: slow", 680, 108, "#c94813");
        say("Time", (X0 + X1) / 2, 830, undefined, "center");
        k.save(); k.translate(120, (Y0 + Y1) / 2); k.rotate(-Math.PI / 2); say("Place on the ring  →", 0, 0, undefined, "center"); k.restore();
      }
      k.lineWidth = 5;
      const step = 5; // one point per second
      for (; (done + step) / HZ <= t; done += step) for (let i = 0; i < r.cars; i++) {
        const a = r.places[done][i], b = r.places[done + step][i], turn = Math.floor(a / LENGTH) * LENGTH;
        k.strokeStyle = `#${paint(r.speeds[done][i], ink).getHexString()}`;
        k.beginPath(); k.moveTo(x(done / HZ), y(a - turn)); k.lineTo(x((done + step) / HZ), y(Math.min(LENGTH, b - turn))); k.stroke();
      }
      clockText(t);
      map.needsUpdate = true;
    },
    /** Speed of three cars at the start of the drive. */
    dips(r, t) {
      const end = DIPS, x = (s) => X0 + ((X1 - X0) * s) / end, y = (v) => Y0 - ((Y0 - Y1 - 20) * v * 3.6) / 40;
      base();
      for (const v of [0, 20, 40]) { rule(X0, y(v / 3.6), X1, y(v / 3.6)); say(`${v}`, X0 - 18, y(v / 3.6), undefined, "right"); }
      for (const s of [0, 20, 40, 60, 80]) say(`${s} s`, x(s), Y0 + 44, undefined, "center");
      [["#8d9198", 5], ["#2450d6", 10], ["#d9531a", 15]].forEach(([color, back], n) => {
        k.strokeStyle = color; k.lineWidth = 8; k.beginPath();
        for (let q = 0; q <= Math.min(t, end) * HZ; q++) k[q ? "lineTo" : "moveTo"](x(q / HZ), y(Math.max(0, r.speeds[q][r.cars - back])));
        k.stroke();
        say(`${back} cars back`, 420 + n * 235, 78, color, "left", "700 34px sans-serif");
      });
      clockText(t); say("Speed in km/h", (X0 + X1) / 2, 830, undefined, "center");
      map.needsUpdate = true;
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  stage.root.add(baseMount({ y: GY - 0.2, radius: 2.5 }));

  const flat = (inner, outer, y, mat) => { const m = mesh(new THREE.CylinderGeometry(outer, outer, 0.1, 128), mat); m.position.set(CX, y - 0.05, CZ); return m; };
  const asphalt = createSurfaceMaterial("graphite", { tintHex: 0x4a4d55, lockColor: true, roughness: 0.95 });
  const line = createSurfaceMaterial("clayLight", { tintHex: 0xe9e7df, lockColor: true });
  const edge = (r) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.007, 8, 160), line); m.rotation.x = Math.PI / 2; m.position.set(CX, GY + 0.002, CZ); return m; };
  const road = add(new THREE.Group(), flat(0, RING + 0.17, GY, asphalt), flat(0, RING - 0.17, GY + 0.025, createSurfaceMaterial("clayMid", { tintHex: 0xa9b79a, lockColor: true, roughness: 0.95 })), edge(RING + 0.14), edge(RING - 0.145));
  stage.registerPart("road", road, { anchor: [CX, GY, CZ], accent: "cobalt" });

  const way = add(new THREE.Group(), arrow(RING - 0.55, 2.7, 0.75, GY + 0.03, 0xf4f2ea, 0.045));
  const back = new THREE.Group(), backArrow = arrow(RING - 0.33, -0.2, 0.32, GY + 0.03, 0xe0531a, 0.032);
  backArrow.position.set(0, GY + 0.03, 0); back.position.set(CX, 0, CZ);
  way.add(add(back, backArrow));
  stage.registerPart("way", way, { anchor: [CX, GY, CZ - RING + 0.55], accent: "cobalt" });

  const MAX = 40, bodies = new THREE.InstancedMesh(carShape(), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }), MAX);
  bodies.castShadow = true; bodies.frustumCulled = false;
  stage.registerPart("cars", add(new THREE.Group(), bodies), { anchor: [CX, GY, CZ + RING], accent: "cobalt" });

  // A pin over the slowest car and one over the car that starts out of its place.
  const pin = (color, h) => {
    const mat = createSurfaceMaterial("clayDark", { tintHex: color, lockColor: true, roughness: 0.4 });
    const rod = mesh(new THREE.CylinderGeometry(0.01, 0.01, h, 10), mat), ball = mesh(new THREE.SphereGeometry(0.055, 24, 18), mat);
    rod.position.y = h / 2; ball.position.y = h;
    return add(new THREE.Group(), rod, ball);
  };
  const jam = pin(0xe0531a, 0.42), nudged = pin(0xf0c02c, 0.26);
  const jamGroup = add(new THREE.Group(), jam);
  stage.registerPart("jam", jamGroup, { anchor: [0.05, 0.42, 0], accent: "orange" });
  stage.registerPart("nudged", nudged, { anchor: [0.05, 0.26, 0], accent: "gold" });

  // The pins move all the time, so their label has a fixed place below the ring. There it covers no car and no graph.
  stage.registerPart("key", new THREE.Group(), { anchor: [CX + 1.1, GY - 0.1, CZ + 1.89], accent: "orange" });

  const board = makeBoard();
  board.group.position.set(-2.72, 0.1, -0.5);
  board.group.scale.setScalar(1.14);
  board.group.rotation.set(-0.42, 0.24, 0, "YXZ");
  const legs = add(new THREE.Group(), ...[-0.95, 0.95].map((x) => strut({ from: [-2.72 + x, -0.7, -0.25 - x * 0.23], to: [-2.72 + x, GY - 0.2, -0.5 - x * 0.23], r: 0.035, tone: "clayDark" })));
  stage.registerPart("board", add(new THREE.Group(), board.group, legs), { anchor: [-2.72, 1.3, -0.8], accent: "orange" });

  stage.registerPart("dips", new THREE.Group(), { anchor: [-2.72, 1.3, -0.8], accent: "orange" });

  let dips = false, key = "", clock = -START, drawn = -1, r = null;
  const m4 = new THREE.Matrix4(), put = new THREE.Object3D(), ink = new THREE.Color();

  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    // The empty part "dips" asks the board for the speed graph.
    setReveal: (ids) => { const next = Boolean(ids?.includes("dips")); if (next !== dips) { dips = next; drawn = -1; clock = -START; } stage.setReveal(ids ?? null); },
    setCamera: (preset, zoom) => stage.goToCamera(preset || "hero", zoom),
    resetCamera: () => stage.resetCamera(),
    setTheme: (theme) => stage.setTheme(theme === "dark" ? "dark" : "light"),
    resize: () => stage.resize(),
    getCalloutPos: (id) => stage.projectAnchor(id),
    update(dt, sim = {}, params, step) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      if (sim.variant) {
        const next = `${sim.variant}:${sim.cars}:${sim.nudgeCm}:${step ?? 0}`;
        if (next !== key) { key = next; clock = -START; drawn = -1; r = run(sim.variant, sim.cars, sim.nudgeCm); bodies.count = r.cars; }
      }
      if (r) {
        clock += d;
        const end = dips ? DIPS : SECONDS;
        if (clock * RATE > end + HOLD * RATE) { clock = -START; drawn = -1; }
        const t = Math.max(0, Math.min(end, clock * RATE)), q = Math.min(SECONDS * HZ - 1, Math.floor(t * HZ)), f = t * HZ - q;
        let slow = 99, at = 0;
        for (let i = 0; i < r.cars; i++) {
          const m = r.places[q][i] + (r.places[q + 1][i] - r.places[q][i]) * f, v = r.speeds[q][i] + (r.speeds[q + 1][i] - r.speeds[q][i]) * f;
          onRing(put, m - CAR / 2); put.updateMatrix(); m4.copy(put.matrix);
          bodies.setMatrixAt(i, m4); bodies.setColorAt(i, paint(v, ink));
          if (i === 0) onRing(nudged, m - CAR / 2);
          if (v < slow) { slow = v; at = m; }
        }
        bodies.instanceMatrix.needsUpdate = true; bodies.instanceColor.needsUpdate = true;
        jam.visible = sim.jam === 1;
        back.visible = slow < 1.5; // m/s
        back.rotation.y = angle(at - CAR / 2);
        onRing(jamGroup, at - CAR / 2, RING - 0.02);
        const id = Math.floor(t);
        if (id !== drawn) { if (dips) board.dips(r, t); else board.paths(r, t, drawn < 0 || id < drawn); drawn = id; }
      }
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
