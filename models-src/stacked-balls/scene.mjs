import * as THREE from "three";
import { baseMount, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";
import { DROP, G, height, hit } from "./model.mjs";

/**
 * Heights are to scale with the ruler. The balls are drawn bigger than that scale, and the ruler starts at the top of the big ball.
 * Ball looks, colours and the block are drawing choices. The film runs in slow motion.
 */
const X = 1.55, GY = -2.2, RB = 0.38, RS = 0.17, TOP = 3.05, ZERO = GY + 2 * RB;
const SLOW = 0.45, WAIT = 1.3, STAY = 2.6;
const CAMERA_PRESETS = { hero: { position: [3.6, 1.5, 10], target: [-0.5, -0.45, 0], zoom: 0.96 } };
const add = (g, ...items) => { for (const it of items) g.add(it); return g; };
function mesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; }
const tint = (hex, more = {}) => createSurfaceMaterial("clayDark", { tintHex: hex, lockColor: true, ...more });
function paper(w, h, wide) { // a canvas on a flat plane
  const c = document.createElement("canvas"), k = c.getContext("2d");
  c.width = w; c.height = h;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(wide, (wide * h) / w), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  const say = (text, x, y, color = "#3c3f45", align = "left", size = 78, weight = 600) => { k.font = `${weight} ${size}px sans-serif`; k.fillStyle = color; k.textAlign = align; k.textBaseline = "middle"; k.fillText(text, x, y); };
  const line = (pts, color, width, dash = []) => { k.setLineDash(dash); k.strokeStyle = color; k.lineWidth = width; k.lineJoin = k.lineCap = "round"; k.beginPath(); pts.forEach(([x, y], i) => k[i ? "lineTo" : "moveTo"](x, y)); k.stroke(); k.setLineDash([]); };
  const clear = () => { k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, w, h); };
  return { plane, k, say, line, clear, done: () => { map.needsUpdate = true; } };
}
function ballSkin(base, seam, kind) {
  const c = document.createElement("canvas"), k = c.getContext("2d");
  c.width = 1024; c.height = 512; k.fillStyle = base; k.fillRect(0, 0, 1024, 512);
  k.strokeStyle = seam; k.lineWidth = kind === "basket" ? 11 : 20;
  if (kind === "basket") {
    for (const x of [0, 256, 512, 768, 1024]) { k.beginPath(); k.moveTo(x, 0); k.lineTo(x, 512); k.stroke(); }
    k.beginPath(); k.moveTo(0, 256); k.lineTo(1024, 256); k.stroke();
    for (const x of [128, 640]) { k.beginPath(); k.ellipse(x, 256, 88, 150, 0, 0, 7); k.stroke(); }
  } else { k.beginPath(); for (let x = 0; x <= 1024; x += 8) k.lineTo(x, 256 + 120 * Math.sin((x / 1024) * 4 * Math.PI)); k.stroke(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: kind === "basket" ? 0.7 : 0.95 });
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, { theme: ctx.theme === "dark" ? "dark" : "light", frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2 });
  stage.root.add(baseMount({ y: GY - 0.24, radius: 2.4 }));
  const floor = boxPlate({ w: 2.5, h: 0.14, d: 1.7, tone: "clayMid", bevel: 0.03 }); floor.position.set(X, GY - 0.07, 0);
  const block = boxPlate({ w: 0.72, h: 2 * RB, d: 0.72, tone: "clayDark", bevel: 0.03 }); block.position.set(X, GY + RB, 0);
  stage.registerPart("floor", add(new THREE.Group(), floor, block), { anchor: [X + 1, GY, 0.5], accent: "gold" });

  const big = new THREE.Group(), small = new THREE.Group();
  big.add(mesh(new THREE.SphereGeometry(RB, 64, 48), ballSkin("#c8622a", "#2b2623", "basket"))); big.children[0].rotation.set(0.35, 0.5, 0.2);
  small.add(mesh(new THREE.SphereGeometry(RS, 48, 36), ballSkin("#c9d94a", "#fbfbf0", "tennis"))); small.children[0].rotation.set(0.4, 0.3, 0);
  stage.registerPart("big", big, { anchor: [RB * 0.9, 0, 0.1], accent: "orange" });
  stage.registerPart("small", small, { anchor: [RS * 0.95, 0, 0.05], accent: "orange" });

  const rule = paper(330, 1180, 0.87), ruler = new THREE.Group(), RH = TOP + 0.06;
  rule.plane.scale.set(1, RH / ((0.87 * 1180) / 330), 1); rule.plane.position.set(0, RH / 2, 0.031);
  const back = boxPlate({ w: 0.93, h: RH + 0.1, d: 0.05, tone: "clayMid", bevel: 0.015 }); back.position.y = RH / 2;
  const goal = mesh(new THREE.BoxGeometry(0.75, 0.026, 0.026), tint(0xe0531a)), from = mesh(new THREE.BoxGeometry(0.75, 0.02, 0.02), tint(0x2450d6));
  goal.position.set(0.82, 0, 0); from.position.set(0.82, 0, 0);
  add(ruler, back, rule.plane, goal, from, strut({ from: [0, 0, -0.05], to: [0, GY - ZERO, -0.05], r: 0.04, tone: "clayDark" }));
  ruler.position.set(X - 0.97, ZERO, 0);
  stage.registerPart("ruler", ruler, { anchor: [0, RH, 0.05], accent: "cobalt" });
  let full = 0; // metres on the ruler
  const unit = () => TOP / full;
  function drawRuler(max) {
    if (max === full) return; full = max;
    rule.clear();
    const y = (m) => 1180 - (m / max) * 1180 * (TOP / RH);
    for (let m = 0; m <= max; m += max > 4 ? 1 : 0.5) rule.line([[0, y(m)], [m % 1 ? 46 : 84, y(m)]], "#8b8e94", 8);
    for (let m = 1; m <= max; m += max > 4 ? 2 : 1) rule.say(`${m} m`, 108, Math.max(56, y(m)), m === 1 ? "#2450d6" : "#3c3f45", "left", 92, 700);
    rule.done();
  }

  const p = paper(1120, 900, 3.3), board = add(new THREE.Group(), boxPlate({ w: 3.44, h: 2.8, d: 0.08, tone: "clayMid", bevel: 0.03 }), p.plane);
  p.plane.position.z = 0.046;
  board.position.set(-2.05, -0.05, -0.2); board.rotation.y = 0.3;
  for (const x of [-1.15, 1.15]) board.add(strut({ from: [x, -1.3, -0.06], to: [x, GY - 0.12, -0.06], r: 0.038, tone: "clayDark" }));
  stage.registerPart("board", board, { anchor: [0, 1.4, 0.05], accent: "orange" });
  /** Height of the small ball against the weight of the big ball, from the model. */
  function drawBoard(sim) {
    const X0 = 190, X1 = 1070, Y0 = 720, Y1 = 230, e = sim.bounce / 100;
    const x = (h) => X0 + ((X1 - X0) * Math.log10(h)) / 2, y = (m) => Y0 - ((Y0 - Y1) * m) / 9;
    p.clear();
    p.say(sim.topText, 60, 105, "#c94813", "left", 150, 700); p.say("small ball", 1070, 105, "#c94813", "right");
    for (const m of [1, 5, 9]) { p.line([[X0, y(m)], [X1, y(m)]], m === 1 ? "#2450d6" : "#d4d1c7", m === 1 ? 7 : 3, m === 1 ? [22, 16] : []); p.say(`${m} m`, X0 - 18, y(m), m === 1 ? "#2450d6" : "#3c3f45", "right", 74); }
    p.line([[X0, Y0], [X1, Y0]], "#9b9a92", 4);
    for (const h of [1, 10, 100]) p.say(`${h}x`, x(h) - (h === 100 ? 50 : 0), Y0 + 56, undefined, "center", 74);
    p.say("Big ball is heavier by", (X0 + X1) / 2, 846, undefined, "center", 74);
    const pts = []; for (let q = 0; q <= 60; q++) { const h = 10 ** (q / 30); pts.push([x(h), y(height(hit(1, h, e).small))]); }
    p.line(pts, sim.stacked ? "#d9531a" : "#b9b8b2", 12);
    p.k.fillStyle = "#1f2126"; p.k.beginPath(); p.k.rect(x(10) - 36, y(3) - 36, 72, 72); p.k.fill();
    p.say("real test", x(10) + 34, y(3) + 72, "#1f2126", "left", 74);
    p.k.fillStyle = "#d9531a"; p.k.strokeStyle = "#fbfaf6"; p.k.lineWidth = 7; p.k.beginPath(); p.k.arc(x(sim.stacked ? sim.heavy : 1), y(height(sim.smallSpeed)), 26, 0, 7); p.k.fill(); p.k.stroke();
    p.done();
  }

  const MAX = 26, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 16, 12), tint(0xe0531a), MAX); dots.frustumCulled = false; dots.count = 0;
  stage.root.add(dots);
  let key = "", clock = 0, s = null; const m4 = new THREE.Matrix4();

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
        const next = `${sim.variant}:${sim.heavy}:${sim.bounce}:${step ?? 0}`;
        if (next !== key) {
          key = next; clock = 0; s = { ...sim };
          drawRuler(height(sim.smallSpeed) > 4 ? 9 : 4); drawBoard(sim);
          block.visible = !sim.stacked; for (const o of big.children) o.visible = sim.stacked === 1;
          from.position.y = DROP * unit(); goal.position.y = Math.max(0.01, height(sim.smallSpeed) * unit());
        }
      }
      if (s) {
        clock += d;
        const land = Math.sqrt((2 * DROP) / G), vi = Math.sqrt(2 * G * DROP), up = Math.max(0, s.smallSpeed), rise = (up * vi) / G;
        const total = WAIT + (land + rise) / SLOW + STAY;
        if (clock > total) clock = 0;
        const t = Math.max(0, (clock - WAIT) * SLOW), after = Math.max(0, t - land), u = Math.min(after, rise);
        const small2 = t < land ? DROP - (G * t * t) / 2 : up * vi * u - (G * u * u) / 2;
        let b = t < land ? DROP - (G * t * t) / 2 : 0;
        if (after > 0) { // the big ball goes on bouncing on the floor
          let v = Math.max(0, s.bigSpeed) * vi, left = after;
          for (let n = 0; n < 12 && v > 0.05; n++) { const T = (2 * v) / G; if (left < T) { b = v * left - (G * left * left) / 2; break; } left -= T; v *= s.bounce / 100; }
        }
        big.position.set(X, GY + RB + b * unit(), 0);
        small.position.set(X, ZERO + RS + small2 * unit(), 0);
        goal.visible = after >= rise && t > land;
        let n = 0; // a dot every 0.05 seconds of the way up
        if (t > land) for (let q = 0.05; q < u && n < MAX; q += 0.05) { m4.makeTranslation(X + 0.3, ZERO + RS + (up * vi * q - (G * q * q) / 2) * unit(), 0); dots.setMatrixAt(n++, m4); }
        dots.count = n; dots.instanceMatrix.needsUpdate = true;
      }
      stage.render(d);
    },
  };
}
globalThis.STUDIO_SCENE = { mount };
