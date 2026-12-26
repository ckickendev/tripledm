import * as THREE from "three";
import { baseMount, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";
import { forces, HZ, run, WIND } from "./model.mjs";

/**
 * The cart stays in place and the road runs under it. The propeller (17.5 feet) and the sail have the true size against each other.
 * Shape of the cart, colours, arrows, flag and propeller turning speed are drawing choices.
 */
const S = 0.47, GY = -1.8, AX = 0.62, HUB = 1.52, BLADE = 2.667 * S; // AX: rear axle, HUB: height of the shaft
const FROM = -0.75, TO = 3.35, RATE = 6, SHOW = 120, START = 1.5, HOLD = 5, MOVE = 0.35 * S;
const CAMERA_PRESETS = { hero: { position: [4.6, 2.3, 8.6], target: [-0.42, -0.42, 0], zoom: 0.9 } };
const add = (g, ...items) => { for (const it of items) g.add(it); return g; };
function mesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; }
const tint = (hex, more = {}) => createSurfaceMaterial("clayDark", { tintHex: hex, lockColor: true, ...more });
const at = (obj, x, y, z) => { obj.position.set(x, y, z); return obj; };

/** Body from round cross sections: [x, middle height, half height, half width]. */
function body() {
  const cuts = [[-0.42, 0.42, 0.02, 0.02], [-0.2, 0.42, 0.12, 0.1], [0.3, 0.42, 0.18, 0.17], [1.1, 0.4, 0.2, 0.2], [1.8, 0.36, 0.17, 0.17], [2.3, 0.31, 0.1, 0.1], [2.55, 0.28, 0.01, 0.01]];
  const curve = (k) => new THREE.CatmullRomCurve3(cuts.map((c) => new THREE.Vector3(c[0], c[k], 0)));
  const mid = curve(1), high = curve(2), wide = curve(3), NA = 60, NB = 32, pos = [], index = [];
  for (let i = 0; i <= NA; i++) for (let j = 0; j <= NB; j++) {
    const t = i / NA, a = (2 * Math.PI * j) / NB, m = mid.getPoint(t);
    pos.push(m.x, m.y + high.getPoint(t).y * Math.cos(a), wide.getPoint(t).y * Math.sin(a));
  }
  for (let i = 0; i < NA; i++) for (let j = 0; j < NB; j++) { const p = i * (NB + 1) + j, q = p + NB + 1; index.push(p, p + 1, q, p + 1, q + 1, q); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(index); geo.computeVertexNormals();
  return geo;
}
/** One blade along +y, twisted from hub to tip. */
function blade() {
  const N = 40, M = 16, pos = [], index = [];
  for (let i = 0; i <= N; i++) {
    const r = 0.06 + ((BLADE - 0.06) * i) / N, f = r / BLADE, chord = 0.15 * (0.55 + 0.9 * f) * Math.sqrt(Math.max(0.02, 1 - f ** 6)) * Math.min(1, f * 5);
    const twist = Math.atan(0.22 / Math.max(0.12, f)); // steep near the hub, flat at the tip
    for (let j = 0; j <= M; j++) {
      const a = (2 * Math.PI * j) / M, c = (chord / 2) * Math.cos(a), h = chord * 0.075 * Math.sin(a) + 0.004 * Math.sin(a);
      pos.push(c * Math.sin(twist) + h * Math.cos(twist), r, c * Math.cos(twist) - h * Math.sin(twist));
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const p = i * (M + 1) + j, q = p + M + 1; index.push(p, q, p + 1, p + 1, q, q + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(index); geo.computeVertexNormals();
  return geo;
}
function wheel(r) {
  const tyre = mesh(new THREE.TorusGeometry(r - 0.035, 0.035, 16, 48), tint(0x2c2e33, { roughness: 0.9 }));
  const rim = mesh(new THREE.CylinderGeometry(r - 0.06, r - 0.06, 0.02, 40), tint(0xd9d6cc)); rim.rotation.x = Math.PI / 2;
  const g = add(new THREE.Group(), tyre, rim);
  for (let i = 0; i < 3; i++) { const s = mesh(new THREE.BoxGeometry(2 * r - 0.1, 0.022, 0.034), tint(0x6b6e75)); s.rotation.z = (i * Math.PI) / 3; g.add(s); }
  return g;
}

function makeBoard() {
  const c = document.createElement("canvas"), k = c.getContext("2d");
  c.width = 1120; c.height = 880;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.2), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.z = 0.046;
  const X0 = 170, X1 = 1060, Y0 = 720, Y1 = 190;
  const say = (text, x, y, color = "#4a4d52", align = "left", font = "600 40px sans-serif") => { k.font = font; k.fillStyle = color; k.textAlign = align; k.fillText(text, x, y); };
  const base = () => { k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, 1120, 880); k.textBaseline = "middle"; k.lineJoin = k.lineCap = "round"; };
  const rule = (x0, y0, x1, y1, color = "#d4d1c7", w = 2) => { k.strokeStyle = color; k.lineWidth = w; k.beginPath(); k.moveTo(x0, y0); k.lineTo(x1, y1); k.stroke(); };
  return {
    group: add(new THREE.Group(), boxPlate({ w: 2.94, h: 2.34, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel),
    /** Speed of the cart against time, with the speed of the wind. */
    speed(r, t) {
      base();
      const x = (s) => X0 + ((X1 - X0) * s) / SHOW, y = (v) => Y0 - ((Y0 - Y1) * v * 3.6) / 60;
      for (const v of [0, 20, 40, 60]) { rule(X0, y(v / 3.6), X1, y(v / 3.6)); say(`${v}`, X0 - 18, y(v / 3.6), undefined, "right"); }
      for (const s of [0, 60, 120]) say(`${s} s`, x(s) - (s === 120 ? 20 : 0), Y0 + 46, undefined, "center");
      k.setLineDash([20, 14]); rule(X0, y(WIND), X1, y(WIND), "#2450d6", 7); k.setLineDash([]);
      say("wind", X1 - 8, y(WIND) + 36, "#2450d6", "right");
      k.strokeStyle = "#d9531a"; k.lineWidth = 11; k.beginPath();
      for (let q = 0; q <= t * HZ; q += 5) k[q ? "lineTo" : "moveTo"](x(q / HZ), y(r.speeds[q]));
      k.stroke();
      const v = r.speeds[Math.floor(t * HZ)];
      k.fillStyle = "#d9531a"; k.beginPath(); k.arc(x(t), y(v), 15, 0, 7); k.fill();
      say(`${Math.round(v * 3.6)} km/h`, X0, 90, "#c94813", "left", "700 80px sans-serif");
      say("cart", 560, 72, "#c94813"); say(`${(v / WIND).toFixed(1)} times the wind`, 560, 122);
      say("Speed in km/h", (X0 + X1) / 2, 832, undefined, "center");
      map.needsUpdate = true;
    },
    /** The forces along the road right now, from the model. */
    forces(f, v) {
      base();
      say("Forces on the cart now", 60, 78, "#33363b", "left", "700 52px sans-serif");
      const rows = [["Propeller pushes", f.push, "#2450d6"], ["Wheels brake", -f.wheels, "#d9531a"], ["Air and rolling brake", -(f.drag + f.roll), "#8d9198"]];
      rows.forEach(([name, n, color], i) => {
        const y = 190 + i * 172;
        say(name, 60, y); say(`${Math.max(0, Math.round(n))} N`, 1060, y, undefined, "right");
        k.fillStyle = "#e9e6dc"; k.fillRect(60, y + 34, 1000, 62);
        k.fillStyle = color; k.fillRect(60, y + 34, Math.max(0, Math.min(1000, (n / 500) * 1000)), 62);
      });
      const sum = f.push + f.wheels + f.drag + f.roll;
      say(v < 0.05 ? "The cart stands still." : sum > 2 ? "The push wins: it speeds up." : sum < -2 ? "The brakes win: it slows down." : "In balance: the speed stays.", 60, 772, "#33363b", "left", "700 48px sans-serif");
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

  const long = TO - FROM, slab = mesh(new THREE.BoxGeometry(long, 0.12, 1.7), tint(0x6d7078, { roughness: 0.95 }));
  at(slab, (FROM + TO) / 2, GY - 0.06, 0);
  const DASH = 6, dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.012, 0.07), tint(0xf6f3ea), DASH * 2);
  dashes.frustumCulled = false; dashes.receiveShadow = true;
  stage.registerPart("road", add(new THREE.Group(), slab, dashes), { anchor: [TO - 0.2, GY, 0.8], accent: "cobalt" });

  const white = tint(0xf1eee4, { roughness: 0.35 }), dark = tint(0x3a3d44, { roughness: 0.5 });
  const wheels = [[AX, 0.3, 0.52], [AX, 0.3, -0.52], [AX + 2.05, 0.2, 0]].map(([x, r, z]) => at(wheel(r), x, GY + r, z));
  const glass = mesh(new THREE.SphereGeometry(0.17, 32, 24), tint(0x24272d, { roughness: 0.15 })); glass.scale.set(1.9, 0.8, 0.85);
  const cart = add(new THREE.Group(), at(mesh(body(), white), AX, GY, 0), at(glass, AX + 1.25, GY + 0.54, 0),
    strut({ from: [AX, GY + 0.3, -0.5], to: [AX, GY + 0.3, 0.5], r: 0.03, tone: "clayDark" }),
    strut({ from: [AX + 2.05, GY + 0.2, 0], to: [AX + 1.95, GY + 0.34, 0], r: 0.03, tone: "clayDark" }),
    ...wheels);
  for (const z of [0.09, -0.09]) cart.add(strut({ from: [AX + 0.42, GY + 0.5, z], to: [AX + 0.1, GY + HUB, 0], r: 0.028, tone: "clayDark" }));
  cart.add(strut({ from: [AX - 0.1, GY + 0.5, 0], to: [AX + 0.02, GY + HUB, 0], r: 0.028, tone: "clayDark" }));
  stage.registerPart("cart", cart, { anchor: [AX + 1.6, GY + 0.55, 0.15], accent: "gold" });

  const turn = add(new THREE.Group(), mesh(blade(), tint(0xe0531a, { roughness: 0.4 }))), other = mesh(blade(), tint(0xe0531a, { roughness: 0.4 }));
  other.rotation.x = Math.PI; turn.add(other);
  const cone = mesh(new THREE.SphereGeometry(0.1, 28, 20), dark); cone.scale.x = 1.5; turn.add(cone);
  at(turn, AX - 0.12, GY + HUB, 0);
  const rim = mesh(new THREE.TorusGeometry(BLADE, 0.006, 8, 120), tint(0xb9b5aa)); rim.rotation.y = Math.PI / 2; rim.castShadow = false;
  const shaft = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.4, 20), dark); shaft.rotation.z = Math.PI / 2;
  const rotor = add(new THREE.Group(), turn, at(rim, AX - 0.12, GY + HUB, 0), at(shaft, AX + 0.05, GY + HUB, 0));
  stage.registerPart("rotor", rotor, { anchor: [AX - 0.12, GY + HUB + BLADE * 0.72, BLADE * -0.69], accent: "orange" });

  const chain = new THREE.Group(), gold = tint(0xe5b32a, { roughness: 0.4 });
  for (const [y, r] of [[0.3, 0.13], [HUB, 0.09]]) { const s = mesh(new THREE.CylinderGeometry(r, r, 0.03, 32), gold); s.rotation.x = Math.PI / 2; chain.add(at(s, AX + 0.16, GY + y, 0.2)); }
  const link = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.055, 0.03), gold, 36); link.frustumCulled = false; link.castShadow = true;
  chain.add(link);
  stage.registerPart("chain", chain, { anchor: [AX + 0.25, GY + 1.36, 0.2], accent: "gold" });

  const side = Math.sqrt(Math.PI) * BLADE, cloth = new THREE.PlaneGeometry(side, side, 24, 24), p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.22 * (1 - (2 * p.getX(i) / side) ** 2) * (1 - 0.5 * (2 * p.getY(i) / side) ** 2));
  cloth.computeVertexNormals();
  const sheet = mesh(cloth, new THREE.MeshStandardMaterial({ color: 0xe0531a, roughness: 0.7, side: THREE.DoubleSide })); sheet.rotation.y = Math.PI / 2;
  const sail = add(new THREE.Group(), at(sheet, AX + 0.1, GY + HUB + 0.1, 0),
    strut({ from: [AX + 0.06, GY + 0.5, 0], to: [AX + 0.06, GY + HUB + 0.12 + side / 2, 0], r: 0.03, tone: "clayDark" }),
    ...[1, -1].map((e) => strut({ from: [AX + 0.08, GY + HUB + 0.1 + (e * side) / 2, -side / 2], to: [AX + 0.08, GY + HUB + 0.1 + (e * side) / 2, side / 2], r: 0.02, tone: "clayDark" })));
  stage.registerPart("sail", sail, { anchor: [AX + 0.2, GY + HUB + 0.8, -side / 2 + 0.1], accent: "orange" });

  const pole = strut({ from: [AX + 2.02, GY + 0.42, 0], to: [AX + 2.02, GY + 1.12, 0], r: 0.014, tone: "clayDark" });
  const cloth2 = mesh(new THREE.ConeGeometry(0.085, 0.62, 28), tint(0xf07a2a)), sock = new THREE.Group();
  cloth2.rotation.z = -Math.PI / 2; cloth2.position.x = 0.31; at(add(sock, cloth2), AX + 2.02, GY + 1.08, 0);
  stage.registerPart("flag", add(new THREE.Group(), pole, sock), { anchor: [AX + 2.05, GY + 1.16, 0], accent: "orange" });

  // Arrows that float with the wind: they always point downwind, and slide past the cart.
  const tip = new THREE.Shape(); [[-0.2, -0.018], [0.04, -0.018], [0.04, -0.06], [0.2, 0], [0.04, 0.06], [0.04, 0.018], [-0.2, 0.018]].forEach(([x, y], i) => tip[i ? "lineTo" : "moveTo"](x, y)); tip.closePath();
  const spots = [[0, 1.05, 0.75], [0.31, 2.25, 0.5], [0.58, 0.75, -0.75], [0.12, 2.65, -0.3], [0.8, 1.6, 0.72], [0.45, 1.75, -0.72], [0.7, 2.45, 0.1], [0.92, 1.2, -0.7]];
  const puffs = new THREE.InstancedMesh(new THREE.ExtrudeGeometry(tip, { depth: 0.03, bevelEnabled: false }), tint(0x2450d6), spots.length); puffs.frustumCulled = false;
  stage.registerPart("wind", add(new THREE.Group(), puffs), { anchor: [TO - 0.4, GY + 2.3, 0.5], accent: "cobalt" });

  const board = makeBoard();
  at(board.group, -2.55, 0.02, -0.35); board.group.rotation.y = 0.42;
  for (const x of [-0.95, 0.95]) board.group.add(strut({ from: [x, -1.05, -0.06], to: [x, GY - 0.22, -0.06], r: 0.035, tone: "clayDark" }));
  stage.registerPart("board", board.group, { anchor: [0, 1.17, 0.05], accent: "orange" });
  stage.registerPart("forces", new THREE.Group(), { anchor: [-2.55, 1.1, 0], accent: "orange" }); // empty: asks the board for the forces

  let bars = false, key = "", clock = -START, drawn = "", r = null, road = 0, air = 0, lean = 1;
  const put = new THREE.Object3D(), wrap = (x) => x - Math.floor(x);
  /** Size of a moving thing: it shrinks away at both ends of the road. */
  const fade = (f, edge) => Math.max(0.001, Math.min(1, f / edge, (1 - f) / edge));

  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    setReveal: (ids) => { bars = Boolean(ids?.includes("forces")); drawn = ""; stage.setReveal(ids ?? null); },
    setCamera: (preset, zoom) => stage.goToCamera(preset || "hero", zoom),
    resetCamera: () => stage.resetCamera(),
    setTheme: (theme) => stage.setTheme(theme === "dark" ? "dark" : "light"),
    resize: () => stage.resize(),
    getCalloutPos: (id) => stage.projectAnchor(id),
    update(dt, sim = {}, params, step) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      if (sim.variant) {
        const next = `${sim.variant}:${sim.gearCm}:${sim.effPct}:${step ?? 0}`;
        if (next !== key) { key = next; clock = -START; drawn = ""; r = run(sim.variant, sim.gearCm, sim.effPct); }
        for (const o of [turn, rim, shaft, ...chain.children]) o.visible = sim.prop === 1;
        for (const o of sail.children) o.visible = sim.prop !== 1;
      }
      if (r) {
        clock += d;
        if (clock * RATE > SHOW + HOLD * RATE) { clock = -START; drawn = ""; }
        const t = Math.max(0, Math.min(SHOW, clock * RATE)), v = r.speeds[Math.floor(t * HZ)];
        road += v * d * MOVE; air += (WIND - v) * d * MOVE;
        for (let i = 0; i < DASH * 2; i++) {
          const f = wrap((i % DASH) / DASH - road / long), size = 0.36 * fade(f, 0.05);
          put.position.set(FROM + f * long, GY + 0.004, i < DASH ? 0.72 : -0.72); put.rotation.set(0, 0, 0); put.scale.set(size, 1, 1); put.updateMatrix(); dashes.setMatrixAt(i, put.matrix);
        }
        dashes.instanceMatrix.needsUpdate = true;
        spots.forEach(([start, y, z], i) => {
          const f = wrap(start + air / (long - 0.7));
          put.position.set(FROM + 0.7 + f * (long - 0.7), GY + y, z); put.scale.setScalar(fade(f, 0.08)); put.updateMatrix(); puffs.setMatrixAt(i, put.matrix);
        });
        puffs.instanceMatrix.needsUpdate = true;
        wheels.forEach((w, i) => { w.rotation.z = -road / (i < 2 ? 0.3 : 0.2); });
        turn.rotation.x = road * 2.2;
        for (let i = 0; i < 36; i++) {
          const f = wrap(i / 36 + road * 0.25), up = f < 0.5, h = up ? f * 2 : 2 - f * 2;
          put.position.set(AX + 0.16 + (up ? -1 : 1) * (0.13 - 0.04 * h), GY + 0.3 + (HUB - 0.3) * h, 0.2); put.scale.setScalar(1); put.updateMatrix(); link.setMatrixAt(i, put.matrix);
        }
        link.instanceMatrix.needsUpdate = true;
        const felt = (WIND - v) / 2; // above 2 m/s the flag is stretched out
        lean += (Math.max(-1, Math.min(1, felt)) - lean) * Math.min(1, d * 6);
        sock.rotation.z = lean >= 0 ? -(1 - lean) * 1.35 : Math.PI + (1 + lean) * 1.35;
        const id = `${bars}:${Math.floor(t * 2)}`;
        if (id !== drawn) { drawn = id; if (bars) board.forces(forces(sim.variant ?? "prop", v, (sim.gearCm ?? 65) / 100, (sim.effPct ?? 80) / 100), v); else board.speed(r, t); }
      }
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
