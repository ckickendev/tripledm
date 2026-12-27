import * as THREE from "three";
import { baseMount, boxPlate, createStudioStage, createSurfaceMaterial, strut } from "visualize-engine";
import { JUMP, life, MAX, MIN, PEAK_AT, radius, rule } from "./model.mjs";

/**
 * The clock and the lifetimes come from the measured curve. The film runs ten times faster than real life.
 * Drawing choices: the size of the drops, the thick gap under the floating drop, its path, the steam and the spread shape.
 */
const GY = -2.2, TOP = GY + 0.32, FAST = 10, WAIT = 1, STAY = 2.4, R0 = 0.27;
const CAMERA_PRESETS = { hero: { position: [0, 3.0, 10], target: [0, -0.66, 0], zoom: 0.92 } };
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
  const dot = (x, y, r, color) => { k.fillStyle = color; k.strokeStyle = "#fbfaf6"; k.lineWidth = 7; k.beginPath(); k.arc(x, y, r, 0, 7); k.fill(); k.stroke(); };
  return { plane, say, line, dot, clear: () => { k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, w, h); }, done: () => { map.needsUpdate = true; } };
}

/** One hot plate with its drop, steam and card. */
function station(color, name) {
  const g = new THREE.Group(), metal = createSurfaceMaterial("clayDark", { tintHex: 0x8d9299, lockColor: true });
  metal.metalness = 0.75; metal.roughness = 0.34;
  const profile = [[0, 0.2], [0.35, 0.205], [0.72, 0.235], [0.9, 0.3], [0.95, 0.3], [0.95, 0.06], [0.88, 0], [0, 0]].reverse().map(([x, y]) => new THREE.Vector2(x, y));
  const plate = mesh(new THREE.LatheGeometry(profile, 96), metal); plate.position.y = 0.12;
  const burner = mesh(new THREE.CylinderGeometry(0.6, 0.66, 0.12, 64), tint(0x33363b)); burner.position.y = 0.06;
  const water = new THREE.MeshPhysicalMaterial({ color: 0x5d92e8, roughness: 0.05, transparent: true, opacity: 0.85, clearcoat: 1 });
  const drop = mesh(new THREE.SphereGeometry(1, 48, 32), water), gap = mesh(new THREE.TorusGeometry(1, 0.16, 12, 48), new THREE.MeshBasicMaterial({ color: 0xf6f8fb, transparent: true, opacity: 0.75 }), false);
  gap.rotation.x = Math.PI / 2;
  const puffs = Array.from({ length: 14 }, () => mesh(new THREE.SphereGeometry(0.06, 14, 10), new THREE.MeshBasicMaterial({ color: 0xf2f5f8, transparent: true, opacity: 0.5, depthWrite: false }), false));
  const pops = Array.from({ length: 16 }, () => mesh(new THREE.SphereGeometry(0.035, 12, 8), water, false));
  const card = paper(760, 300, 1.75); card.plane.position.set(0, -0.34, 1.83); card.plane.rotation.x = -0.18;
  const back = boxPlate({ w: 1.83, h: 0.77, d: 0.05, tone: "clayMid", bevel: 0.015 }); back.position.set(0, -0.345, 1.798); back.rotation.x = -0.18;
  add(g, plate, burner, drop, gap, back, card.plane, ...puffs, ...pops);
  let shown = "";
  return {
    group: g, drop, gap, name,
    /** t = real seconds since the drop landed. */
    set(temp, t, total, clock) {
      const floats = temp >= JUMP, live = t < total, u = Math.max(0, Math.min(1, t / total)), fall = Math.min(1, Math.max(0, (clock + WAIT) / WAIT));
      const r = R0 * (floats ? Math.max(0.12, radius(t, total)) : 1);
      const y0 = 0.33;
      drop.visible = live;
      if (floats) {
        const a = clock * 1.1 + (color ? 1 : 0), way = t > 0 ? 0.24 : 0, wob = 1 + 0.05 * Math.sin(clock * 9);
        drop.scale.set(r * 1.12 * wob, r * 0.82 / wob, r * 1.12 / wob);
        drop.position.set(way * Math.sin(a), y0 + 0.07 + r * 0.8 + (1 - fall * fall) * 0.8, way * 0.7 * Math.sin(a * 1.7));
        gap.visible = live && t > 0; gap.position.set(drop.position.x, y0 + 0.045, drop.position.z); gap.scale.setScalar(r * 0.8); gap.scale.z = 0.35 * r;
      } else {
        const flat = t > 0 ? Math.min(1, t / 0.8) : 0, edge = 1 - 0.55 * u;
        drop.scale.set(R0 * (1 + 0.95 * flat) * edge, R0 * (0.9 - 0.68 * flat) * (1 - 0.6 * u), R0 * (1 + 0.95 * flat) * edge);
        drop.position.set(0, y0 + drop.scale.y * 0.55 + (1 - fall * fall) * 0.8, 0); gap.visible = false;
      }
      puffs.forEach((p, i) => {
        const n = floats ? 5 : 14, q = (clock * (floats ? 0.35 : 0.8) + i / n) % 1, a = i * 2.4;
        p.visible = live && t > 0 && i < n;
        p.position.set(drop.position.x + Math.cos(a) * drop.scale.x * 0.8, y0 + 0.1 + q * 0.85, drop.position.z + Math.sin(a) * drop.scale.x * 0.6);
        p.scale.setScalar(0.5 + q * (floats ? 0.8 : 1.9)); p.material.opacity = 0.5 * (1 - q);
      });
      pops.forEach((p, i) => { // small drops that jump out of the sizzling water
        const q = (clock * 1.7 + i * 0.31) % 1, a = i * 2.4 + Math.floor(clock * 1.7 + i * 0.31);
        p.visible = live && t > 0 && !floats; p.position.set(Math.cos(a) * (0.15 + 0.5 * q), y0 + 0.05 + 1.5 * q * (1 - q), Math.sin(a) * (0.15 + 0.5 * q) * 0.8);
      });
      const time = Math.floor(Math.min(Math.max(t, 0), total)), text = `${temp}:${time}:${live}`;
      if (text !== shown) {
        shown = text; card.clear();
        card.say(`${temp} °C`, 380, 92, color, "center", 124, 700);
        card.say(live ? `${time} s` : `dry at ${Math.round(total)} s`, 380, 218, "#1f2126", "center", 104, 700);
        card.done();
      }
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, { theme: ctx.theme === "dark" ? "dark" : "light", frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2 });
  stage.root.add(baseMount({ y: GY - 0.24, radius: 2.5 }));
  const bench = boxPlate({ w: 4.5, h: 0.14, d: 2.9, tone: "clayMid", bevel: 0.03 }); bench.position.set(0, GY - 0.07, 0.3); stage.root.add(bench);
  const rival = station("#2450d6", "rival"), mine = station("#c94813", "mine");
  rival.group.position.set(-1.12, GY, 0); mine.group.position.set(1.12, GY, 0);
  stage.registerPart("rival", rival.group, { anchor: [0.75, 0.42, 0.3], accent: "cobalt" });
  stage.registerPart("mine", mine.group, { anchor: [0.86, 0.42, 0.2], accent: "orange" });
  const steam = new THREE.Group(); mine.group.add(steam); // step 4: the film stops and the drop grows
  stage.registerPart("steam", steam, { anchor: [0.5, 0.42, 0.16], accent: "orange" });

  const p = paper(1300, 720, 4.1), board = add(new THREE.Group(), boxPlate({ w: 4.24, h: 2.41, d: 0.08, tone: "clayMid", bevel: 0.03 }), p.plane);
  p.plane.position.z = 0.046; board.position.set(0, 0.42, -1.05);
  for (const x of [-1.6, 1.6]) board.add(strut({ from: [x, -1.1, -0.06], to: [x, GY - 0.6, -0.06], r: 0.038, tone: "clayDark" }));
  stage.registerPart("board", board, { anchor: [0.4, -1.16, 0.05], accent: "orange" });
  function drawBoard(sim) {
    const X0 = 150, X1 = 1240, Y0 = 590, Y1 = 170, x = (t) => X0 + ((X1 - X0) * (t - MIN)) / (MAX - MIN), y = (s) => Y0 - ((Y0 - Y1) * s) / 80;
    p.clear();
    p.say("How long the drop lasts", 40, 66, "#1f2126", "left", 78, 700);
    for (const s of [0, 40, 80]) { p.line([[X0, y(s)], [X1, y(s)]], s ? "#d4d1c7" : "#9b9a92", 4); p.say(s === 80 ? "80 s" : `${s}`, X0 - 16, y(s), undefined, "right"); }
    for (const t of [200, 250, 300, 350]) p.say(`${t} °C`, x(t), Y0 + 66, undefined, "center");
    const calc = []; for (let t = PEAK_AT; t <= MAX; t += 3) calc.push([x(t), y(rule(t))]);
    p.line(calc, "#8b8e94", 7, [16, 16]);
    const pts = []; for (let t = MIN; t <= MAX; t += 0.5) pts.push([x(t), y(life(t))]);
    p.line(pts, "#1f2126", 12);
    p.say("measured", x(278), y(74), "#1f2126"); p.say("calculated", x(212), y(26), "#6f7278");
    p.dot(x(sim.rival), y(life(sim.rival)), 25, "#2450d6"); p.dot(x(sim.temp), y(life(sim.temp)), 25, "#d9531a");
    p.done();
  }

  let key = "", clock = -WAIT, s = null, close = false;
  const tall = () => canvas.clientHeight > 0 && canvas.clientWidth / canvas.clientHeight < 0.8;
  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    setReveal: (ids) => { close = Array.isArray(ids) && ids.includes("steam"); stage.setReveal(ids ?? null); },
    setCamera: (preset, zoom) => stage.goToCamera(preset || "hero", (zoom ?? 1) * (tall() ? 1.3 : 1)),
    resetCamera: () => stage.resetCamera(),
    setTheme: (theme) => stage.setTheme(theme === "dark" ? "dark" : "light"),
    resize: () => stage.resize(),
    getCalloutPos: (id) => stage.projectAnchor(id),
    update(dt, sim = {}, params, step) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      if (sim.variant) {
        const next = `${sim.variant}:${sim.temp}:${step ?? 0}`;
        if (next !== key) { key = next; clock = -WAIT; s = { ...sim }; drawBoard(sim); }
      }
      if (s) {
        clock += d;
        const a = life(s.temp), b = life(s.rival), t = clock * FAST;
        if (t > Math.max(a, b) + STAY * FAST) clock = -WAIT;
        rival.set(s.rival, clock * FAST, b, clock);
        mine.set(s.temp, clock * FAST, a, clock);
        if (close && mine.drop.visible && s.temp >= JUMP) { // a big, still drop, so that the steam layer can be seen
          const k = R0 * 1.75;
          mine.drop.scale.set(k * 1.15, k * 0.78, k * 1.15); mine.drop.position.set(0, 0.33 + 0.13 + k * 0.76, 0);
          mine.gap.position.set(0, 0.33 + 0.08, 0); mine.gap.scale.set(k * 0.95, k * 0.95, k * 0.6);
        }
      }
      stage.render(d);
    },
  };
}
globalThis.STUDIO_SCENE = { mount };
