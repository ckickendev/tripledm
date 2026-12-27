import * as THREE from "three";
import { baseMount, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";
import { BOX, createBox, LIFT, RUNS, SHAKES, SWEEPS } from "./model.mjs";

/**
 * The film runs the model live with the same random numbers as the stored result, so picture and curve agree.
 * Drawing choices: the look of the pieces and the box, four shakes per second, and the blue colour of the pieces below the big one.
 */
const X = 1.72, GY = -2.2, U = 0.172, HIGH = 19.6, FLOOR = GY + 0.12, BEAT = 0.25, UP = 0.07, WAIT = 1.2, HOLD = 4;
const CAMERA_PRESETS = { hero: { position: [1.6, 1.2, 10], target: [-0.18, -0.42, 0], zoom: 0.96 } };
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

/** A round flat piece with soft edges, radius 1, seen from the front. */
function piece(depth) {
  const h = depth / 2, pts = [[0, -h], [0.72, -h], [0.93, -h * 0.72], [1, -h * 0.3], [1, h * 0.3], [0.93, h * 0.72], [0.72, h], [0, h]].map(([a, b]) => new THREE.Vector2(a, b));
  return new THREE.LatheGeometry(pts, 40).rotateX(Math.PI / 2);
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, { theme: ctx.theme === "dark" ? "dark" : "light", frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2 });
  stage.root.add(baseMount({ y: GY - 0.24, radius: 2.4 }));
  const bench = boxPlate({ w: 3.0, h: 0.14, d: 1.2, tone: "clayMid", bevel: 0.03 }); bench.position.set(X, GY - 0.07, 0); stage.root.add(bench);

  const box = new THREE.Group(), W = BOX * U, H = HIGH * U, frame = tint(0x4a4e55), t = 0.07;
  const back = mesh(new THREE.BoxGeometry(W + 2 * t, H, 0.04), tint(0xe9e6dd)); back.position.set(0, H / 2, -0.2);
  for (const s of [-1, 1]) { const side = mesh(new THREE.BoxGeometry(t, H + t, 0.42), frame); side.position.set(s * (W + t) / 2, (H - t) / 2, 0); box.add(side); }
  const foot = mesh(new THREE.BoxGeometry(W + 2 * t, t, 0.42), frame); foot.position.y = -t / 2;
  add(box, back, foot); box.position.set(X, FLOOR, 0);
  stage.registerPart("box", box, { anchor: [0, H, 0], accent: "cobalt" });

  const small = many(piece(0.26), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }), 400), m4 = new THREE.Matrix4();
  const tones = [0xb98a55, 0xc79a66, 0xa87846, 0xd0a878].map((c) => new THREE.Color(c)), blue = new THREE.Color(0x2450d6);
  for (let i = 0; i < 400; i++) small.setColorAt(i, tones[(i * 7) % 4]);
  box.add(small);
  const big = new THREE.Group(), disc = mesh(piece(0.32), tint(0xe0531a)); big.add(disc);
  stage.registerPart("big", big, { anchor: [0, 0, 0.17], accent: "orange" });
  const tag = new THREE.Group(); // the label points at the upper edge, so it never hides a small piece
  stage.registerPart("tag", tag, { anchor: [0, 0, 0.17], accent: "orange" });

  const p = paper(1120, 900, 3.3), board = add(new THREE.Group(), boxPlate({ w: 3.44, h: 2.8, d: 0.08, tone: "clayMid", bevel: 0.03 }), p.plane);
  p.plane.position.z = 0.046; board.position.set(-1.72, -0.05, -0.2); board.rotation.y = 0.16;
  for (const x of [-1.15, 1.15]) board.add(strut({ from: [x, -1.3, -0.06], to: [x, GY - 0.12, -0.06], r: 0.038, tone: "clayDark" }));
  stage.registerPart("board", board, { anchor: [0, 1.4, 0.05], accent: "orange" });
  const X0 = 235, X1 = 1060, Y0 = 700, Y1 = 260, bx = (n) => X0 + ((X1 - X0) * n) / SHAKES, by = (h) => Y0 - ((Y0 - Y1) * h) / 100;
  let page = null;
  function drawBoard(sim) {
    const [large, small2] = sim.below && sim.reached ? [`${sim.shakes} shakes`, "to the top"] : [`${sim.end} % up`, "at the end"];
    p.clear();
    p.say(large, 50, 110, "#c94813", "left", 130, 700); p.say(small2, 1075, 118, "#c94813", "right", 78);
    p.line([[X0, by(100)], [X1, by(100)]], "#d4d1c7", 4); p.line([[X0, by(0)], [X1, by(0)]], "#9b9a92", 4);
    p.say("top", X0 - 22, by(100), undefined, "right", 78); p.say("floor", X0 - 22, by(0), undefined, "right", 78);
    for (const n of [20, 40, 60, 80]) p.say(`${n}`, bx(n), Y0 + 72, undefined, "center", 74);
    p.say("Number of shakes", (X0 + X1) / 2, 852, undefined, "center", 74);
    p.line(RUNS[`${sim.variant}:${sim.size}`].map((h, n) => [bx(n), by(h)]), "#d9531a", 12);
    page = p.k.getImageData(0, 0, 1120, 900);
  }
  function mark(n, h) {
    p.k.putImageData(page, 0, 0);
    p.k.fillStyle = "#1f2126"; p.k.strokeStyle = "#fbfaf6"; p.k.lineWidth = 7; p.k.beginPath(); p.k.arc(bx(n), by(h), 27, 0, 7); p.k.fill(); p.k.stroke(); p.done();
  }

  let key = "", clock = 0, s = null, b = null, count = 0, swept = SWEEPS, at = 0;
  function reset() { b = createBox(s.size, s.variant); clock = 0; count = 0; swept = SWEEPS; small.count = b.n - 1; mark(0, RUNS[`${s.variant}:${s.size}`][0]); }
  function draw(offset) {
    for (let i = 1; i < b.n; i++) {
      m4.makeScale(b.r[i] * U, b.r[i] * U, 1).setPosition((b.x[i] - BOX / 2) * U, b.y[i] * U, 0); small.setMatrixAt(i - 1, m4);
      if (at === 2) small.setColorAt(i - 1, b.y[i] < b.y[0] && Math.abs(b.x[i] - b.x[0]) < b.r[0] ? blue : tones[((i - 1) * 7) % 4]);
    }
    small.instanceMatrix.needsUpdate = true; small.instanceColor.needsUpdate = true;
    box.position.y = FLOOR + offset; big.position.set(X + (b.x[0] - BOX / 2) * U, FLOOR + offset + b.y[0] * U, 0);
    tag.position.set(big.position.x, big.position.y + b.r[0] * U + (s.size < 2 ? 0.07 : 0), 0);
  }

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
        const next = `${sim.variant}:${sim.size}:${step?.step ?? 0}`;
        if (next !== key) {
          key = next; s = { ...sim }; at = step?.step ?? 0; drawBoard(sim); reset();
          disc.scale.set((s.size / 2) * U, (s.size / 2) * U, 1);
          for (let i = 0; i < 400; i++) small.setColorAt(i, tones[(i * 7) % 4]);
        }
      }
      if (s) {
        clock += d;
        if (clock > WAIT + SHAKES * BEAT + HOLD) reset();
        // one beat: the box goes up with everything in it, then it drops and the pieces fall one after another
        const time = Math.max(0, clock - WAIT), beat = Math.min(SHAKES, Math.floor(time / BEAT)), part = time - beat * BEAT;
        const finish = () => { while (swept < SWEEPS) { b.sweep(); swept++; } };
        while (count < beat) { if (swept >= SWEEPS) { b.lift(); swept = 0; } finish(); count++; mark(count, RUNS[`${s.variant}:${s.size}`][count]); }
        let offset = 0;
        if (beat < SHAKES && time > 0) {
          if (part < UP) offset = (part / UP) * LIFT * U;
          else { if (swept >= SWEEPS) { b.lift(); swept = 0; } const want = Math.min(SWEEPS, Math.floor(((part - UP) / (BEAT - UP)) * SWEEPS)); while (swept < want) { b.sweep(); swept++; } }
        }
        draw(offset);
      }
      stage.render(d);
    },
  };
}
globalThis.STUDIO_SCENE = { mount };
