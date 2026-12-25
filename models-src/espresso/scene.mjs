import * as THREE from "three";
import {
  ACCENT_TOKENS, addArchitecturalEdges, baseMount, boxPlate, createClayMaterial, createStudioStage,
  createSurfaceMaterial, cutawayCylinder, fastenerRing, flowRibbon, glassVessel, liquidVolume, pipe,
  pistonPlunger, strut,
} from "visualize-engine";

/**
 * VERIFIED_ARCHITECTURE — heat-exchanger espresso machine, cut away.
 *   Flow path (arXiv:2512.21528v2, Fig. 1D): pump, pressure regulator, heat-exchanger tube in the
 *   boiler, brewing group, shower screen, coffee bed, filter basket sieve, cup.
 *   Basket inner diameter 58 mm; dry coffee bed 14 mm deep (ratio 4.1:1, kept in this drawing).
 *   Hot water fills the space above the coffee. The cup shows 20 s at the settled flow.
 *   Housing shape, tank, pump internals, gauge and grain sizes are illustrative.
 */
const GX = 1.65; // group, basket and cup axis
const BED_R = 0.52;
const BED_H = 0.25;
const BED_Y = -0.09;
const CUP_Y = -1.58;
const COFFEE = 0x4a2411;

const CAMERA_PRESETS = {
  hero: { position: [2.4, 1.9, 10.4], target: [0.3, -0.12, 0], zoom: 1.0 },
  pump: { position: [0.4, 1.0, 10.0], target: [-1.05, -0.95, 0], zoom: 1.6 },
  boiler: { position: [1.2, 2.0, 10.0], target: [-0.05, 0.72, 0], zoom: 1.6 },
  bed: { position: [3.0, 2.0, 9.0], target: [1.7, 0.02, 0], zoom: 2.3 },
  brew: { position: [3.0, 1.7, 9.6], target: [1.62, -0.5, 0], zoom: 1.6 },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function add(group, ...items) {
  for (const it of items) group.add(it);
  return group;
}
function at(obj, x, y, z) {
  obj.position.set(x, y, z);
  return obj;
}
const vertical = (o) => cutawayCylinder({ axis: "y", openDeg: 130, segments: 64, ...o });

function solid(geo, mat, threshold = 30) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  addArchitecturalEdges(m, threshold);
  return m;
}
function glow(hex, opacity) {
  const m = new THREE.MeshStandardMaterial({
    color: hex, emissive: hex, emissiveIntensity: 0.35, roughness: 0.3, transparent: true, opacity, depthWrite: false,
  });
  m.userData.isLiquid = true;
  m.userData.baseColorHex = hex;
  m.userData.baseOpacity = opacity;
  m.userData.baseTransparent = true;
  return m;
}

// Grains fill the back of the basket; the open wedge matches the cutaway walls.
function makeBed() {
  const MAX = 2600;
  const mat = createSurfaceMaterial("clayDark", { tintHex: 0x7a4a2a, darkTintHex: 0x8a5632, lockColor: true, roughness: 0.86 });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat, MAX);
  mesh.name = "coffee_grains";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const start = THREE.MathUtils.degToRad(15 + 65);
  const sweep = THREE.MathUtils.degToRad(230);
  const seeds = Array.from({ length: MAX }, (_, i) => {
    const face = i % 3 === 0; // more grains on the two cut faces, where the bed is seen
    const a = face ? start + (rnd() < 0.5 ? 0.02 : sweep - 0.02) : start + rnd() * sweep;
    return { a, r: (BED_R - 0.03) * Math.sqrt(rnd()), u: rnd(), s: 0.75 + rnd() * 0.5 };
  });
  const m4 = new THREE.Matrix4();
  return {
    mesh,
    set(grind, press) {
      const g = grind / 100;
      const count = Math.min(MAX, Math.round(1250 / (g * g)));
      for (let i = 0; i < count; i++) {
        const p = seeds[i];
        // Compression is strongest near the filter and is exaggerated so it can be seen.
        const y = 0.02 + (BED_H - 0.03) * (1 - 0.2 * press) * Math.pow(p.u, 1 + 0.55 * press);
        const s = 0.027 * g * p.s;
        m4.makeScale(s, s, s).setPosition(p.r * Math.sin(p.a), y, p.r * Math.cos(p.a));
        mesh.setMatrixAt(i, m4);
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function mount(canvas, ctx = {}) {
  const stage = createStudioStage(canvas, {
    theme: ctx.theme === "dark" ? "dark" : "light",
    frustumSize: 5.6,
    cameraPresets: CAMERA_PRESETS,
    initialCamera: "hero",
    pixelRatioCap: 2,
  });
  stage.root.add(baseMount({ y: -2.0, radius: 3.7 }));

  // Chassis: base, back wall, top tray, drip tray
  const frame = new THREE.Group();
  add(frame,
    at(boxPlate({ w: 5.3, h: 0.16, d: 2.0, tone: "clayMid", bevel: 0.06 }), 0.05, -1.91, -0.02),
    at(boxPlate({ w: 5.3, h: 3.75, d: 0.09, tone: "clayLight", bevel: 0.04 }), 0.05, 0.02, -0.95),
    at(boxPlate({ w: 5.3, h: 0.1, d: 1.15, tone: "clayMid", bevel: 0.04 }), 0.05, 1.93, -0.45),
    at(boxPlate({ w: 1.7, h: 0.18, d: 1.6, tone: "graphite", finish: "brushed", bevel: 0.04 }), GX, -1.74, 0.02),
    strut({ from: [GX, 0.8, -0.36], to: [GX, 0.8, -0.93], r: 0.15, tone: "clayDark" }),
  );
  frame.add(at(vertical({ x0: 0.11, length: 0.07, rOuter: 0.55, rInner: 0.05, openDeg: 0, tone: "graphite" }), -2.02, 0, 0));
  stage.registerPart("frame", frame, { anchor: [-2.2, 1.9, 0.1], accent: "cobalt" });

  // Water tank
  const tank = new THREE.Group();
  add(tank,
    glassVessel({ y0: -1.83, height: 1.95, rOuter: 0.52, rInner: 0.47, baseThick: 0.08, openDeg: 0.001, opacity: 0.3 }),
    liquidVolume({ y0: -1.74, height: 1.45, radius: 0.46, openDeg: 0, color: "cobalt", opacity: 0.42 }),
  );
  tank.position.x = -2.02;
  stage.registerPart("tank", tank, { anchor: [-0.1, 0.18, 0.4], accent: "cobalt" });

  // Pump
  const pump = new THREE.Group();
  const plunger = pistonPlunger({ r: 0.2, headLength: 0.16, rodLength: 0.4, springTurns: 5, axis: "x", tone: "clayDark", rodTone: "graphite" });
  plunger.group.position.x = 0.05;
  const bolts = fastenerRing({ radius: 0.29, count: 8, boltRadius: 0.025, boltHeight: 0.03, axis: "x" });
  bolts.position.x = 0.47;
  add(pump,
    cutawayCylinder({ x0: -0.42, length: 0.86, rOuter: 0.34, rInner: 0.25, openDeg: 140, tone: "clayLight" }),
    cutawayCylinder({ x0: -0.48, length: 0.08, rOuter: 0.37, rInner: 0.07, openDeg: 0, tone: "graphite" }),
    cutawayCylinder({ x0: 0.4, length: 0.08, rOuter: 0.37, rInner: 0.07, openDeg: 0, tone: "graphite" }),
    at(boxPlate({ w: 0.7, h: 0.12, d: 0.4, tone: "graphite", bevel: 0.03 }), 0, -0.37, 0),
    bolts, plunger.group,
  );
  pump.position.set(-0.95, -1.41, 0);
  stage.registerPart("pump", pump, { anchor: [0, 0.34, 0.2], accent: "orange" });

  // Pipework and regulator with a live gauge
  const pipes = new THREE.Group();
  add(pipes,
    pipe({ points: [[-1.56, -1.55, 0], [-1.48, -1.48, 0], [-1.4, -1.41, 0]], r: 0.07 }),
    pipe({ points: [[-0.48, -1.41, 0], [-0.2, -1.38, 0], [-0.12, -1.1, 0], [-0.12, -0.72, 0]], r: 0.07 }),
    pipe({ points: [[-0.12, -0.36, 0], [-0.16, -0.08, 0], [-0.6, 0.1, 0], [-1.25, 0.2, 0], [-1.46, 0.55, 0], [-1.38, 0.92, 0], [-1.1, 0.95, 0]], r: 0.07, tubularSegments: 90 }),
    pipe({ points: [[0.96, 0.95, 0], [1.08, 0.96, 0], [1.24, 1.2, 0], [1.46, 1.36, 0], [1.62, 1.29, 0], [GX, 1.14, 0], [GX, 1.09, 0]], r: 0.08 }),
  );
  stage.registerPart("pipes", pipes, { anchor: [-1.4, 0.6, 0.1], accent: "cobalt" });

  const gauge = new THREE.Group();
  const dial = solid(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 48), createSurfaceMaterial("clayLight", { tintHex: 0xf1f0ea, darkTintHex: 0xe4e2da, lockColor: true, roughness: 0.4 }));
  dial.rotation.x = Math.PI / 2;
  dial.position.z = 0.24;
  const bezel = solid(new THREE.TorusGeometry(0.3, 0.03, 12, 56), createClayMaterial("graphite", { metalness: 0.4 }));
  bezel.position.z = 0.29;
  const tick = createSurfaceMaterial("graphite", { tintHex: 0x2f3237, lockColor: true });
  const angleFor = (bar) => THREE.MathUtils.degToRad(215 - (bar / 12) * 250);
  for (let bar = 0; bar <= 12; bar++) {
    const major = bar % 3 === 0;
    const t = new THREE.Mesh(new THREE.BoxGeometry(major ? 0.07 : 0.035, major ? 0.016 : 0.009, 0.008), tick);
    const a = angleFor(bar);
    t.position.set(0.235 * Math.cos(a), 0.235 * Math.sin(a), 0.296);
    t.rotation.z = a;
    gauge.add(t);
  }
  const face = document.createElement("canvas");
  face.width = face.height = 512;
  const ink = face.getContext("2d");
  ink.fillStyle = "#2f3237";
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  ink.font = "600 62px sans-serif";
  for (let bar = 0; bar <= 12; bar += 3) {
    const a = angleFor(bar);
    ink.fillText(String(bar), 256 + 150 * Math.cos(a), 256 - 150 * Math.sin(a));
  }
  ink.font = "600 48px sans-serif";
  ink.fillText("bar", 256, 392);
  const faceTex = new THREE.CanvasTexture(face);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.anisotropy = 8;
  const print = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false }));
  print.position.z = 0.2925;
  gauge.add(print);
  const needle = new THREE.Group();
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.02, 0.012), createSurfaceMaterial("graphite", { tintHex: 0xe05a1e, lockColor: true }));
  hand.position.x = 0.05;
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), tick);
  add(needle, hand, hub);
  needle.position.z = 0.31;
  const regulator = solid(new THREE.CylinderGeometry(0.17, 0.17, 0.38, 32), createClayMaterial("clayDark", { metalness: 0.3 }));
  add(gauge, regulator, dial, bezel, needle);
  gauge.position.set(-0.12, -0.54, 0);
  stage.registerPart("gauge", gauge, { anchor: [0.3, 0.02, 0.28], accent: "orange" });

  // Boiler with a heat-exchanger tube
  const boiler = new THREE.Group();
  const store = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 1.84, 56, 1, false, Math.PI, Math.PI), glow(ACCENT_TOKENS.ember, 0.36));
  store.rotation.z = Math.PI / 2;
  store.rotation.y = 0;
  store.renderOrder = 2;
  const element = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.95, -0.36, 0.08], [0.55, -0.36, 0.08], [0.7, -0.32, 0], [0.55, -0.36, -0.12], [-0.95, -0.36, -0.12]].map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.2), 90, 0.035, 12),
    createSurfaceMaterial("clayDark", { tintHex: 0xc2532d, lockColor: true, roughness: 0.4, metalness: 0.4 }),
  );
  add(boiler,
    cutawayCylinder({ x0: -0.95, length: 1.9, rOuter: 0.6, rInner: 0.53, openDeg: 140, tone: "clayMid", metalness: 0.3, roughness: 0.4 }),
    cutawayCylinder({ x0: -1.02, length: 0.09, rOuter: 0.64, rInner: 0.16, openDeg: 140, tone: "graphite", metalness: 0.4 }),
    cutawayCylinder({ x0: 0.93, length: 0.09, rOuter: 0.64, rInner: 0.16, openDeg: 140, tone: "graphite", metalness: 0.4 }),
    cutawayCylinder({ x0: -1.0, length: 2.0, rOuter: 0.158, rInner: 0.13, openDeg: 150, tone: "clayLight", metalness: 0.2 }),
  );
  add(boiler,
    strut({ from: [-0.6, 0.05, -0.55], to: [-0.6, 0.05, -0.93], r: 0.09, tone: "clayDark" }),
    strut({ from: [0.6, 0.05, -0.55], to: [0.6, 0.05, -0.93], r: 0.09, tone: "clayDark" }),
    strut({ from: [-0.7, -0.45, -0.2], to: [-0.7, -0.83, -0.92], r: 0.05, tone: "graphite" }),
    strut({ from: [0.7, -0.45, -0.2], to: [0.7, -0.83, -0.92], r: 0.05, tone: "graphite" }),
  );
  boiler.position.set(-0.1, 0.95, 0);
  stage.registerPart("boiler", boiler, { anchor: [-0.86, 0.5, 0.2], accent: "ember" });

  const heat = new THREE.Group();
  add(heat, store, element);
  heat.position.copy(boiler.position);
  stage.registerPart("heat", heat, { anchor: [0.3, -0.12, 0.42], accent: "ember" });

  // Group head and shower screen
  const group = new THREE.Group();
  add(group,
    vertical({ x0: 0.72, length: 0.32, rOuter: 0.42, rInner: 0.1, tone: "clayMid", metalness: 0.3 }),
    vertical({ x0: 1.02, length: 0.08, rOuter: 0.17, rInner: 0.06, openDeg: 0, tone: "graphite", metalness: 0.4 }),
    vertical({ x0: 0.58, length: 0.15, rOuter: 0.68, rInner: 0.4, rOuterEnd: 0.42, rInnerEnd: 0.1, tone: "clayMid", metalness: 0.3 }),
    vertical({ x0: 0.33, length: 0.26, rOuter: 0.7, rInner: 0.6, tone: "clayMid", metalness: 0.3 }),
  );
  group.position.x = GX;
  stage.registerPart("group", group, { anchor: [0.25, 1.02, 0.2], accent: "orange" });

  const screen = new THREE.Group();
  screen.add(vertical({ x0: 0.34, length: 0.025, rOuter: 0.6, rInner: 0.01, tone: "graphite", metalness: 0.5, roughness: 0.3 }));
  const holes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.034, 10), createSurfaceMaterial("graphite", { tintHex: 0x17191c, lockColor: true }), 90);
  let hole = 0;
  for (let ring = 2; ring <= 6; ring++)
    for (let k = 0; k < 15; k++) {
      const a = THREE.MathUtils.degToRad(15 + 65 + 8 + (k / 14) * 214);
      holes.setMatrixAt(hole++, new THREE.Matrix4().makeTranslation(ring * 0.088 * Math.sin(a), 0.3525, ring * 0.088 * Math.cos(a)));
    }
  screen.add(holes);
  screen.position.x = GX;
  stage.registerPart("screen", screen, { anchor: [0.5, 0.352, 0.09], accent: "teal" });

  // Portafilter: basket, sieve, funnel, twin spout, handle
  const porta = new THREE.Group();
  const wood = createSurfaceMaterial("clayDark", { finish: "woodGrain", tintHex: 0x7b4a2b, darkTintHex: 0x95603a, lockColor: true, roughness: 0.5 });
  const grip = solid(new THREE.CapsuleGeometry(0.11, 0.72, 8, 24), wood, 60);
  const dir = new THREE.Vector3(1, -0.06, -0.1).normalize();
  grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  grip.position.copy(dir.clone().multiplyScalar(1.35)).add(new THREE.Vector3(0, 0.1, 0));
  const neckEnd = dir.clone().multiplyScalar(0.98);
  add(porta,
    vertical({ x0: -0.12, length: 0.44, rOuter: 0.65, rInner: 0.57, tone: "clayDark", metalness: 0.4, roughness: 0.4 }),
    vertical({ x0: -0.1, length: 0.42, rOuter: 0.56, rInner: 0.535, tone: "clayLight", metalness: 0.4 }),
    vertical({ x0: -0.125, length: 0.022, rOuter: 0.555, rInner: 0.01, tone: "graphite", metalness: 0.5 }),
    vertical({ x0: -0.42, length: 0.3, rOuter: 0.2, rInner: 0.1, rOuterEnd: 0.65, rInnerEnd: 0.55, tone: "clayDark", metalness: 0.4, roughness: 0.4 }),
    pipe({ points: [[0, -0.4, 0], [-0.08, -0.5, 0], [-0.17, -0.58, 0], [-0.18, -0.7, 0]], r: 0.06, flanges: false, tone: "clayDark" }),
    pipe({ points: [[0, -0.4, 0], [0.08, -0.5, 0], [0.17, -0.58, 0], [0.18, -0.7, 0]], r: 0.06, flanges: false, tone: "clayDark" }),
    strut({ from: [dir.x * 0.62, 0.07, dir.z * 0.62], to: [dir.x * 0.76, 0.06, dir.z * 0.76], r: 0.1, tone: "clayDark" }),
    strut({ from: [dir.x * 0.7, 0.07, dir.z * 0.7], to: [neckEnd.x, 0.1 + neckEnd.y, neckEnd.z], r: 0.06, tone: "graphite" }),
    grip,
  );
  porta.position.x = GX;
  stage.registerPart("porta", porta, { anchor: [-0.6, 0.02, 0.2], accent: "orange" });

  const bedPart = new THREE.Group();
  const bed = makeBed();
  bed.mesh.position.y = BED_Y;
  bedPart.add(bed.mesh);
  bedPart.position.x = GX;
  stage.registerPart("bed", bedPart, { anchor: [-0.4, 0.06, 0.02], accent: "orange" });

  // Water and coffee
  const cold = flowRibbon({
    curves: [
      [[-1.95, -1.6, 0.02], [-1.48, -1.47, 0.02], [-0.95, -1.41, 0.28], [-0.48, -1.41, 0.05]],
      [[-1.08, 0.95, 0.03], [-0.6, 0.97, 0.05], [-0.1, 0.95, 0.05]],
    ],
    radius: 0.03, color: "cobalt", speed: 0.5, particleCount: 22, opacity: 0.45, swirlAmp: 0.01,
  });
  stage.registerPart("cold", cold.group, { anchor: [-0.98, 0.97, 0.1], accent: "cobalt" });

  const warm = flowRibbon({
    curves: [[[-0.1, 0.95, 0.05], [0.4, 0.95, 0.05], [0.88, 0.95, 0.03]]],
    radius: 0.028, color: "ember", speed: 0.5, particleCount: 10, opacity: 0.42, swirlAmp: 0.008,
  });
  stage.registerPart("warm", warm.group, { anchor: [0.4, 0.97, 0.1], accent: "ember" });

  const hot = flowRibbon({
    curves: [
      ...[-0.4, -0.2, 0, 0.2, 0.4].map((dx) => [[GX, 1.02, 0], [GX + dx * 0.12, 0.72, 0.04], [GX + dx * 0.8, 0.5, 0.06], [GX + dx, 0.36, 0.06], [GX + dx, 0.17, 0.05]]),
    ],
    radius: 0.026, color: "ember", speed: 0.5, particleCount: 30, opacity: 0.4, swirlAmp: 0.008,
  });
  const head = liquidVolume({ y0: 0.185, height: 0.39, radius: 0.53, openDeg: 130, color: "ember", opacity: 0.1 });
  head.position.x = GX;
  hot.group.add(head);
  stage.registerPart("hot", hot.group, { anchor: [GX - 0.2, 0.55, 0.12], accent: "ember" });

  const coffee = new THREE.Group();
  const streamMat = glow(COFFEE, 0.92);
  const streams = [-0.18, 0.18].map((dx) => {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.017, 1, 16), streamMat);
    s.position.set(GX + dx, -1, 0);
    coffee.add(s);
    return s;
  });
  const drops = flowRibbon({
    curves: [-0.32, -0.1, 0.12, 0.34].map((dx) => [[GX + dx, -0.13, 0.05], [GX + dx * 0.5, -0.28, 0.05], [GX + dx * 0.15, -0.42, 0.04]]),
    radius: 0.02, color: "gold", speed: 0.5, particleCount: 14, opacity: 0.45, swirlAmp: 0.004,
  });
  coffee.add(drops.group);
  stage.registerPart("coffee", coffee, { anchor: [GX + 0.2, -0.76, 0.04], accent: "gold" });

  const cup = new THREE.Group();
  const pivot = new THREE.Group();
  const liquid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.372, 0.372, 1, 56).translate(0, 0.5, 0),
    createSurfaceMaterial("clayDark", { tintHex: COFFEE, darkTintHex: 0x5f3219, lockColor: true, roughness: 0.3 }),
  );
  pivot.add(liquid);
  pivot.position.y = 0.08;
  // One mark on the glass: the 40 g challenge target
  const GRAM = 0.0118;
  const mark = (grams, hex) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.009, 8, 64), createSurfaceMaterial("graphite", { tintHex: hex, lockColor: true }));
    m.rotation.x = Math.PI / 2;
    m.position.y = 0.08 + grams * GRAM;
    return m;
  };
  add(cup,
    glassVessel({ y0: 0, height: 0.78, rOuter: 0.42, rInner: 0.38, baseThick: 0.07, openDeg: 0.001, opacity: 0.1 }),
    pivot,
  );
  cup.position.set(GX, CUP_Y - 0.07, 0);
  stage.registerPart("cup", cup, { anchor: [0.4, 0.3, 0.05], accent: "gold" });

  const goal = new THREE.Group();
  goal.add(mark(40, 0x0d9488));
  goal.position.copy(cup.position);
  stage.registerPart("goal", goal, { anchor: [0.43, 0.08 + 40 * GRAM, 0.03], accent: "teal" });

  const now = { bar: 9, grind: 100, grams: 36.5, set: false };
  let elapsed = 0;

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
      const d = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
      elapsed += d;
      const bar = Number(sim.pressureBar ?? 9);
      const grind = Number(sim.grindPct ?? 100);
      const grams = Number(sim.cupGrams ?? 36.5);
      const flow = Number(sim.flowGps ?? 1.82) / 1.82;
      const ease = now.set && d > 0 ? 1 - Math.exp(-d * 7) : 1;
      const moved = Math.abs(bar - now.bar) + Math.abs(grind - now.grind) / 10 > 0.002;
      now.bar += (bar - now.bar) * ease;
      now.grind += (grind - now.grind) * ease;
      now.grams += (grams - now.grams) * ease;
      if (moved || !now.set) bed.set(now.grind, now.bar / 12);
      now.set = true;

      needle.rotation.z = angleFor(now.bar);
      plunger.setStroke((Math.sin(elapsed * 9) * 0.5 + 0.5) * 0.1);
      const top = now.grams * GRAM;
      pivot.scale.y = top;
      const surface = CUP_Y - 0.07 + 0.08 + top;
      const width = Math.sqrt(clamp(flow, 0.15, 1.6)) * (1 + 0.04 * Math.sin(elapsed * 11));
      for (const s of streams) {
        s.scale.set(width, -0.69 - surface, width);
        s.position.y = (-0.69 + surface) / 2;
      }
      const speedScale = 0.25 + flow * 0.95;
      cold.update(d, { speedScale });
      warm.update(d, { speedScale });
      hot.update(d, { speedScale });
      drops.update(d, { speedScale, opacityScale: 0.6 + flow * 0.4 });
      stage.render(d);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
