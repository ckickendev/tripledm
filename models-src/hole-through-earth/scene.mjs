import * as THREE from "three";
import { baseMount, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";
import { LAND } from "./land.mjs";
import { place, pull, R, trip } from "./model.mjs";

/**
 * The Earth is drawn to scale, with a slice cut out so that the tunnel can be seen. Layer borders are the ones in PREM.
 * Coastlines: Natural Earth. Tunnel width, traveller, dots and layer colours are drawing choices.
 */
const S = 2.05 / R, BALL = 2.05, CX = 1.2, CY = 0.1, GY = -2.55, CUT = (122 * Math.PI) / 180;
const RATE = 200, START = 1.0, HOLD = 2.0; // one second on screen is 200 seconds of the trip
const COL = { me: 0xe0641f, other: 0x7a7d83 };
const LOCK = (hex) => ({ tintHex: hex, lockColor: true });
const LAYERS = [ // outer radius in km, colour
  [R, 0xc4875c], [5701, 0xa9603d], [3480, 0xe09a3e], [1221.5, 0xf4d98b],
];

const CAMERA_PRESETS = {
  hero: { position: [3.4, 1.9, 9.6], target: [-0.65, -0.12, 0], zoom: 0.84 },
  globe: { position: [3.6, 1.7, 9.0], target: [1.2, -0.12, 0], zoom: 0.98 },
};
const add = (g, ...items) => { for (const it of items) g.add(it); return g; };
function mesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; }

function worldMap() {
  const c = document.createElement("canvas"), k = c.getContext("2d");
  c.width = 2048; c.height = 1024;
  k.fillStyle = "#4f86a8"; k.fillRect(0, 0, 2048, 1024);
  k.fillStyle = "#b9b27f"; k.strokeStyle = "#8d875c"; k.lineWidth = 2; k.lineJoin = "round";
  const x = (lon) => ((lon + 180) / 360) * 2048, y = (lat) => ((90 - lat) / 180) * 1024;
  for (const p of LAND) {
    let ice = true;
    k.beginPath();
    for (let i = 0; i < p.length; i += 2) { k[i ? "lineTo" : "moveTo"](x(p[i]), y(p[i + 1])); if (p[i + 1] > -60) ice = false; }
    k.closePath();
    k.fillStyle = ice ? "#eceae4" : "#b9b27f";
    k.fill(); k.stroke();
  }
  k.strokeStyle = "rgba(255,255,255,0.16)"; k.lineWidth = 1.5;
  for (let g = -150; g < 180; g += 30) { k.beginPath(); k.moveTo(x(g), 0); k.lineTo(x(g), 1024); k.stroke(); }
  for (let g = -60; g <= 60; g += 30) { k.beginPath(); k.moveTo(0, y(g)); k.lineTo(2048, y(g)); k.stroke(); }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.wrapS = THREE.RepeatWrapping;
  return map;
}

/** Sphere without the slice between the angles 0 and CUT. Longitudes run west as the angle grows. */
function shell() {
  const NA = 160, NB = 110, pos = [], nor = [], uv = [], index = [];
  for (let j = 0; j <= NB; j++) for (let i = 0; i <= NA; i++) {
    const a = CUT + ((2 * Math.PI - CUT) * i) / NA, b = (Math.PI * j) / NB;
    const n = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)];
    nor.push(...n); pos.push(...n.map((e) => e * BALL));
    uv.push((165 - (a * 180) / Math.PI + 180) / 360, 1 - j / NB);
  }
  for (let j = 0; j < NB; j++) for (let i = 0; i < NA; i++) {
    const p = j * (NA + 1) + i, q = p + NA + 1;
    index.push(p, p + 1, q, p + 1, q + 1, q);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  return mesh(geo, new THREE.MeshStandardMaterial({ map: worldMap(), roughness: 0.75 }));
}

/** The two flat walls of the slice, as half rings. */
function walls(rings) {
  const g = new THREE.Group();
  rings.forEach(([outer, hex], i) => {
    const inner = rings[i + 1]?.[0] ?? 0;
    const mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, side: THREE.DoubleSide });
    for (const turn of [0, -CUT]) {
      const m = mesh(new THREE.RingGeometry(inner * S, outer * S, 96, 1, -Math.PI / 2, Math.PI), mat);
      m.rotation.y = turn;
      m.castShadow = false;
      g.add(m);
    }
  });
  return g;
}

function makeBoard() {
  const c = document.createElement("canvas"), k = c.getContext("2d");
  c.width = 1120; c.height = 880;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.2), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.z = 0.046;
  const X0 = 230, X1 = 1060, Y0 = 710, Y1 = 190;
  const base = () => { k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, 1120, 880); k.textBaseline = "middle"; k.font = "600 38px sans-serif"; k.lineJoin = k.lineCap = "round"; };
  const rule = (x0, y0, x1, y1, color = "#d4d1c7", w = 2) => { k.strokeStyle = color; k.lineWidth = w; k.beginPath(); k.moveTo(x0, y0); k.lineTo(x1, y1); k.stroke(); };
  const curve = (pts, color, w, dash = []) => { k.setLineDash(dash); k.strokeStyle = color; k.lineWidth = w; k.beginPath(); pts.forEach(([x, y], i) => k[i ? "lineTo" : "moveTo"](x, y)); k.stroke(); k.setLineDash([]); };
  const say = (text, x, y, color = "#4a4d52", align = "left") => { k.fillStyle = color; k.textAlign = align; k.fillText(text, x, y); };
  return {
    group: add(new THREE.Group(), boxPlate({ w: 2.94, h: 2.34, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel),
    /** Way through the tunnel against time, up to one hour. */
    time(run, t, other, names) {
      base();
      const x = (s) => X0 + ((X1 - X0) * s) / 3600, y = (f) => (Y0 + Y1) / 2 - (f * (Y0 - Y1)) / 2;
      for (const [f, label] of [[1, "start"], [0, "middle"], [-1, "other side"]]) { rule(X0, y(f), X1, y(f)); say(label, X0 - 16, y(f), undefined, "right"); }
      for (const m of [0, 20, 40]) say(`${m} min`, x(m * 60), Y0 + 46, undefined, "center");
      rule(X1, Y1 - 30, X1, Y0, "#b3261e", 5);
      say("1 hour", X1, Y0 + 46, "#b3261e", "center");
      const pts = (r, end) => { const out = []; for (let s = 0; s <= end; s += 20) out.push([x(s), y(place(r, s) / r.start)]); return out; };
      curve(pts(other, other.tripSec), "#a5a7ab", 5, [14, 12]);
      curve(pts(run, t), "#d9601c", 9);
      k.fillStyle = "#d9601c"; k.beginPath(); k.arc(x(t), y(place(run, t) / run.start), 14, 0, 7); k.fill();
      const min = Math.floor(t / 60);
      k.font = "700 76px sans-serif"; say(`${min} min`, X0, 92, "#c2551a");
      k.font = "600 34px sans-serif"; say(names[0], X0 + 300, 78, "#c2551a"); say(`dashed: ${names[1]}`, X0 + 300, 120, "#777a80");
      k.font = "600 38px sans-serif"; say("Where the traveler is", (X0 + X1) / 2, 830, undefined, "center");
      map.needsUpdate = true;
    },
    /** Pull against depth. Values come from the model. */
    pulls(depthKm, real) {
      base();
      const g0 = pull.real(R), x = (d) => X0 + ((X1 - X0) * d) / R, y = (g) => Y0 - ((Y0 - Y1) * g) / (1.2 * g0);
      for (const [g, label] of [[0, "none"], [0.5, "half"], [1, "as on top"]]) { rule(X0, y(g * g0), X1, y(g * g0)); say(label, X0 - 16, y(g * g0), undefined, "right"); }
      say("surface", X0, Y0 + 46, undefined, "center"); say("center", X1 - 20, Y0 + 46, undefined, "center");
      rule(x(R - 3480), Y1 - 10, x(R - 3480), Y0, "#d9b27a", 4); say("core", x(R - 3480) + 14, Y0 - 40, "#a8742a");
      const pts = (f) => { const out = []; for (let d = 0; d <= R; d += 40) out.push([x(d), y(f(R - d))]); return out; };
      const show = [["uniform", !real], ["real", real]];
      for (const [n, on] of show) curve(pts(pull[n]), on ? "#d9601c" : "#a5a7ab", on ? 9 : 5, on ? [] : [14, 12]);
      const here = (real ? pull.real : pull.uniform)(R - depthKm);
      k.fillStyle = "#d9601c"; k.beginPath(); k.arc(x(depthKm), y(here), 14, 0, 7); k.fill();
      say(real ? "Orange: real Earth" : "Orange: same density", X0, 66, "#c2551a"); say(real ? "Dashed: same density" : "Dashed: real Earth", X0, 116, "#777a80");
      say("How hard gravity pulls", (X0 + X1) / 2, 830, undefined, "center");
      map.needsUpdate = true;
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  stage.root.add(baseMount({ y: GY - 0.12, radius: 2.4 }));

  const here = (obj, x = 0) => { obj.position.set(CX + x, CY, 0); return obj; };
  const real = walls(LAYERS), uniform = walls([[R, 0xb98f72]]);
  const globe = here(add(new THREE.Group(), shell(), real, uniform));
  stage.registerPart("globe", globe, { anchor: [-1.5, 1.35, 0.5], accent: "cobalt" });
  for (const [id, r, deg, accent] of [["mantle", 4600, 12, "gold"], ["core", 2500, -20, "gold"]])
    stage.registerPart(id, here(new THREE.Group()), { anchor: [r * S * Math.cos((deg * Math.PI) / 180), r * S * Math.sin((deg * Math.PI) / 180), 0.01], accent });

  const foot = mesh(new THREE.CylinderGeometry(0.72, 0.8, 0.12, 72), createSurfaceMaterial("clayDark"));
  foot.position.set(CX, GY - 0.06, 0);
  const neck = mesh(new THREE.CylinderGeometry(0.09, 0.16, 0.62, 40), createSurfaceMaterial("graphite", { metalness: 0.5 }));
  neck.position.set(CX - 0.35, GY + 0.28, -0.35);
  stage.registerPart("foot", add(new THREE.Group(), foot, neck), { anchor: [CX + 0.7, GY, 0.2], accent: "gold" });

  // Tunnel: a glass tube in front of the right wall, with a collar at each mouth.
  const tunnel = here(new THREE.Group());
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.34, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false }));
  const line = mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 10), createSurfaceMaterial("graphite"));
  const collars = [1, -1].map(() => mesh(new THREE.TorusGeometry(0.1, 0.028, 14, 48), createSurfaceMaterial("graphite", { metalness: 0.5 })));
  for (const c of collars) c.rotation.x = Math.PI / 2;
  add(tunnel, glass, line, ...collars);
  stage.registerPart("tunnel", tunnel, { anchor: [0.1, 0.6, 0.09], accent: "orange" });
  const mouths = ["mouth", "exit"].map((id) => { const g = here(new THREE.Group()); stage.registerPart(id, g, { anchor: [0.11, 0, 0.09], accent: "orange" }); return g; });

  const me = here(new THREE.Group());
  me.add(mesh(new THREE.SphereGeometry(0.11, 36, 28), createSurfaceMaterial("clayDark", { ...LOCK(COL.me), roughness: 0.35 })));
  stage.registerPart("traveler", me, { anchor: [0.12, 0, 0.1], accent: "orange" });

  const MAX = 24, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 16, 12), createSurfaceMaterial("clayDark", LOCK(COL.me)), MAX);
  dots.frustumCulled = false;
  stage.registerPart("dots", here(add(new THREE.Group(), dots)), { anchor: [0.27, 1.75, 0.1], accent: "orange" });

  const board = makeBoard();
  board.group.position.set(-2.85, 0.2, -0.1);
  board.group.rotation.y = 0.33;
  for (const x of [-0.95, 0.95]) board.group.add(strut({ from: [x, -1.05, -0.06], to: [x, GY - 0.2 - 0.1, -0.06], r: 0.035, tone: "clayDark" }));
  stage.registerPart("board", board.group, { anchor: [0, 1.17, 0.05], accent: "orange" });

  let showPull = false, key = "", clock = -START, drawn = "", run = null, other = null;
  const m4 = new THREE.Matrix4();

  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    // The step about gravity is the only one that shows the layers by name. The board then shows the pull.
    setReveal: (ids) => { showPull = Boolean(ids?.includes("core")); stage.setReveal(ids ?? null); },
    setCamera: (preset, zoom) => stage.goToCamera(preset || "hero", zoom),
    resetCamera: () => stage.resetCamera(),
    setTheme: (theme) => stage.setTheme(theme === "dark" ? "dark" : "light"),
    resize: () => stage.resize(),
    getCalloutPos: (id) => stage.projectAnchor(id),
    update(dt, sim = {}, params, step) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      if (sim.variant) {
        const next = `${sim.variant}:${sim.groundKm}:${step ?? 0}`;
        if (next !== key) {
          key = next; clock = -START; drawn = "";
          run = trip(sim.variant, sim.groundKm);
          other = trip(sim.real ? "uniform" : "real", sim.groundKm);
          const x = run.near * S, h = run.start * S;
          for (const g of [tunnel, me, dots.parent, ...mouths]) g.position.x = CX + x;
          glass.scale.y = line.scale.y = 2 * h;
          for (const m of [glass, line]) m.position.z = 0.09;
          collars.forEach((c, i) => c.position.set(0, (i ? -h : h) + (i ? -0.02 : 0.02), 0.09));
          mouths.forEach((g, i) => { g.position.y = CY + (i ? -h : h); });
          real.visible = Boolean(sim.real); uniform.visible = !sim.real;
        }
      }
      if (run) {
        clock += d;
        if (clock * RATE > run.tripSec + HOLD * RATE) { clock = -START; drawn = ""; }
        const t = Math.max(0, Math.min(run.tripSec, clock * RATE)), s = place(run, t);
        me.position.y = CY + s * S;
        me.position.z = 0.09;
        let n = 0;
        for (let q = 0; q <= t && n < MAX; q += 120) { m4.makeTranslation(0.2, place(run, q) * S, 0.09); dots.setMatrixAt(n++, m4); }
        dots.count = n;
        dots.instanceMatrix.needsUpdate = true;
        const id = `${showPull}:${Math.floor(t / 15)}`;
        if (id !== drawn) {
          drawn = id;
          if (showPull) board.pulls(R - Math.hypot(s, run.near), Boolean(sim.real));
          else board.time(run, t, other, sim.real ? ["real Earth", "same density"] : ["same density", "real Earth"]);
        }
      }
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
