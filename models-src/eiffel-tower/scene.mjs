import * as THREE from "three";
import { boxPlate, createStudioStage, createSurfaceMaterial } from "visualize-engine";
import { BASE, FLOORS, halfWidth, HEIGHT, LEAN, PANELS } from "./model.mjs";

/**
 * The tower, built from the measured skyline in model.mjs. One drawing unit is 100 m.
 * Beams are drawn thicker than they are. In the sun view all movements are drawn 200 times larger.
 */
const CAMERA_PRESETS = {
  hero: { position: [0, 1.63, 9], target: [0, 0.13, 0], zoom: 1.03 },
  base: { position: [-1.25, 0.1, 9], target: [-1.25, -1.3, 0], zoom: 2.2 },
  floors: { position: [-1.25, 2.6, 9], target: [-1.25, -0.72, 0], zoom: 3.0 },
  top: { position: [-1.25, 2.6, 9], target: [-1.25, 1.12, 0], zoom: 4.6 },
  heroTall: { position: [0, 1.06, 9], target: [0, -0.44, 0], zoom: 1 },
  baseTall: { position: [0, 1.2, 9], target: [0, -0.1, 0], zoom: 1.95 },
  floorsTall: { position: [0, 3.2, 9], target: [0, 0.3, 0], zoom: 2.3 },
  topTall: { position: [0, 3.2, 9], target: [0, 1.75, 0], zoom: 3.6 },
};
const S = 0.01, TURN = 0.38, BIGGER = 200, SECRET = 6, RIDE = 7;       // meters to units, angle, enlargement, seconds with a question mark, seconds until the ride to the top
const DIR = [Math.cos(TURN), Math.sin(TURN)];                // screen right, seen from the turned tower
const ORANGE = "#c2571a", BLUE = "#2f579b", INK = "#26282c", SOFT = "#6d7178";
const SHADES = [0x6b4a30, 0x7d5a3b, 0x916b48];               // darker at the bottom, lighter at the top

const tint = (hex, more = {}) => createSurfaceMaterial("clayMid", { tintHex: hex, darkTintHex: hex, lockColor: true, roughness: 0.62, ...more });
function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }
const box = (w, h, d) => new THREE.BoxGeometry(w * S, h * S, d * S);
const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
const clearMat = (hex, opacity) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

/** Width of one leg. The four legs meet above the second floor. */
const GAP = halfWidth(FLOORS[1]) - 10.41;
const legWidth = (z) => (z <= FLOORS[1] ? lerp(15, 10.41, (z - FLOORS[0]) / (FLOORS[1] - FLOORS[0])) : halfWidth(z) - lerp(GAP, 0, (z - FLOORS[1]) / 70));

/** Sign with large text. The canvas is 1200 wide, so 80 px letters stay readable on a phone. */
function makeBoard(w, high) {
  const c = document.createElement("canvas"); c.width = 1200; c.height = high;
  const k = c.getContext("2d"), map = new THREE.CanvasTexture(c), h = (w * high) / 1200;
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  panel.position.z = 0.046;
  const group = new THREE.Group();
  group.add(boxPlate({ w: w + 0.12, h: h + 0.12, d: 0.08, tone: "clayMid", bevel: 0.03 }), panel);
  const text = (s, x, y, size = 80, color = INK, align = "left", weight = 700) => { k.font = `${weight} ${size}px sans-serif`; k.fillStyle = color; k.textAlign = align; k.textBaseline = "middle"; k.fillText(s, x, y); };
  const clear = () => { k.fillStyle = "#fbfaf6"; k.fillRect(0, 0, 1200, high); };
  return { group, k, text, clear, done: () => { map.needsUpdate = true; }, h };
}

/** Every beam of the tower as [from, to, radius] in meters, with y up. */
function beams() {
  const list = [], add = (a, b, r) => list.push([a, b, r]);
  const levels = [3, ...PANELS.map(([x]) => FLOORS[2] - x).reverse()].filter((z, i, all) => i === 0 || z - all[i - 1] > 2);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  /** A braced face between two posts: big cross, fine cross pattern, one bar on top. */
  const face = (a0, b0, a1, b1, big, fine, n) => {
    add(a0, b1, big); add(b0, a1, big); add(a1, b1, big * 1.1);
    const at = (u, v) => mix(mix(a0, b0, u), mix(a1, b1, u), v);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      add(at(i / n, j / n), at((i + 1) / n, (j + 1) / n), fine); add(at((i + 1) / n, j / n), at(i / n, (j + 1) / n), fine);
    }
  };
  for (let i = 1; i < levels.length; i++) {
    const [lo, hi] = [levels[i - 1], levels[i]], one = halfWidth(hi) - legWidth(hi) < 0.4;
    const post = lerp(0.95, 0.5, lo / 200), big = lerp(0.42, 0.26, lo / 200), fine = lerp(0.17, 0.12, lo / 200), n = lo < FLOORS[1] ? 3 : 2;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const at = (z, inX, inZ) => { const w = halfWidth(z), b = legWidth(z); return [sx * (inX ? w - b : w), z, sz * (inZ ? w - b : w)]; };
      const spots = [[0, 0], [1, 0], [1, 1], [0, 1]];
      const low = spots.map((p) => at(lo, ...p)), high = spots.map((p) => at(hi, ...p));
      for (let c = 0; c < 4; c++) {
        if (one && c === 2) continue;
        add(low[c], high[c], c ? post * 0.85 : post);
        if (one && (c === 1 || c === 2)) continue;                 // no inner walls where the legs are one
        face(low[c], low[(c + 1) % 4], high[c], high[(c + 1) % 4], big, fine, n);
      }
    }
  }
  // The same parts on all four sides: arches, girders under the floors, railings
  const side = (q, u, z, out) => [[u, z, out], [out, z, -u], [-u, z, -out], [-out, z, u]][q];
  for (let q = 0; q < 4; q++) {
    const R = 37, r = 33.4, C = 12.5, N = 44;                      // the arches are 74 m wide
    for (const deep of [0.4, -3.4]) {
      const at = (rad, i) => { const a = (Math.PI * i) / N, z = C + rad * Math.sin(a); return side(q, rad * Math.cos(a), z, halfWidth(z) + deep); };
      for (let i = 0; i < N; i++) {
        add(at(R, i), at(R, i + 1), 0.5); add(at(r, i), at(r, i + 1), 0.42);
        add(at(r, i), at(R, i + 1), 0.16); add(at(R, i), at(r, i + 1), 0.16); add(at(r, i), at(R, i), 0.18);
      }
      for (let u = -32; u <= 32; u += 4) { const z = C + Math.sqrt(R * R - u * u); if (z < 48.6) add(side(q, u, z, halfWidth(z) + deep), side(q, u, 49.2, halfWidth(49.2) + deep), 0.2); }
    }
    for (const [z0, z1, cell] of [[49.2, 56.4, 4], [108.8, 114.6, 2.7]]) {
      const w0 = halfWidth(z0), w1 = halfWidth(z1), n = Math.round((2 * w1) / cell);
      for (const deep of [0.3, -2.5]) {
        add(side(q, -w0, z0, w0 + deep), side(q, w0, z0, w0 + deep), 0.5); add(side(q, -w1, z1, w1 + deep), side(q, w1, z1, w1 + deep), 0.5);
        for (let i = 0; i < n; i++) {
          const a = -1 + (2 * i) / n, b = -1 + (2 * (i + 1)) / n;
          add(side(q, a * w0, z0, w0 + deep), side(q, b * w1, z1, w1 + deep), 0.2); add(side(q, b * w0, z0, w0 + deep), side(q, a * w1, z1, w1 + deep), 0.2);
        }
      }
    }
    // Galleries: posts, small arches and brackets. [floor, half size, height of posts, spacing]
    for (const [z, half, high, gap] of [[58.2, 35, 4.6, 3.5], [116.4, 20, 3.6, 2.5], [276.8, 8.2, 2.6, 1.64]]) {
      const n = Math.round((2 * half) / gap);
      for (let i = 0; i < n; i++) {
        const u = -half + (2 * half * i) / n, v = u + (2 * half) / n, m = (u + v) / 2;
        add(side(q, u, z, half), side(q, u, z + high, half), 0.17);
        add(side(q, u, z + high * 0.72, half), side(q, m, z + high, half), 0.12); add(side(q, v, z + high * 0.72, half), side(q, m, z + high, half), 0.12);
        const wall = halfWidth(z - 6) + 0.4;
        if (Math.abs(u) < wall) add(side(q, u, z - 6, wall), side(q, u, z - 0.4, half - 0.6), 0.2);
      }
      add(side(q, -half, z + 1.2, half), side(q, half, z + 1.2, half), 0.14);
    }
    // The top: arches that carry the lantern, and the lattice mast
    for (let i = 0; i < 8; i++) {
      const at = (t) => { const a = (t / 8) * (Math.PI / 2); return side(q, 5 * Math.cos(a), 284 + 9 * Math.sin(a), 5 * Math.cos(a)); };
      add(at(i), at(i + 1), 0.32);
    }
    for (let z = 296; z < 318; z += 2.2) {
      const w = lerp(1.5, 0.8, (z - 296) / 22), v = lerp(1.5, 0.8, (z - 293.8) / 22);
      add(side(q, w, z, w), side(q, v, z + 2.2, v), 0.17); add(side(q, w, z, w), side(q, -v, z + 2.2, v), 0.1); add(side(q, -w, z, w), side(q, v, z + 2.2, v), 0.1);
    }
  }
  return list;
}

function build(stage) {
  const world = new THREE.Group(), tower = new THREE.Group(), stiff = [];
  tower.rotation.y = TURN;
  const put = (id, objs, more) => { const g = new THREE.Group(); g.add(...objs); stage.registerPart(id, g, more); return g; };

  // Beams in three batches, one for each shade of paint
  const all = beams(), groups = SHADES.map((hex, i) => {
    const segs = all.filter(([a, b]) => { const z = (a[1] + b[1]) / 2; return (z < FLOORS[0] ? 0 : z < FLOORS[1] ? 1 : 2) === i; });
    const inst = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), tint(hex, { metalness: 0.25 }), segs.length);
    inst.castShadow = inst.receiveShadow = true; inst.frustumCulled = false;
    return { segs, inst };
  });
  tower.add(...groups.map((g) => g.inst));

  /** A solid part that stays stiff and moves with the tower at its height. */
  const solid = (z, ...objs) => { const g = new THREE.Group(); g.add(...objs); g.userData.z = z; tower.add(g); stiff.push(g); return g; };
  const dark = tint(SHADES[0]), mid = tint(SHADES[1]), light = tint(SHADES[2]), glass = tint(0x3d4a57, { roughness: 0.25 }), stone = tint(0xcfc4ae, { roughness: 0.95 }), red = tint(0xa63a2b);
  const frame = (half, wide, high, y, mat) => {
    const m = half - wide / 2;
    return [mesh(box(2 * half, high, wide), mat, 0, y * S, m * S), mesh(box(2 * half, high, wide), mat, 0, y * S, -m * S),
      mesh(box(wide, high, 2 * (half - wide)), mat, m * S, y * S, 0), mesh(box(wide, high, 2 * (half - wide)), mat, -m * S, y * S, 0)];
  };
  // Stone feet with one iron shoe under each of the 16 posts
  const feet = new THREE.Group(), foot = BASE / 2 - 13;
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    feet.add(mesh(box(26, 2.4, 26), stone, x * foot * S, 1.2 * S, z * foot * S), mesh(box(22, 1.4, 22), stone, x * (foot - 0.6) * S, 3 * S, z * (foot - 0.6) * S));
    const w = halfWidth(3), b = legWidth(3);
    for (const i of [0, b]) for (const j of [0, b]) feet.add(mesh(box(3, 1.6, 3), dark, x * (w - i) * S, 4.2 * S, z * (w - j) * S));
  }
  tower.add(feet);
  // First floor: ring with an open middle, roof of the gallery, three pavilions, the band with the 72 names
  const names = new THREE.InstancedMesh(box(2.9, 0.75, 0.2), tint(0xd9b25f, { roughness: 0.4 }), 72), mt = new THREE.Matrix4();
  for (let i = 0; i < 72; i++) {
    const q = Math.floor(i / 18), u = (-30.6 + (i % 18) * 3.6) * S, o = 35.15 * S, a = (q * Math.PI) / 2;
    mt.makeRotationY(a); mt.setPosition(u * Math.cos(a) + o * Math.sin(a), -0.2 * S, -u * Math.sin(a) + o * Math.cos(a)); names.setMatrixAt(i, mt);
  }
  solid(FLOORS[0], ...frame(35, 21, 1.5, -0.2, dark), ...frame(35.4, 4.4, 0.7, 5.3, mid), names,
    mesh(box(27, 5, 9), glass, 0, 3 * S, 22 * S), mesh(box(9, 5, 27), glass, 22 * S, 3 * S, 0), mesh(box(9, 5, 27), glass, -22 * S, 3 * S, 0),
    mesh(box(28, 0.6, 10), red, 0, 5.8 * S, 22 * S), mesh(box(10, 0.6, 28), red, 22 * S, 5.8 * S, 0), mesh(box(10, 0.6, 28), red, -22 * S, 5.8 * S, 0));
  solid(FLOORS[1], mesh(box(40, 1.4, 40), mid, 0, 0, 0), ...frame(20.3, 3.6, 0.6, 4.6, light), ...frame(13, 3, 3.6, 2.4, glass), mesh(box(31, 0.5, 31), mid, 0, 4.7 * S, 0));
  solid(195.35, mesh(box(2 * halfWidth(195.35) + 3.4, 0.9, 2 * halfWidth(195.35) + 3.4), light, 0, 0, 0));
  // Third floor, the closed cabin, the open deck, the lantern and the antenna
  const mast = (r, z0, z1, mat) => mesh(new THREE.CylinderGeometry(r * S, r * S, (z1 - z0) * S, 12), mat, 0, ((z0 + z1) / 2 - FLOORS[2]) * S, 0);
  const cap = solid(FLOORS[2], mesh(box(16.6, 0.9, 16.6), light, 0, 0, 0), mesh(box(12.4, 3, 12.4), glass, 0, 1.9 * S, 0), mesh(box(17, 0.6, 17), light, 0, 3.6 * S, 0),
    mesh(box(10.4, 3.2, 10.4), light, 0, 5.4 * S, 0), mesh(box(12.6, 0.5, 12.6), light, 0, 7.4 * S, 0),
    mast(2.2, 284, 290, glass), mast(2.6, 290, 290.8, light), mesh(new THREE.SphereGeometry(2.5 * S, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), light, 0, 17 * S, 0), mast(1.9, 293, 296, light),
    mast(0.45, 296, 322, light), mast(0.28, 322, HEIGHT, tint(0xe8e4da)), mast(0.5, 329.2, HEIGHT, red));
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, p = mesh(box(0.5, 2.6, 1.1), tint(0xe8e4da), 1.7 * S * Math.cos(a), (24 + (i % 3) * 5.4) * S, 1.7 * S * Math.sin(a)); p.rotation.y = -a; cap.add(p); }
  // Lift cabins: two in the legs, one in the middle
  const lifts = [0, 1, 2].map(() => { const c = mesh(box(3.4, 3.8, 3.4), tint(0xe0a92e, { roughness: 0.4 })); tower.add(c); return c; });

  // Ground: a round garden with trees and people of real size
  const ground = new THREE.Group(), many = (geo, mat, n, place) => {
    const inst = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(); inst.castShadow = true; inst.frustumCulled = false;
    for (let i = 0; i < n; i++) { place(o, i, (k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }); o.updateMatrix(); inst.setMatrixAt(i, o.matrix); }
    return inst;
  };
  const lawn = tint(0x9db27c, { roughness: 1 });
  ground.add(mesh(new THREE.CylinderGeometry(1.24, 1.27, 0.05, 96), tint(0xe2dac6, { roughness: 1 }), 0, -0.026, 0));
  for (let q = 0; q < 4; q++) { const g = mesh(new THREE.RingGeometry(0.95, 1.2, 40, 1, 0.16, Math.PI / 2 - 0.32), lawn, 0, 0.001, 0); g.rotation.set(-Math.PI / 2, 0, (q * Math.PI) / 2 + Math.PI / 4); g.castShadow = false; ground.add(g); }
  ground.add(many(new THREE.IcosahedronGeometry(0.036, 1), tint(0x6f8f55, { roughness: 1 }), 84, (o, i, r) => {
    const a = Math.PI / 4 + Math.floor(i / 21) * (Math.PI / 2) + 0.2 + ((i % 21) / 20) * 1.17, d = i % 2 ? 1.0 : 1.14; o.position.set(d * Math.cos(a), 0.03 + r(1) * 0.012, d * Math.sin(a)); o.scale.setScalar(0.75 + r(2) * 0.5);
  }), many(new THREE.CapsuleGeometry(0.0035, 0.0105, 3, 6), tint(0x35506e), 150, (o, i, r) => {
    const a = r(3) * 6.283, d = Math.sqrt(r(4)) * 0.92; o.position.set(d * Math.cos(a), 0.0087, d * Math.sin(a)); o.scale.setScalar(1);
  }));
  ground.rotation.y = TURN;

  // The air: a round tube through the corners of the base, or a square box
  const radius = (BASE / 2) * Math.SQRT2 * S, top = HEIGHT * S, blue = 0x3f7fc4;
  const tube = new THREE.Group(), cube = new THREE.Group();
  tube.add(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, top, 96, 1, true), clearMat(blue, 0.09)), new THREE.Mesh(new THREE.CircleGeometry(radius, 96).rotateX(-Math.PI / 2).translate(0, top / 2, 0), clearMat(blue, 0.1)));
  for (const y of [-top / 2 + 0.006, top / 2]) tube.add(new THREE.Mesh(new THREE.TorusGeometry(radius, 0.008, 8, 128).rotateX(Math.PI / 2).translate(0, y, 0), clearMat(blue, 0.8)));
  const b = new THREE.BoxGeometry(BASE * S, top, BASE * S);
  cube.add(new THREE.Mesh(b, clearMat(blue, 0.1)));
  for (const x of [-1, 1]) for (const z of [-1, 1]) cube.add(new THREE.Mesh(new THREE.BoxGeometry(0.013, top, 0.013).translate((x * BASE * S) / 2, 0, (z * BASE * S) / 2), clearMat(blue, 0.8)));
  for (const y of [-1, 1]) for (const s of [-1, 1]) {
    cube.add(new THREE.Mesh(new THREE.BoxGeometry(BASE * S, 0.013, 0.013).translate(0, (y * top) / 2, (s * BASE * S) / 2), clearMat(blue, 0.8)), new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.013, BASE * S).translate((s * BASE * S) / 2, (y * top) / 2, 0), clearMat(blue, 0.8)));
  }
  cube.rotation.y = TURN;
  tube.position.y = cube.position.y = top / 2;
  const DOTS = 130, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0085, 8, 6), clearMat(blue, 0.55), DOTS), seat = [];
  dots.frustumCulled = false;
  for (let i = 0; i < DOTS; i++) seat.push([(i * 0.7548777) % 1, (i * 0.5698403) % 1, (i * 0.3819661) % 1]);

  // All the iron as one block, with real size
  const block = mesh(new THREE.BoxGeometry(0.098, 0.098, 0.098), tint(0x4a3526, { metalness: 0.4 }), 0.42, 0.049, 1.0);

  // Wind: arrows that get longer with height, and the outline of the tower
  const wind = new THREE.Group(), arrows = [], teal = tint(0x2f579b);
  for (let i = 0; i < 6; i++) {
    const z = 25 + i * 50, long = 0.2 * (1 + z / HEIGHT), g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, long, 10).rotateZ(Math.PI / 2), teal, -long / 2 - 0.09, 0, 0), mesh(new THREE.ConeGeometry(0.042, 0.1, 18).rotateZ(-Math.PI / 2), teal, -0.05, 0, 0));
    g.position.y = z * S; g.userData.x = -halfWidth(z) * 1.3 * S - 0.06; arrows.push(g); wind.add(g);
  }
  const outline = (from, to, hex) => {
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const pts = []; for (let i = 0; i <= 40; i++) { const z = lerp(from, to, i / 40), w = (halfWidth(z) + 1.1) * S; pts.push(new THREE.Vector3(sx * w, z * S, sz * w)); }
      const m = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.0125, 8), tint(hex)); m.rotation.y = 0; edge.add(m);
    }
  };
  const edge = new THREE.Group(); edge.rotation.y = TURN;
  outline(133.4, 276, 0xe0661f); outline(4, 133.4, 0xd9a21f); wind.add(edge);

  // The sun
  const sun = new THREE.Group(), gold = tint(0xf2b134, { roughness: 0.9 }), ball = mesh(new THREE.SphereGeometry(0.17, 36, 24), gold); ball.castShadow = false; sun.add(ball);
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, m = mesh(new THREE.BoxGeometry(0.09, 0.022, 0.022), gold, 0.25 * Math.cos(a), 0.25 * Math.sin(a), 0); m.rotation.z = a; m.castShadow = false; sun.add(m); }
  const plumb = mesh(new THREE.CylinderGeometry(0.006, 0.006, 3.35, 8), tint(0x2f579b), 0, 1.68, 0); plumb.castShadow = false;
  sun.position.set(-0.78, 2.9, 0.1);

  const parts = [put("tower", [tower], { anchor: [0, 2.0, 0.1], accent: "orange" }), put("ground", [ground], { anchor: [0.9, 0, 0.6], accent: "teal" }),
    put("air", [tube, cube, dots], { anchor: [0.62, 2.2, 0.6], accent: "cobalt" }), put("block", [block], { anchor: [0.485, 0.05, 1.0], accent: "orange" }),
    put("wind", [wind], { anchor: [-0.5, 2.2, 0], accent: "cobalt" }), put("sun", [sun, plumb], { anchor: [-0.78, 2.9, 0.1], accent: "gold" })];
  // Empty parts that only hold a place for a label
  const spot = (id, u, z, out) => put(id, [new THREE.Object3D()], { anchor: [(u * DIR[0] + out * DIR[1]) * S, z * S, (-u * DIR[1] + out * DIR[0]) * S], accent: "orange" });
  parts.push(spot("arch", 0, 49.5, 34), spot("foot", 50, 6, 62), spot("first", 35, 60, 35), spot("second", 20, 118, 20), spot("third", 8, 279, 8), spot("antenna", 0, 326, 0), spot("names", -14, 57.4, 35), spot("lattice", 28, 85, 24));
  parts[0].parent.add(world); world.add(...parts);
  const sign = makeBoard(2.4, 1080);
  stage.registerPart("board", sign.group, { anchor: [0, -1, 0.05], accent: "orange" });

  /** Moves every beam. Lean and growth are in centimeters at the third floor. */
  const up = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Quaternion(), K = new THREE.Vector3(), M = new THREE.Matrix4(), C = new THREE.Color();
  const share = (z) => { const i = Math.max(0, Math.min(275, Math.floor(z))); return (LEAN[i] + (LEAN[i + 1] - LEAN[i]) * (z - i)) / LEAN[276]; };
  const moved = (p, out, lean, grow) => { const s = share(p[1]) * lean; return out.set((p[0] + s * DIR[0]) * S, (p[1] + (grow * p[1]) / 276) * S, (p[2] + s * DIR[1]) * S); };
  let bent = "";
  function bend(lean, grow, heat) {
    const key = `${lean.toFixed(2)}:${grow.toFixed(2)}:${heat}`; if (key === bent) return; bent = key;
    for (const { segs, inst } of groups) {
      segs.forEach(([a, c, r], i) => {
        moved(a, A, lean, grow); moved(c, B, lean, grow); D.subVectors(B, A); const len = D.length();
        Q.setFromUnitVectors(up, D.divideScalar(len || 1)); K.set(r * S, len, r * S);
        inst.setMatrixAt(i, M.compose(A.add(B).multiplyScalar(0.5), Q, K));
        const side = ((a[0] + c[0]) * DIR[0] + (a[2] + c[2]) * DIR[1]) / 2 / Math.max(6, halfWidth((a[1] + c[1]) / 2));
        const t = (heat / 20) * Math.max(0, Math.min(1, 0.5 - side * 0.75)); inst.setColorAt(i, C.setRGB(1 + 1.5 * t, 1 - 0.1 * t, 1 - 0.45 * t));
      });
      inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }
    for (const g of stiff) {
      const z = g.userData.z; moved([0, z, 0], g.position, lean, grow);
      const slope = (share(z) - share(z - 1)) * lean; g.rotation.set(slope * DIR[1], 0, -slope * DIR[0]);
    }
  }

  let shown = "", start = "", stepWas = -1, seen = 0, lean = 0, grow = 0;
  const show = (o, on) => { o.visible = on; o.userData.hiddenBySim = !on; };
  function paint(sim, mode) {
    const { k, text, clear, done } = sign; clear();
    const bar = (y, value, max, color) => { k.fillStyle = "#e4e1d8"; k.fillRect(70, y, 1060, 74); k.fillStyle = color; k.fillRect(70, y, Math.min(1060, (1060 * value) / max), 74); };
    if (mode === "wind") {
      text("The wind he planned for", 70, 100, 84);
      text("At the top", 70, 260, 84, SOFT, "left", 600); text("400", 70, 415, 210, BLUE); text("kg on each m²", 490, 440, 84, INK, "left", 600);
      bar(540, 400, 400, BLUE);
      text("At the ground", 70, 720, 84, SOFT, "left", 600); text("200", 70, 850, 150, BLUE); text("kg on each m²", 490, 866, 84, INK, "left", 600);
      bar(950, 200, 400, BLUE);
    } else if (sim.way === "sun") {
      text("The top moves by", 70, 100, 88);
      text(sim.leanText, 70, 290, 230, ORANGE);
      bar(450, sim.lean, 25, ORANGE);
      const x = 70 + (1060 * 15) / 25; k.fillStyle = INK; k.fillRect(x - 6, 432, 12, 110);
      text("August 1894: 15 cm", x + 30 > 640 ? 1130 : x, 598, 80, INK, "right", 600);
      text("Height", 70, 750, 84, SOFT, "left", 600); text(sim.growText, 1130, 750, 96, BLUE, "right");
      text("Drawn 200 times larger", 70, 960, 84, SOFT, "left", 600);
    } else {
      const secret = mode === "secret";
      text(sim.way === "box" ? "Air in the box" : "Air in the tube", 70, 100, 88, BLUE);
      text(secret ? "? tonnes" : sim.airText.replace(" t", " tonnes"), 70, 245, 160, BLUE); bar(345, secret ? 0 : sim.air, 11000, BLUE);
      text("Iron of the tower", 70, 540, 88, ORANGE);
      text(sim.ironText.replace(" t", " tonnes"), 70, 685, 160, ORANGE); bar(785, sim.iron, 11000, ORANGE);
      text(secret ? "Which one is heavier?" : sim.sun ? `Top moves by ${sim.leanText}` : sim.heavier === "air" ? "The air is heavier" : "The iron is heavier", 70, 980, 92, INK);
    }
    done();
  }

  const o = new THREE.Object3D(); let clock = 0;
  return {
    layout(t) { world.position.set(t ? 0 : -1.25, t ? -0.78 : -1.72, 0); world.scale.setScalar(t ? 1.0 : 1); sign.group.position.set(t ? 0 : 1.4, t ? -1.98 : 0, t ? 0.6 : -0.1); sign.group.scale.setScalar(t ? 0.86 : 1); },
    update(d, sim, step, ride) {
      if (!sim.iron) return;
      clock += d;
      if (step !== stepWas) { stepWas = step; seen = 0; start = ""; }
      if (step === 2 && seen < RIDE && seen + d >= RIDE) ride();
      seen += d;
      const now = `${sim.way}:${sim.temp}:${sim.sun}`; if (!start) start = now;
      const heat = sim.way === "sun", ease = 1 - Math.exp(-d * 3.5);
      lean += ((heat ? (sim.lean / 100) * BIGGER : 0) - lean) * ease; grow += ((heat ? (sim.grow / 100) * BIGGER : 0) - grow) * ease;
      if (Math.abs(lean) < 0.01) lean = 0; if (Math.abs(grow) < 0.01) grow = 0;
      bend(lean, grow, heat ? sim.sun : 0);
      const untouched = now === start, mode = step === 4 && untouched ? "wind" : step === 0 && untouched && seen < SECRET ? "secret" : "result";
      if (`${now}:${mode}` !== shown) { shown = `${now}:${mode}`; paint(sim, mode); }
      const windy = step === 4 && !heat && untouched;
      show(tube, sim.way === "tube" && !windy && step !== 1 && step !== 2); show(cube, sim.way === "box"); show(dots, tube.visible || cube.visible);
      show(sun, heat); show(plumb, heat); show(wind, windy); show(block, step === 3);
      sun.children.forEach((c, i) => { if (i) c.scale.x = 1 + 0.12 * Math.sin(clock * 2 + i); });
      arrows.forEach((g, i) => { const t = (clock * 0.55 + i * 0.13) % 1; g.position.x = g.userData.x - 0.16 * (1 - t); });
      seat.forEach(([a, h, r], i) => {
        const y = ((h + clock * 0.012) % 1) * top, w = clock * 0.05 + a * 6.283;
        if (sim.way === "box") { const x = (a - 0.5) * BASE * S * 0.97, z = (r - 0.5) * BASE * S * 0.97; o.position.set(x * DIR[0] + z * DIR[1], y, -x * DIR[1] + z * DIR[0]); }
        else { const q = Math.sqrt(r) * radius * 0.97; o.position.set(q * Math.cos(w), y, q * Math.sin(w)); }
        o.updateMatrix(); dots.setMatrixAt(i, o.matrix);
      });
      dots.instanceMatrix.needsUpdate = true;
      lifts.forEach((c, i) => {
        const t = 0.5 - 0.5 * Math.cos(clock * (0.22 + i * 0.03) + i * 2), z = i < 2 ? lerp(8, 111, t) : lerp(120, 272, t), q = i < 2 ? halfWidth(z) - legWidth(z) / 2 : 0;
        moved([i === 1 ? -q : q, z, q], c.position, lean, grow);
      });
    },
  };
}

export function mount(canvas, ctx = {}) {
  const tall = () => canvas.clientHeight > canvas.clientWidth * 1.3;
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light", gtaoRadius: 0.08,
    frustumSize: 4.7, cameraPresets: CAMERA_PRESETS, initialCamera: "hero", pixelRatioCap: 2,
  });
  const parts = build(stage);
  let shape = null, last = ["hero", 1], touched = false;
  canvas.addEventListener("pointerdown", () => { touched = true; });   // the visitor steers now
  canvas.addEventListener("wheel", () => { touched = true; }, { passive: true });
  const ride = () => { if (!touched) { last = ["top", 1]; go(); } };
  const fit = () => (tall() ? Math.min(1.42, (canvas.clientWidth / canvas.clientHeight) * 2.7) : Math.min(1, (canvas.clientWidth / canvas.clientHeight) / 1.25));
  const go = () => { const name = last[0] + (tall() ? "Tall" : ""); stage.goToCamera(name, CAMERA_PRESETS[name].zoom * last[1] * fit()); };
  return {
    engineKind: "A",
    getRegisteredIds: () => stage.getRegisteredIds(),
    getCameraPresets: () => stage.getCameraPresets(),
    setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined),
    setReveal: (ids) => stage.setReveal(ids ?? null),
    // In the storyboard, zoom 1 means the zoom of the preset
    setCamera: (preset, zoom) => { touched = false; last = [preset || "hero", zoom ?? 1]; go(); },
    resetCamera: () => { last = ["hero", 1]; go(); },
    setTheme: (theme) => stage.setTheme(theme === "dark" ? "dark" : "light"),
    resize: () => stage.resize(),
    getCalloutPos: (id) => (last[0] === "top" ? null : stage.projectAnchor(id)),   // no labels for parts below the view
    update(dt, sim = {}, params, step) {
      const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
      if (tall() !== shape) { const first = shape === null; shape = tall(); parts.layout(shape); if (!first || shape) go(); }
      parts.update(d, sim, step?.step ?? 0, ride);
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
