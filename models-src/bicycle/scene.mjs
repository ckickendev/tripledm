import * as THREE from "three";
import {
  addArchitecturalEdges, baseMount, boxPlate, createStudioStage, createSurfaceMaterial, strut,
} from "visualize-engine";

/**
 * Benchmark bicycle of Meijaard et al. (2007), table 1, drawn at 2 units per metre:
 * wheelbase 1.02 m, wheel radii 0.30 and 0.35 m, trail 0.08 m, steer axis tilted 18 degrees.
 * x is forward, y is up, z is the rider's right. Lean, steer and heading come from model.mjs.
 * Frame tubes, the wooden rider, the road tiles and the final tumble are illustrative.
 */
const S = 2, GY = -1.8, W = 1.02, RR = 0.3, RF = 0.35, TRAIL = 0.08, TILT = Math.PI / 10;
const DISC = 2.75, TILE = 0.5, RAD = Math.PI / 180, PRE = 1.0, HZ = 60;
const AXIS = new THREE.Vector3(-Math.sin(TILT), Math.cos(TILT), 0);
const axisAt = (h, z = 0) => [W + TRAIL - h * Math.tan(TILT), h, z]; // point on the steer axis at height h
const RIM = (w) => ({ tintHex: w, lockColor: true });

const CAMERA_PRESETS = {
  hero: { position: [7.2, 2.9, 7.4], target: [-0.45, 0.12, 0.45], zoom: 0.8 },
  front: { position: [9.2, 2.2, 5.0], target: [0, 0.15, 0], zoom: 0.9 },
  side: { position: [2.0, 1.4, 10.0], target: [0.2, 0.05, 0], zoom: 1.02 },
  wide: { position: [6.4, 4.2, 7.6], target: [-0.45, 0.1, 0.45], zoom: 0.8 },
};

const v3 = (p) => new THREE.Vector3(p[0] * S, p[1] * S, (p[2] ?? 0) * S);
const u = (p) => [p[0] * S, p[1] * S, (p[2] ?? 0) * S];
function add(group, ...items) { for (const it of items) group.add(it); return group; }
function mesh(geo, mat, edges = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  if (edges) addArchitecturalEdges(m, edges);
  return m;
}
const tube = (a, b, r, tone = "clayMid", opts = {}) => strut({ from: u(a), to: u(b), r: r * S, tone, segments: 20, ...opts });
function ball(p, r, mat) { const m = mesh(new THREE.SphereGeometry(r * S, 24, 18), mat); m.position.copy(v3(p)); return m; }
function limb(a, b, ra, rb, mat) {
  const A = v3(a), B = v3(b), d = B.clone().sub(A);
  const m = mesh(new THREE.CylinderGeometry(rb * S, ra * S, d.length(), 24), mat);
  m.position.copy(A).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}
// Two-bone reach: where the knee or elbow goes. side = +1 bends forward, -1 bends back.
function bend(a, b, l1, l2, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy), l1 + l2 - 1e-3);
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  return [a[0] + (dx * k - side * dy * h) / d, a[1] + (dy * k + side * dx * h) / d, (a[2] + b[2]) / 2];
}

function makeWheel(r) {
  const g = new THREE.Group();
  const R = r * S;
  g.add(mesh(new THREE.TorusGeometry(R - 0.04, 0.04, 16, 96), createSurfaceMaterial("graphite", { ...RIM(0x26282c), roughness: 0.75 })));
  g.add(mesh(new THREE.TorusGeometry(R - 0.09, 0.022, 12, 96), createSurfaceMaterial("clayLight", { roughness: 0.35, metalness: 0.4 })));
  const hub = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.17, 24), createSurfaceMaterial("graphite", { metalness: 0.5 }), 40);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  const N = 28, len = R - 0.1;
  const spokes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0055, 0.0055, 1, 6), createSurfaceMaterial("clayDark", { metalness: 0.5 }), N);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, z = i % 2 ? 0.065 : -0.065, b = a + (i % 4 < 2 ? 0.35 : -0.35);
    const p = new THREE.Vector3(0.04 * Math.cos(b), 0.04 * Math.sin(b), z), q = new THREE.Vector3(len * Math.cos(a), len * Math.sin(a), 0);
    const d = q.clone().sub(p), L = d.length();
    spokes.setMatrixAt(i, new THREE.Matrix4().compose(p.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), new THREE.Vector3(1, L, 1)));
  }
  spokes.castShadow = true;
  g.add(spokes);
  const mark = mesh(new THREE.BoxGeometry(0.15, 0.06, 0.03), createSurfaceMaterial("clayLight", RIM(0xe8792b))); // makes the spin visible
  mark.position.set(0, len * 0.72, 0);
  g.add(mark);
  return g;
}

function makeRoad() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const k = c.getContext("2d");
  k.fillStyle = "#d9d7d0"; k.fillRect(0, 0, 256, 256);
  k.fillStyle = "#cfcdc5"; k.fillRect(0, 0, 128, 128); k.fillRect(128, 128, 128, 128);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const geo = new THREE.CircleGeometry(DISC, 96).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, uv = geo.attributes.uv, P = 2 * TILE * S;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / P, pos.getZ(i) / P);
  map.matrixAutoUpdate = true;
  const top = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
  top.receiveShadow = true;
  top.position.y = GY;
  const rim = mesh(new THREE.CylinderGeometry(DISC + 0.06, DISC + 0.1, 0.16, 96, 1, false), createSurfaceMaterial("clayMid"), 30);
  rim.position.y = GY - 0.084;
  // The texture shows the ground point under the scene point: uv = (scene - shift) / P
  return { group: add(new THREE.Group(), rim, top), shift: (x, z) => map.offset.set((-x * S / P) % 1, (-z * S / P) % 1) };
}

function makeBoard() {
  const c = document.createElement("canvas");
  c.width = 1280; c.height = 360;
  const k = c.getContext("2d");
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const X0 = 215, X1 = 1235, MID = 180, SPAN = 118, TOP = 15; // TOP: degrees at the outer lines
  const x = (t) => X0 + ((X1 - X0) * t) / 10, y = (d) => MID - (Math.max(-20, Math.min(20, d)) / TOP) * SPAN;
  const group = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 1.04), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.z = 0.046;
  add(group, boxPlate({ w: 3.84, h: 1.18, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel);
  return {
    group,
    draw(path, t) {
      k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, 1280, 360);
      k.lineWidth = 2; k.strokeStyle = "#cfccc2"; k.fillStyle = "#4a4d52"; k.textBaseline = "middle";
      k.font = "600 34px sans-serif"; k.textAlign = "right";
      for (const [d, label] of [[TOP, "15° right"], [0, "upright"], [-TOP, "15° left"]]) {
        k.beginPath(); k.moveTo(X0, y(d)); k.lineTo(X1, y(d)); k.stroke();
        k.fillText(label, X0 - 14, y(d));
      }
      k.font = "600 32px sans-serif"; k.textAlign = "right";
      k.fillText("Lean for 10 seconds after the push", X1, 338);
      const n = Math.min(path.lean.length - 1, Math.floor(t * HZ));
      if (n < 1) return void (map.needsUpdate = true);
      k.save(); k.beginPath(); k.rect(X0, 8, X1 - X0 + 14, 312); k.clip();
      k.strokeStyle = "#d9601c"; k.lineWidth = 9; k.lineJoin = k.lineCap = "round"; k.beginPath();
      for (let i = 0; i <= n; i++) k[i ? "lineTo" : "moveTo"](x(i / HZ), y(path.lean[i]));
      k.stroke();
      k.fillStyle = "#d9601c"; k.beginPath(); k.arc(x(n / HZ), y(path.lean[n]), 13, 0, 7); k.fill();
      k.restore();
      map.needsUpdate = true;
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  stage.root.add(baseMount({ y: GY - 0.17, radius: 3.6 }));
  const road = makeRoad();
  stage.registerPart("road", road.group, { anchor: [-1.7, GY, 1.4], accent: "cobalt" });

  // Every bike part gets the same pose: yaw on the road, then lean about the line between the tyres.
  const posed = [], steered = [];
  const part = (id, opts, isSteered) => {
    const root = new THREE.Group(), lean = new THREE.Group(), inner = new THREE.Group();
    root.position.y = GY;
    root.add(lean);
    lean.add(inner);
    if (isSteered) { inner.position.copy(v3(axisAt(0))); steered.push(inner); }
    posed.push({ root, lean });
    const body = new THREE.Group();
    if (isSteered) body.position.copy(v3(axisAt(0))).negate();
    inner.add(body);
    stage.registerPart(id, root, opts);
    return body;
  };

  const BB = [0.43, 0.28, 0], SEAT = [0.235, 0.84, 0], FH = [W, RF, 0];
  const frame = part("frame", { anchor: [-0.1, 1.45, 0.05], accent: "cobalt" });
  add(frame,
    tube(BB, SEAT, 0.016), tube([0.255, 0.785, 0], axisAt(0.84), 0.016), tube(BB, axisAt(0.74), 0.019),
    tube(axisAt(0.7), axisAt(0.875), 0.023, "clayDark"),
    tube(SEAT, [0.205, 0.925, 0], 0.012, "graphite"),
  );
  for (const z of [-0.045, 0.045]) add(frame, tube([0, RR, z], [BB[0], BB[1], z * 0.6], 0.009), tube([0, RR, z], [0.255, 0.785, z * 0.35], 0.008));
  const saddle = mesh(new THREE.CapsuleGeometry(0.075 * S, 0.14 * S, 8, 24), createSurfaceMaterial("graphite", { roughness: 0.7 }));
  saddle.rotation.z = Math.PI / 2; saddle.scale.set(0.42, 1, 0.85); saddle.position.copy(v3([0.21, 0.935, 0]));
  const ring = mesh(new THREE.TorusGeometry(0.085 * S, 0.012, 10, 56), createSurfaceMaterial("graphite", { metalness: 0.5 }));
  ring.position.copy(v3([BB[0], BB[1], 0.05]));
  const PED = [[BB[0] + 0.17, BB[1], 0.12], [BB[0] - 0.17, BB[1], -0.12]];
  add(frame, saddle, ring, tube([BB[0], BB[1], -0.075], [BB[0], BB[1], 0.075], 0.02, "graphite"));
  for (const p of PED) {
    const pedal = boxPlate({ w: 0.18, h: 0.035, d: 0.16, tone: "graphite", bevel: 0.01 });
    pedal.position.copy(v3(p));
    const z = Math.sign(p[2]) * 0.07;
    add(frame, tube([BB[0], BB[1], z], [p[0], p[1], z], 0.009, "graphite"), tube([p[0], p[1], z], p, 0.006, "graphite"), pedal);
  }

  const rear = part("rear", { anchor: [-0.1, 0.9, 0.1], accent: "gold" });
  const rearWheel = makeWheel(RR); rearWheel.position.copy(v3([0, RR, 0])); rear.add(rearWheel);

  const frontPart = part("front", { anchor: [2.04, 1.3, 0.05], accent: "orange" }, true);
  const frontWheel = makeWheel(RF); frontWheel.position.copy(v3(FH)); frontPart.add(frontWheel);
  const bars = part("bars", { anchor: [1.45, 2.06, 0.45], accent: "orange" }, true);
  add(bars, tube(axisAt(0.7), axisAt(1.0), 0.014, "graphite"), tube([...axisAt(0.7).slice(0, 2), -0.055], [...axisAt(0.7).slice(0, 2), 0.055], 0.016, "clayDark"));
  for (const z of [-0.055, 0.055]) add(bars, tube([...axisAt(0.7).slice(0, 2), z], [axisAt(0.45)[0], 0.45, z], 0.011, "clayDark"), tube([axisAt(0.45)[0], 0.45, z], [FH[0], FH[1], z], 0.01, "clayDark"));
  const barTop = axisAt(1.0), grip = createSurfaceMaterial("graphite", RIM(0xe8792b));
  add(bars, tube([barTop[0], 1.0, -0.12], [barTop[0], 1.0, 0.12], 0.012, "graphite"));
  for (const s of [-1, 1]) add(bars, tube([barTop[0], 1.0, 0.12 * s], [barTop[0] - 0.05, 1.03, 0.22 * s], 0.012, "graphite"), limb([barTop[0] - 0.05, 1.03, 0.215 * s], [barTop[0] - 0.13, 1.03, 0.29 * s], 0.017, 0.017, grip));

  // A clamp across the headset appears only in the locked variant.
  const lock = part("lock", { anchor: [1.6, 1.8, 0.1], accent: "ember" });
  const clampBody = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 28), createSurfaceMaterial("clayDark", RIM(0xc23b2a)), 30);
  clampBody.position.copy(v3(axisAt(0.9))); clampBody.rotation.z = TILT;
  lock.add(clampBody);

  // The wooden rider is one rigid piece with the frame.
  const rider = part("rider", { anchor: [0.5, 2.75, 0.3], accent: "gold" });
  const wood = createSurfaceMaterial("clayMid", { finish: "woodGrain", ...RIM(0xcfa473), darkTintHex: 0xb98d5d, roughness: 0.6 });
  const joint = createSurfaceMaterial("clayDark", { ...RIM(0xa97c4e), darkTintHex: 0x94693f, roughness: 0.6 });
  const hip = [0.2, 1.03, 0], chest = [0.27, 1.36, 0], neck = [0.3, 1.53, 0];
  const pelvis = ball(hip, 0.115, wood); pelvis.scale.set(0.9, 0.75, 1.2);
  const torso = mesh(new THREE.CapsuleGeometry(0.115 * S, 0.2 * S, 10, 28), wood); torso.scale.set(0.8, 1, 1.3);
  torso.position.copy(v3([0.253, 1.31, 0])); torso.rotation.z = -0.2;
  const head = ball([0.33, 1.68, 0], 0.095, wood); head.scale.set(0.95, 1.2, 0.85);
  add(rider, pelvis, torso, limb(hip, chest, 0.075, 0.08, joint), limb(neck, [0.32, 1.62, 0], 0.035, 0.035, joint), head);
  for (const p of PED) {
    const s = Math.sign(p[2]), H = [hip[0], hip[1] - 0.02, 0.095 * s], A = [p[0] - 0.05, p[1] + 0.085, 0.125 * s];
    const K = bend(H, A, 0.42, 0.42, 1);
    const foot = mesh(new THREE.CapsuleGeometry(0.036 * S, 0.13 * S, 8, 18), wood);
    foot.rotation.z = Math.PI / 2; foot.position.copy(v3([p[0] + 0.01, p[1] + 0.047, 0.125 * s]));
    const hand = [H[0] + (K[0] - H[0]) * 0.62, H[1] + (K[1] - H[1]) * 0.62 + 0.085, H[2] + 0.02 * s];
    const SH = [0.285, 1.46, 0.185 * s], E = bend(SH, hand, 0.29, 0.27, -1);
    E[2] = 0.215 * s;
    add(rider, limb(H, K, 0.068, 0.05, wood), ball(K, 0.054, joint), limb(K, A, 0.047, 0.032, wood), ball(A, 0.036, joint), foot,
      ball(SH, 0.055, joint), limb(SH, E, 0.042, 0.035, wood), ball(E, 0.038, joint), limb(E, hand, 0.034, 0.026, wood), ball(hand, 0.036, joint));
  }

  // Steer axis carried down to the road, and the 8 cm trail between it and the tyre contact.
  const trail = part("trail", { anchor: [(W + TRAIL) * S, 0.02, 0.1], accent: "teal" });
  const teal = createSurfaceMaterial("clayDark", RIM(0x0d9488));
  add(trail, limb(axisAt(0.0), axisAt(1.22), 0.0055, 0.0055, teal), ball(axisAt(0.004), 0.017, teal), limb([W, 0.004, 0], axisAt(0.004), 0.009, 0.009, teal),
    ball([W, 0.004, 0], 0.017, createSurfaceMaterial("clayDark", RIM(0xe8792b))));

  // Push arrow
  const push = new THREE.Group(), pushMat = createSurfaceMaterial("clayDark", RIM(0x2f5fd0));
  const shaftM = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 20), pushMat), tip = mesh(new THREE.ConeGeometry(0.13, 0.24, 28), pushMat);
  shaftM.rotation.x = tip.rotation.x = Math.PI / 2; shaftM.position.z = -0.49; tip.position.z = -0.12;
  push.add(shaftM, tip);
  const pushPart = add(new THREE.Group(), push);
  stage.registerPart("push", pushPart, { anchor: [-0.28, GY + 2.9, -0.7], accent: "cobalt" });

  // Track left by the rear wheel
  const DOTS = 90, GAP = 0.05;
  const track = new THREE.InstancedMesh(new THREE.BoxGeometry(GAP * S * 0.62, 0.006, 0.05), createSurfaceMaterial("clayDark", RIM(0xd9601c)), DOTS);
  track.frustumCulled = false;
  stage.registerPart("track", add(new THREE.Group(), track), { anchor: [-1.6, GY + 0.02, 0], accent: "orange" });

  const board = makeBoard();
  board.group.position.set(-2.75, GY + 1.5, 0.55);
  for (const x of [-1.2, 1.2]) board.group.add(strut({ from: [x, -0.5, -0.06], to: [x, -1.55, -0.06], r: 0.035, tone: "clayDark" }));
  board.group.rotation.set(0, 0.74, 0, "YXZ");
  stage.registerPart("board", board.group, { anchor: [-1.5, 0.59, 0.05], accent: "orange" });

  let key = "", clock = -PRE, drawn = -1, run = null, spin = 0;

  // Road path of the rear tyre, in metres, from the model's heading rate.
  function plan(path, v) {
    const x = [0], z = [0], yaw = [0];
    for (let i = 1; i < path.lean.length; i++) {
      const a = yaw[i - 1] + (((path.turn[i] + path.turn[i - 1]) / 2) * RAD) / HZ;
      yaw.push(a); x.push(x[i - 1] + (v * Math.cos(a)) / HZ); z.push(z[i - 1] + (v * Math.sin(a)) / HZ);
    }
    const n = path.lean.length - 1;
    const fell = path.fellAt !== null;
    const way = Math.sign(path.lean[n] - path.lean[n - 1]) || 1;
    return { path, v, x, z, yaw, n, fell, end: n / HZ, way, total: n / HZ + (fell ? 2.6 : 0.6) };
  }
  function pose(t) {
    const r = run, f = Math.max(0, Math.min(r.n, t * HZ)), i = Math.min(r.n, Math.floor(f)), j = Math.min(r.n, i + 1), w = f - i;
    const at = (a) => a[i] + (a[j] - a[i]) * w;
    const p = { x: at(r.x), z: at(r.z), yaw: at(r.yaw), lean: at(r.path.lean), steer: at(r.path.steer) };
    if (t < 0) p.x = r.v * t;
    if (r.fell && t > r.end) { // illustrative tumble after the model has stopped
      const s = Math.min(1, (t - r.end) / 0.75), slide = r.v * 0.3 * (1 - (1 - s) ** 2);
      p.lean += (r.way * 62 - p.lean) * s * s;
      p.x += slide * Math.cos(p.yaw); p.z += slide * Math.sin(p.yaw);
    }
    return p;
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), none = new THREE.Vector3(0, 0, 0);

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
    update(dt, sim = {}) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      const path = sim.path;
      if (path) {
        const next = `${sim.steerFree}:${sim.speedKmh}`;
        if (next !== key) { key = next; clock = -PRE; drawn = -1; run = plan(path, sim.speedKmh / 3.6); }
      }
      if (run) {
        const before = pose(clock);
        clock += d;
        if (clock > run.total) { clock = -PRE; drawn = -1; }
        const p = pose(clock);
        const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw);
        const rx = (-W / 2) * cos, rz = (-W / 2) * sin; // rear contact on the stage, metres
        for (const { root, lean } of posed) {
          root.position.set(rx * S, GY, rz * S);
          root.rotation.y = -p.yaw;
          lean.rotation.x = p.lean * RAD;
        }
        for (const g of steered) g.quaternion.setFromAxisAngle(AXIS, -p.steer * RAD);
        if (clock >= -PRE + d) spin += Math.hypot(p.x - before.x, p.z - before.z);
        rearWheel.rotation.z = -spin / RR;
        frontWheel.rotation.z = -spin / RF;
        road.shift(rx - p.x, rz - p.z);
        clampBody.visible = !Number(sim.steerFree);

        push.visible = clock > -0.75 && clock < 0.25;
        push.position.set(-0.28, GY + 1.4 * S, -0.5 - Math.max(0, -clock) * 0.9);

        // Track dots sit at fixed road points every GAP metres behind the rear tyre.
        let shown = 0, dist = 0, last = p, tt = clock;
        let nextGap = run.v > 0 ? (((spin % GAP) + GAP) % GAP) : Infinity;
        const step = run.v > 0 ? Math.min(1 / HZ, 0.02 / run.v) : 1;
        while (shown < DOTS && run.v > 0 && dist < 2.4) {
          tt -= step;
          const o = pose(tt), seg = Math.hypot(last.x - o.x, last.z - o.z);
          while (nextGap <= dist + seg && shown < DOTS && seg > 0) {
            const f = (nextGap - dist) / seg;
            const X = (last.x + (o.x - last.x) * f - p.x + rx) * S, Z = (last.z + (o.z - last.z) * f - p.z + rz) * S;
            const inside = Math.hypot(X, Z) < DISC - 0.08;
            m4.compose(new THREE.Vector3(X, GY + 0.006, Z), q.setFromAxisAngle(Y, -o.yaw), inside ? one : none);
            track.setMatrixAt(shown++, m4);
            nextGap += GAP;
          }
          dist += seg; last = o;
          if (seg === 0 && tt < -200) break;
        }
        track.count = shown;
        track.instanceMatrix.needsUpdate = true;

        const frameNo = Math.floor(Math.max(0, Math.min(clock, run.end)) * 30);
        if (frameNo !== drawn) { board.draw(run.path, Math.max(0, Math.min(clock, run.end))); drawn = frameNo; }
      }
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
