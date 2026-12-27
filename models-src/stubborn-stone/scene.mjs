import * as THREE from "three";
import { baseMount, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";
import { advance, begin, contact, follow, LIMIT, spin, stone, UNIT } from "./model.mjs";

/**
 * The film solves the rolling equations live. Every tilt and turn is to scale. The stubborn way runs in real time, the smooth way
 * runs three times faster. Drawing choices: look of the stone, the bar for the weight and its angle (8 times larger), the arrows.
 */
const CM = 0.2, GY = -1.95, STEP = 0.04, SHOW = 8, WAIT = 0.7;
const CAMERA_PRESETS = { hero: { position: [0, 5.8, 9], target: [0, -0.22, 0], zoom: 0.86 } };
const add = (g, ...items) => { for (const it of items) g.add(it); return g; };
function mesh(geo, mat, shadow = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = shadow; return m; }
const tint = (hex, more = {}) => createSurfaceMaterial("clayDark", { tintHex: hex, lockColor: true, ...more });
function paper(w, h, wide) { // a canvas on a flat plane
  const c = document.createElement("canvas"), k = c.getContext("2d");
  c.width = w; c.height = h;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(wide, (wide * h) / w), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  const say = (text, x, y, color = "#3c3f45", align = "left", size = 66, weight = 600) => { k.font = `${weight} ${size}px sans-serif`; k.fillStyle = color; k.textAlign = align; k.textBaseline = "middle"; k.fillText(text, x, y); };
  const line = (pts, color, width, dash = []) => { k.setLineDash(dash); k.strokeStyle = color; k.lineWidth = width; k.lineJoin = k.lineCap = "round"; k.beginPath(); pts.forEach(([x, y], i) => k[i ? "lineTo" : "moveTo"](x, y)); k.stroke(); k.setLineDash([]); };
  return { plane, k, c, say, line, clear: () => { k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, w, h); }, done: () => { map.needsUpdate = true; } };
}
/** The belly of the stone: the same paraboloid as in the model, closed by a low lid. Body axes, z points down. */
function stoneGeometry(k) {
  const rings = 28, turn = 96, pos = [], idx = [], [xx, xy, yy] = k.B;
  const edge = (a) => { const c = Math.cos(a), s = Math.sin(a); return Math.sqrt(2 / (xx * c * c + 2 * xy * c * s + yy * s * s)); };
  for (let lid = 0; lid < 2; lid++) for (let i = 0; i <= rings; i++) for (let j = 0; j < turn; j++) {
    const a = (j / turn) * 2 * Math.PI, q = i / rings, r = edge(a) * q;
    pos.push(r * Math.cos(a), r * Math.sin(a), lid ? -0.42 * Math.sqrt(Math.max(0, 1 - q ** 4)) : 1 - q * q);
  }
  const at = (l, i, j) => l * (rings + 1) * turn + i * turn + (j % turn);
  for (let l = 0; l < 2; l++) for (let i = 0; i < rings; i++) for (let j = 0; j < turn; j++) {
    const a = at(l, i, j), b = at(l, i + 1, j), c = at(l, i + 1, j + 1), d = at(l, i, j + 1);
    idx.push(...(l ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function arrows(hex, sign) { // two bent arrows on the table. sign +1 = left (seen from above)
  const g = new THREE.Group(), mat = tint(hex), R = 1.72;
  for (const from of [0.25, Math.PI + 0.25]) {
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => { const a = from + (i / 15) * 0.95; return new THREE.Vector3(R * Math.cos(a), 0, -R * Math.sin(a) * 0.92); }));
    const tube = mesh(new THREE.TubeGeometry(path, 40, 0.035, 10), mat), end = sign > 0 ? path.getPoint(1) : path.getPoint(0), dir = path.getTangent(sign > 0 ? 1 : 0).multiplyScalar(sign);
    const tip = mesh(new THREE.ConeGeometry(0.11, 0.26, 24), mat); tip.position.copy(end).addScaledVector(dir, 0.1); tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    add(g, tube, tip);
  }
  g.position.y = GY + 0.05;
  return g;
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, { theme: ctx.theme === "dark" ? "dark" : "light", frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2 });
  stage.root.add(baseMount({ y: GY - 0.34, radius: 2.4 }));
  const top = mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.12, 128), tint(0xcfd2d6)); top.position.y = GY - 0.06;
  stage.registerPart("table", add(new THREE.Group(), top), { anchor: [0.2, GY - 0.02, 1.95], accent: "cobalt" });

  const body = new THREE.Group(), rock = new THREE.MeshStandardMaterial({ color: 0x5c7f86, roughness: 0.32, metalness: 0.05, side: THREE.DoubleSide });
  const shell = mesh(new THREE.BufferGeometry(), rock), bar = new THREE.Group(), orange = tint(0xe0531a);
  const rod = mesh(new THREE.CylinderGeometry(0.13, 0.13, 9, 20), orange);
  add(bar, rod); for (const y of [-4.6, 4.6]) { const w = mesh(new THREE.SphereGeometry(0.62, 32, 24), orange); w.position.y = y; bar.add(w); }
  bar.position.z = -0.62;
  add(body, shell, bar); body.matrixAutoUpdate = false;
  const holder = add(new THREE.Group(), body); stage.registerPart("stone", holder, { anchor: [0, GY + 0.42, 0], accent: "cobalt" });
  const mark = new THREE.Group(); stage.registerPart("weight", mark, { anchor: [0, GY + 0.42, 0], accent: "orange" });
  const left = arrows(0xe0531a, 1), right = arrows(0x2450d6, -1); stage.root.add(left, right);

  const p = paper(1300, 700, 4.1), board = add(new THREE.Group(), boxPlate({ w: 4.24, h: 2.35, d: 0.08, tone: "clayMid", bevel: 0.03 }), p.plane);
  p.plane.position.z = 0.046; board.position.set(0, 0.55, -1.95); board.rotation.x = -0.42;
  for (const x of [-1.6, 1.6]) stage.root.add(strut({ from: [x, 0.2, -2.05], to: [x, GY - 0.3, -2.05], r: 0.038, tone: "clayDark" }));
  stage.registerPart("board", board, { anchor: [0, -1.16, 0.05], accent: "orange" });
  const X0 = 210, X1 = 1240, Y0 = 215, Y1 = 575, bx = (t) => X0 + ((X1 - X0) * t) / LIMIT, by = (n) => (Y0 + Y1) / 2 - ((Y1 - Y0) * n) / 70;
  let back = null;
  function drawBoard(sim) {
    p.clear();
    p.say(sim.turns ? `Turns back ${sim.turnText}` : `No turn in ${LIMIT} s`, 40, 78, "#1f2126", "left", 86, 700);
    p.k.fillStyle = "#fbeee6"; p.k.fillRect(X0, Y0, X1 - X0, (Y1 - Y0) / 2); p.k.fillStyle = "#e9eefb"; p.k.fillRect(X0, (Y0 + Y1) / 2, X1 - X0, (Y1 - Y0) / 2);
    p.line([[X0, by(0)], [X1, by(0)]], "#8b8e94", 4);
    p.say("left", X0 - 20, by(18), "#c94813", "right", 74); p.say("right", X0 - 20, by(-18), "#2450d6", "right", 74);
    for (const t of [0, 10, 20, 30, 40]) p.say(t === 40 ? "40 s" : `${t}`, bx(t) - (t === 40 ? 40 : 0), Y1 + 62, undefined, "center", 72);
    p.line(follow(sim.skew, sim.way).rows.map(([t, n]) => [bx(t), by(n)]), "#1f2126", 11);
    p.done(); back = p.k.getImageData(0, 0, p.c.width, p.c.height);
  }

  let key = "", clock = 0, s = null, state = null, k = null, done = 0, shift = [0, 0], drawn = -1;
  const m = new THREE.Matrix4(), up = new THREE.Vector3(), ex = new THREE.Vector3(), ez = new THREE.Vector3();
  function reset() { k = stone(s.skew); state = begin(k, s.way); clock = 0; done = 0; shift = [0, 0]; }
  function place() {
    // lab axes seen from the stone: up, one level direction e, and their cross product. Rows of the turn matrix.
    up.set(state[3], state[4], state[5]); ex.set(state[6], state[7], state[8]); ez.crossVectors(ex, up);
    const r = contact(k, up.toArray()), h = -(r[0] * up.x + r[1] * up.y + r[2] * up.z);
    m.set(ex.x, ex.y, ex.z, 0, up.x, up.y, up.z, 0, ez.x, ez.y, ez.z, 0, 0, 0, 0, 1).scale(new THREE.Vector3(CM, CM, CM)).setPosition(shift[0] * CM, GY + h * CM, shift[1] * CM);
    body.matrix.copy(m); body.matrixWorldNeedsUpdate = true;
  }
  const wide = () => canvas.clientHeight > 0 && canvas.clientWidth / canvas.clientHeight >= 0.8;

  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    setReveal: (ids) => stage.setReveal(ids ?? null),
    setCamera: (preset, zoom) => stage.goToCamera(preset || "hero", (zoom ?? 1) * (wide() ? 1 : 1.44)),
    resetCamera: () => stage.resetCamera(),
    setTheme: (theme) => stage.setTheme(theme === "dark" ? "dark" : "light"),
    resize: () => stage.resize(),
    getCalloutPos: (id) => stage.projectAnchor(id),
    update(dt, sim = {}, params, step) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      if (sim.variant) {
        const next = `${sim.variant}:${sim.skew}:${step?.step ?? 0}`;
        if (next !== key) {
          key = next; s = { ...sim }; reset(); drawBoard(sim);
          shell.geometry.dispose(); shell.geometry = stoneGeometry(k);
          // the weight lies along the body axis y. Turning it further shows the small angle 8 times larger
          bar.rotation.z = (7 * sim.skew * Math.PI) / 180;
        }
      }
      if (s) {
        clock += d;
        const speed = s.way > 0 ? 1 : 3, film = s.turns ? s.turnTime / speed + SHOW * (s.way > 0 ? 0.8 : 0.6) : SHOW * 1.4;
        const want = Math.min(LIMIT, Math.max(0, clock - WAIT) * speed) / UNIT;
        for (let guard = 0; done < want && guard < 400; guard++) {
          const n = advance(k, state, STEP), r = contact(k, [state[3], state[4], state[5]]);
          const v = [r[1] * state[2] - r[2] * state[1], r[2] * state[0] - r[0] * state[2], r[0] * state[1] - r[1] * state[0]]; // speed of the centre
          up.set(state[3], state[4], state[5]); ex.set(state[6], state[7], state[8]); ez.crossVectors(ex, up);
          shift[0] += STEP * (v[0] * ex.x + v[1] * ex.y + v[2] * ex.z); shift[1] += STEP * (v[0] * ez.x + v[1] * ez.y + v[2] * ez.z);
          state = n; done += STEP;
        }
        if (clock > WAIT + film) reset();
        place();
        const now = spin(state), sec = done * UNIT;
        left.visible = now > 0.012; right.visible = now < -0.012;
        if (Math.abs(sec - drawn) > 0.12) { // the point that runs along the curve
          drawn = sec; p.k.putImageData(back, 0, 0);
          p.k.fillStyle = now >= 0 ? "#d9531a" : "#2450d6"; p.k.strokeStyle = "#fbfaf6"; p.k.lineWidth = 7; p.k.beginPath(); p.k.arc(bx(sec), by((now / UNIT) * (30 / Math.PI)), 26, 0, 7); p.k.fill(); p.k.stroke(); p.done();
        }
      }
      stage.render(d);
    },
  };
}
globalThis.STUDIO_SCENE = { mount };
