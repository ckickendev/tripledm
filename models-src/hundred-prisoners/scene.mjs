import * as THREE from "three";
import { boxPlate, createStudioStage, createSurfaceMaterial } from "visualize-engine";

/**
 * A wall of 100 numbered boxes, 100 wooden prisoners and a board. x is right, y is up, z is toward the viewer.
 * What is in each box, who opens which box and who succeeds come from model.mjs.
 * The order of the show, its speed, the colors and the figures are illustrative.
 */
const CELL = 0.37, WALL = CELL * 10, PX = 128;
const LOOPS = ["#dd7a35", "#4f7fc4", "#2a9d8f", "#b5851b", "#9b6fb0", "#7d8a55", "#8c8f96"];
const BAD = "#c8372d", GOOD = "#1f9a8b", INK = "#33363b";
const CAMERA_PRESETS = {
  hero: { position: [1.5, 0.9, 10], target: [0, -0.2, 0], zoom: 0.95 },
  wall: { position: [0.5, 0.4, 10], target: [0.25, -0.2, 0], zoom: 1.0 },
  tall: { position: [0.7, 0.5, 10], target: [0, -0.02, 0], zoom: 1 },
};
const cellX = (b) => ((b % 10) - 4.5) * CELL, cellY = (b) => (4.5 - Math.floor(b / 10)) * CELL;

function sheet(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return { k: c.getContext("2d"), map, w, h };
}
const mix = (hex, t) => { const c = new THREE.Color(hex).lerp(new THREE.Color("#fbfaf6"), t); return "#" + c.getHexString(); };

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.4, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  const tall = () => canvas.clientWidth < canvas.clientHeight;

  // Boxes. Every front shows its own part of one large picture.
  const wall = new THREE.Group(), atlas = sheet(PX * 10, PX * 10), tiles = [];
  const back = boxPlate({ w: WALL + 0.16, h: WALL + 0.16, d: 0.3, tone: "clayDark", bevel: 0.04 });
  back.position.z = -0.24; wall.add(back);
  const side = createSurfaceMaterial("clayMid", { roughness: 0.7 });
  const face = new THREE.MeshBasicMaterial({ map: atlas.map, toneMapped: false });
  const block = new THREE.BoxGeometry(CELL * 0.92, CELL * 0.92, 0.24);
  for (let b = 0; b < 100; b++) {
    const g = new THREE.Group(), body = new THREE.Mesh(block, side), geo = new THREE.PlaneGeometry(CELL * 0.9, CELL * 0.9);
    body.castShadow = body.receiveShadow = true;
    const uv = geo.attributes.uv, u0 = (b % 10) / 10, v0 = 1 - (Math.floor(b / 10) + 1) / 10;
    for (let i = 0; i < 4; i++) uv.setXY(i, u0 + uv.getX(i) / 10, v0 + uv.getY(i) / 10);
    const front = new THREE.Mesh(geo, face); front.position.z = 0.122;
    g.add(body, front); g.position.set(cellX(b), cellY(b), 0);
    tiles.push(g); wall.add(g);
  }
  const lines = sheet(1000, 1000);
  const net = new THREE.Mesh(new THREE.PlaneGeometry(WALL, WALL), new THREE.MeshBasicMaterial({ map: lines.map, transparent: true, depthWrite: false, toneMapped: false }));
  net.position.z = 0.3; wall.add(net);
  stage.registerPart("wall", wall, { anchor: [0, -WALL / 2 - 0.05, 0.1], accent: "orange" });

  // Prisoners
  const crowd = new THREE.Group(), white = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
  const bodies = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.036, 0.062, 0.17, 18), white(), 100);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.046, 18, 14), white(), 100);
  for (const m of [bodies, heads]) { m.castShadow = true; m.frustumCulled = false; crowd.add(m); }
  const steps = new THREE.Group(); crowd.add(steps);
  stage.registerPart("crowd", crowd, { anchor: [0, 0.02, 0], accent: "gold" });
  let seats = [];

  const board = new THREE.Group(), wide = sheet(1480, 280), high = sheet(620, 1180);
  const make = (s, w, h) => {
    const g = new THREE.Group(), p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: s.map, toneMapped: false }));
    p.position.z = 0.046; g.add(boxPlate({ w: w + 0.12, h: h + 0.12, d: 0.08, tone: "clayMid", bevel: 0.03 }), p); board.add(g);
    return g;
  };
  const wideBoard = make(wide, WALL, WALL * 280 / 1480), highBoard = make(high, 1.94, 1.94 * 1180 / 620);
  stage.registerPart("board", board, { anchor: [0, 0, 0.05], accent: "cobalt" });

  let shape = null, view = ["hero", undefined];
  function layout() {
    const t = tall();
    if (shape === t) return;
    shape = t; drawn = "";
    for (const s of [...steps.children]) { s.geometry.dispose(); steps.remove(s); }
    seats = [];
    const cols = t ? 50 : 10, rows = t ? 2 : 10, gap = t ? WALL / 50 : 0.19, rise = t ? 0.24 : 0.352;
    for (let p = 0; p < 100; p++) {
      const r = Math.floor(p / cols), c = p % cols;
      seats.push([(c - (cols - 1) / 2) * gap, -0.3 - r * rise, t ? r * 0.12 : (r - rows) * 0.05, t ? 0.9 : 1.12]);
    }
    for (let r = 0; r < rows; r++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(cols * gap + 0.1, 0.05, 0.16), side);
      s.receiveShadow = s.castShadow = true;
      s.position.set(0, -0.3 - r * rise - 0.025, t ? r * 0.12 : (r - rows) * 0.05); steps.add(s);
    }
    wideBoard.visible = t; highBoard.visible = !t;
    wideBoard.userData.hiddenBySim = !t; highBoard.userData.hiddenBySim = t;
    crowd.position.set(t ? 0 : -3.12, t ? -2.0 : 1.75, t ? 0.1 : 0.2);
    board.position.set(t ? 0 : 3.12, t ? 2.36 : 0, 0);
  }
  function aim() {
    if (!tall()) return stage.goToCamera(view[0] === "tall" ? "hero" : view[0], view[1]);
    const w = canvas.clientWidth, h = canvas.clientHeight; // pixels for one scene unit, between the bars of the page
    stage.goToCamera("tall", (7.29 * Math.min(w / 4.15, (h - 350) / 5.5)) / w);
  }

  function drawTile(sim, b, open, tint) {
    const { k } = atlas, x = (b % 10) * PX, y = Math.floor(b / 10) * PX;
    k.fillStyle = open ? "#ffffff" : tint ? mix(tint, 0.62) : "#e6e3da"; k.fillRect(x, y, PX, PX);
    k.textAlign = "center"; k.textBaseline = "middle"; k.fillStyle = INK;
    if (!open) { k.font = "600 54px sans-serif"; k.fillText(b + 1, x + PX / 2, y + PX / 2 + 3); return; }
    k.lineWidth = 12; k.strokeStyle = open; k.strokeRect(x + 6, y + 6, PX - 12, PX - 12);
    k.font = "800 62px sans-serif"; k.fillStyle = open; k.fillText(sim.slips[b] + 1, x + PX / 2, y + PX / 2 + 12);
    k.textAlign = "left"; k.font = "600 27px sans-serif"; k.fillStyle = "#777a80"; k.fillText(b + 1, x + 17, y + 27);
  }
  function drawLines(path, color) {
    const { k } = lines, at = (b) => [((b % 10) + 0.5) * 100, (Math.floor(b / 10) + 0.5) * 100];
    k.clearRect(0, 0, 1000, 1000);
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = at(path[i - 1]), [bx, by] = at(path[i]), d = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / d, uy = (by - ay) / d;
      const s = [ax + ux * 38, ay + uy * 38], e = [bx - ux * 44, by - uy * 44], age = path.length - 1 - i;
      k.globalAlpha = age < 4 ? 0.95 : 0.3; k.strokeStyle = k.fillStyle = color; k.lineWidth = 9; k.lineCap = "round";
      if (d > 110) { k.beginPath(); k.moveTo(...s); k.lineTo(e[0] - ux * 14, e[1] - uy * 14); k.stroke(); }
      k.beginPath(); k.moveTo(e[0] + ux * 8, e[1] + uy * 8); k.lineTo(e[0] - ux * 20 - uy * 15, e[1] - uy * 20 + ux * 15); k.lineTo(e[0] - ux * 20 + uy * 15, e[1] - uy * 20 - ux * 15); k.fill();
    }
    k.globalAlpha = 1; lines.map.needsUpdate = true;
  }
  const colorOf = (sim, i) => (sim.loops[i].length > sim.limit ? BAD : LOOPS[Math.min(i, LOOPS.length - 1)]);

  function drawBoard(sim, now) {
    const t = shape, { k, w, h, map } = t ? wide : high, opened = now.n ?? sim.paths[now.p].length, many = opened === 1 ? "1 box" : `${opened} boxes`;
    k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, w, h); k.textBaseline = "middle"; k.textAlign = "left"; k.fillStyle = INK;
    const who = now.done ? sim.result : `Prisoner ${now.p + 1}`;
    const what = now.done ? `${sim.foundCount} of 100 found it` : !now.end ? `opened ${many}` : sim.found[now.p] ? `found it in ${many}` : `no luck in ${many}`;
    const color = now.done ? (sim.outcome === "free" ? GOOD : BAD) : now.end ? (sim.found[now.p] ? GOOD : BAD) : INK;
    const good = now.count.filter((p) => sim.found[p]).length, bad = now.count.length - good;
    const bars = sim.follow ? sim.loops.map((l, i) => [l.length, colorOf(sim, i)]) : [[good, GOOD], [bad, BAD]];
    if (t) {
      k.fillStyle = color; k.font = "700 74px sans-serif"; k.fillText(who, 34, 62);
      k.textAlign = "right"; k.font = "600 60px sans-serif"; k.fillText(what, w - 34, 64);
      let x = 34; const u = (w - 68) / 100;
      k.fillStyle = "#e6e3da"; k.fillRect(34, 122, w - 68, 66);
      for (const [n, c] of bars) { k.fillStyle = c; k.fillRect(x + 2, 122, Math.max(3, n * u - 4), 66); if (n > 4) { k.fillStyle = "#fff"; k.textAlign = "center"; k.font = "700 48px sans-serif"; k.fillText(n, x + (n * u) / 2, 157); } x += n * u; }
      k.fillStyle = "#5a5d63"; k.textAlign = "left"; k.font = "600 48px sans-serif"; k.fillText(sim.follow ? `Loops. Each may have ${sim.limit} boxes at most.` : "Found and not found so far", 34, 236);
    } else {
      k.fillStyle = color; k.font = "700 66px sans-serif"; k.fillText(who, 40, 70);
      k.font = "600 46px sans-serif"; k.fillText(what, 40, 140);
      k.fillStyle = "#5a5d63"; k.font = "600 42px sans-serif"; k.fillText(sim.follow ? "Loops in this shuffle" : "So far", 40, 262);
      const X = 40, U = 4.4;
      if (sim.follow) {
        const n = Math.min(bars.length, 9), H = 68, y0 = 350;
        k.strokeStyle = INK; k.lineWidth = 4; k.setLineDash([14, 10]); k.beginPath(); k.moveTo(X + sim.limit * U, 330); k.lineTo(X + sim.limit * U, y0 + 9 * (H + 14) + 10); k.stroke(); k.setLineDash([]);
        bars.slice(0, n).forEach(([len, c], i) => { const y = y0 + i * (H + 14); k.fillStyle = c; k.fillRect(X, y, len * U, H); k.font = "700 46px sans-serif"; const inside = len > 14; k.textAlign = inside ? "right" : "left"; if (inside) k.fillStyle = "#fff"; k.fillText(len, X + len * U + (inside ? -12 : 14), y + H / 2 + 3); });
        k.fillStyle = INK; k.font = "600 42px sans-serif"; k.textAlign = sim.limit > 70 ? "right" : "center";
        k.fillText(`limit ${sim.limit}`, Math.max(110, X + sim.limit * U), 1130);
      } else {
        [["Found it", good, GOOD], ["Did not", bad, BAD]].forEach(([label, n, c], i) => { const y = 350 + i * 220; k.fillStyle = c; k.font = "600 46px sans-serif"; k.fillText(label, X, y); k.fillRect(X, y + 40, Math.max(4, n * U), 84); k.font = "700 56px sans-serif"; k.fillText(n, X + n * U + 16, y + 84); });
        k.fillStyle = "#5a5d63"; k.font = "600 42px sans-serif"; k.fillText("Everybody must find it", X, 860);
      }
    }
    map.needsUpdate = true;
  }

  // The show: one prisoner slowly, a second one faster, then all the others in one quick wave.
  let key = "", clock = 0, plan = null, drawn = "";
  function makePlan(sim) {
    const fail = sim.follow ? sim.found.indexOf(false) : -1, first = fail >= 0 ? fail : 0, second = first === 1 ? 0 : 1;
    const order = [first, second, ...Array.from({ length: 100 }, (_, p) => p).filter((p) => p !== first && p !== second)];
    const a = sim.paths[first].length, b = sim.paths[second].length, da = Math.min(0.55, 8 / a), db = Math.min(0.2, 2.6 / b);
    const t1 = 0.6 + a * da, t2 = t1 + 1.6, t3 = t2 + b * db, t4 = t3 + 0.9, t5 = t4 + 98 * 0.05;
    return { order, first, second, a, b, da, db, t1, t2, t3, t4, t5, end: t5 + 4.5 };
  }
  function at(t) {
    const p = plan;
    if (t < p.t2) { const n = Math.max(0, Math.min(p.a, Math.floor((t - 0.6) / p.da) + 1)); return { p: p.first, n: t < 0.6 ? 0 : n, end: t >= p.t1, count: t >= p.t1 ? [p.first] : [], path: true }; }
    if (t < p.t4) { const n = Math.max(1, Math.min(p.b, Math.floor((t - p.t2) / p.db) + 1)); return { p: p.second, n, end: t >= p.t3, count: p.order.slice(0, t >= p.t3 ? 2 : 1), path: true }; }
    const m = Math.min(98, Math.floor((t - p.t4) / 0.05)), who = p.order[Math.min(99, 2 + m)];
    return { p: who, n: null, end: true, count: p.order.slice(0, 2 + m), path: false, done: m === 98 };
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c3 = new THREE.Color(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  function drawCrowd(sim, now) {
    const seen = new Set(now.count);
    seats.forEach(([x, y, z, s], p) => {
      const active = p === now.p && !now.done, lift = active && now.path ? 0.05 : 0, k = s * (active && now.path ? 1.25 : 1);
      scl.set(k, k, k);
      bodies.setMatrixAt(p, m4.compose(pos.set(x, y + 0.085 * k + lift, z), q, scl));
      heads.setMatrixAt(p, m4.compose(pos.set(x, y + 0.2 * k + lift, z), q, scl));
      c3.set(seen.has(p) ? (sim.found[p] ? GOOD : BAD) : active ? "#e0a11e" : "#cfa678");
      bodies.setColorAt(p, c3); heads.setColorAt(p, c3);
    });
    for (const m of [bodies, heads]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
  const depth = new Float32Array(100), target = new Float32Array(100);

  layout();
  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    setReveal: (ids) => stage.setReveal(ids ?? null),
    setCamera: (preset, zoom) => { view = [preset || "hero", zoom]; aim(); },
    resetCamera: () => aim(),
    setTheme: (theme) => stage.setTheme(theme === "dark" ? "dark" : "light"),
    resize: () => { stage.resize(); layout(); aim(); },
    // On a phone the prisoners stand right under the wall, so a label would cover box numbers.
    getCalloutPos: (id) => { const p = stage.projectAnchor(id); return p && id === "crowd" && shape ? { ...p, visible: false } : p; },
    update(dt, sim = {}) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      if (!sim.slips) return stage.render(d);
      layout();
      const next = `${sim.follow}:${sim.shuffleNo}:${sim.limit}`;
      if (next !== key) { key = next; clock = 0; plan = makePlan(sim); drawn = ""; }
      clock += d;
      if (clock > plan.end) { clock = 0; drawn = ""; }
      const now = at(clock), frame = `${now.p}:${now.n}:${now.end}:${now.count.length}`;
      if (frame !== drawn) {
        drawn = frame;
        const path = now.path ? sim.paths[now.p].slice(0, now.n) : [], open = new Set(path), walked = new Set(now.count);
        const loopAt = new Array(100);
        sim.loops.forEach((l, i) => { const known = sim.follow && l.some((b) => walked.has(b)); for (const b of l) loopAt[b] = [i, known]; });
        for (let b = 0; b < 100; b++) {
          const color = sim.follow ? colorOf(sim, loopAt[b][0]) : now.end && b === path[path.length - 1] && sim.found[now.p] ? GOOD : "#6d7178";
          drawTile(sim, b, open.has(b) && color, loopAt[b][1] && color);
          target[b] = open.has(b) ? 0.1 : 0;
        }
        atlas.map.needsUpdate = true;
        drawLines(sim.follow ? path : [], path.length ? colorOf(sim, loopAt[path[0]][0]) : INK);
        drawBoard(sim, now); drawCrowd(sim, now);
      }
      const e = 1 - Math.exp(-d * 16);
      for (let b = 0; b < 100; b++) { depth[b] += (target[b] - depth[b]) * e; tiles[b].position.z = depth[b]; }
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
