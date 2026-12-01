// Materials for the cell bench, and the small geometry helpers the scene shares.
// Units: scene units, 1 µm = anatomy.UNIT (see anatomy.js). Colour meaning follows the lab style:
// blue = the cell's own machinery, green = healthy or protected, orange/red = danger and death,
// purple = the virus. Every surface gets a procedural detail; a flat colour is a defect.
//
// Two rules keep the load short and the look wet instead of plastic:
//   - one material per KIND of part, never one per part. Variety comes from the noise, which is
//     offset by the object's own position (see `organic`), so nine mitochondria are nine different
//     shapes out of one shader instead of nine shader builds;
//   - clearcoat is for lacquer. A cell is water with fat around it: low clearcoat, high roughness,
//     and what gloss there is comes from the environment map.
import * as THREE from 'three/webgpu';
import {
  color, float, vec3, vec4, uniform, mix, abs, select, sin, cos, mrt, attribute, clamp,
  positionWorld, positionLocal, normalWorld, frontFacing, normalView, cameraViewMatrix, transformNormalToView,
  materialColor, materialRoughness, materialMetalness, mx_noise_float, mx_fractal_noise_float,
  normalize, cross, dot, cameraPosition, max, oneMinus, time, modelPosition, smoothstep,
} from 'three/tsl';

export const PALETTE = {
  blue: new THREE.Color(0x58a6ff),
  link: new THREE.Color(0x79c0ff),
  green: new THREE.Color(0x3fb950),
  orange: new THREE.Color(0xffa657),
  red: new THREE.Color(0xf85149),
  purple: new THREE.Color(0xd2a8ff),
  cut: new THREE.Color(0x7d4a5e), // the section faces of a cut cell: wet tissue, not painted metal
};

export const ACCENT = {
  blue: PALETTE.blue, green: PALETTE.green, orange: PALETTE.orange, red: PALETTE.red, purple: PALETTE.purple,
};

/** For additive or unlit helpers that must not bloom. */
export const noGlow = () => mrt({ emissive: vec4(0, 0, 0, 1) });

export function mesh(geometry, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

const standard = (hex, roughness, metalness = 0, extra = {}) =>
  new THREE.MeshStandardNodeMaterial({ color: hex, roughness, metalness, ...extra });
const physical = (hex, roughness, metalness = 0, extra = {}) =>
  new THREE.MeshPhysicalNodeMaterial({ color: hex, roughness, metalness, ...extra });

/** Living surfaces are never smooth: a fine grain in colour and roughness, in the part's own frame. */
function wet(material, scale, colourAmount = 0.1, roughAmount = 0.12, position = positionLocal) {
  const n = mx_noise_float(position.mul(scale));
  material.colorNode = materialColor.mul(n.mul(colourAmount).add(1));
  material.roughnessNode = materialRoughness.add(n.mul(roughAmount)).clamp(0.05, 1);
  return material;
}

/** Bigger, softer blotches on top of the grain: the mottled look of a fluorescence micrograph. */
function mottled(material, scale, amount = 0.18) {
  const n = mx_fractal_noise_float(positionLocal.mul(scale).add(modelPosition.mul(13)), 3, 2, 0.5);
  material.colorNode = materialColor.mul(n.mul(amount).add(1));
  material.roughnessNode = materialRoughness.add(n.mul(0.1)).clamp(0.05, 1);
  return material;
}

/**
 * Pushes the surface in and out with noise, so a bag of enzymes is a bag and not a ball. The noise
 * is offset by where the object stands, so every copy of one material comes out a different shape
 * and the scene still builds one shader.
 */
export function organic(material, scale, amount = 0.09) {
  material.positionNode = positionLocal.mul(mx_noise_float(positionLocal.mul(scale).add(modelPosition.mul(29))).mul(amount).add(1));
  return material;
}

export function createMaterials(environment, planes = []) {
  const hero = (material, intensity) => {
    material.envMap = environment;
    material.envMapIntensity = intensity;
    return material;
  };

  // ---- the surface of the hero cell ----
  // A thin sheet of fat and water: it lets most of the light through, bends it a little, and shows
  // a faint oil-on-water colour where it is edge on. Almost no clearcoat: this is not lacquer.
  const membrane = hero(physical(0x86b0e0, 0.3, 0, {
    transmission: 0.92, thickness: 0.16, ior: 1.38, clearcoat: 0.12, clearcoatRoughness: 0.5,
    iridescence: 0.3, iridescenceIOR: 1.3, iridescenceThicknessRange: [140, 520],
    transparent: true, opacity: 1, side: THREE.DoubleSide, attenuationDistance: 1.6,
    attenuationColor: new THREE.Color(0x35618f),
  }), 0.7);
  membrane.name = 'membrane';
  {
    // The texture of the sheet, and a rim that brightens where it turns away: the look of a cell
    // under a fluorescence microscope, where the edge of a membrane is the brightest part of it.
    const grain = mx_fractal_noise_float(positionLocal.mul(19), 4, 2, 0.55);
    const fine = mx_noise_float(positionLocal.mul(90));
    membrane.roughnessNode = float(0.26).add(grain.mul(0.14)).add(fine.mul(0.06)).clamp(0.08, 0.8);
    const rim = oneMinus(abs(dot(normalize(cameraPosition.sub(positionWorld)), normalWorld))).pow(2.4);
    membrane.colorNode = mix(color(0x6d97cc), color(0xc8e0ff), rim.mul(0.9).add(grain.mul(0.14)));
  }

  // The inner face of the sheet. It only has to give the cut a thickness and darken what you see
  // through the cell, so it is a cheap material: no transmission, no iridescence, no fractal noise.
  // The outer shell is one of the most expensive shaders on the bench and there is no sense in
  // building it twice.
  const membraneInner = wet(hero(physical(0x4c74a8, 0.5, 0, {
    transparent: true, opacity: 0.55, side: THREE.DoubleSide,
  }), 0.4), 24, 0.12, 0.12);
  membraneInner.name = 'membraneInner';

  // ---- inside ----
  const envelope = mottled(wet(hero(physical(0x6d9fe4, 0.42, 0, {
    transmission: 0.6, thickness: 0.1, ior: 1.38, clearcoat: 0.1, transparent: true, side: THREE.DoubleSide,
  }), 0.7), 30), 6, 0.14);
  envelope.name = 'envelope';

  const nucleoplasm = mottled(standard(0x3f6fae, 0.78), 5, 0.24);
  nucleoplasm.name = 'nucleoplasm';
  const nucleolus = mottled(wet(standard(0x24507f, 0.7), 40), 9, 0.3);
  const chromatin = mottled(wet(hero(physical(0xa9c9ff, 0.6, 0, { clearcoat: 0.08 }), 0.5), 34, 0.14), 7, 0.2);
  const spindle = standard(0xbfd8ff, 0.6);
  spindle.transparent = true;
  spindle.opacity = 0.55;

  const erSheet = mottled(wet(hero(physical(0x4f93d6, 0.55, 0, {
    clearcoat: 0.1, clearcoatRoughness: 0.5, transmission: 0.2, thickness: 0.04, transparent: true, side: THREE.DoubleSide,
  }), 0.6), 28), 6, 0.16);
  erSheet.name = 'erSheet';
  const erTube = wet(hero(physical(0x53a0d2, 0.52, 0, { clearcoat: 0.1 }), 0.6), 26);
  const ribosome = wet(standard(0x5fce7e, 0.6), 220, 0.16, 0.14);
  const golgi = mottled(wet(hero(physical(0x3fa5c9, 0.5, 0, { clearcoat: 0.12, clearcoatRoughness: 0.5 }), 0.7), 30), 8, 0.18);
  golgi.name = 'golgi';
  const vesicle = hero(physical(0x7fd6a8, 0.4, 0, { clearcoat: 0.15, transmission: 0.3, thickness: 0.02, transparent: true }), 0.8);

  // Power stations: warm, because energy is warm everywhere in the lab's colour code.
  const mitoOuter = organic(mottled(wet(hero(physical(0xe08a4a, 0.5, 0, { clearcoat: 0.12, clearcoatRoughness: 0.5 }), 0.7), 42), 11, 0.2), 22, 0.08);
  mitoOuter.name = 'mitoOuter';
  const cristae = wet(hero(physical(0xffb877, 0.45, 0, { clearcoat: 0.12 }), 0.8), 60, 0.16, 0.14);

  const lysosome = organic(mottled(wet(hero(physical(0xe0a44f, 0.55, 0, { clearcoat: 0.12, clearcoatRoughness: 0.45 }), 0.7), 50), 14, 0.22), 28, 0.1);
  const peroxisome = organic(mottled(wet(hero(physical(0x63c07a, 0.56, 0, { clearcoat: 0.1 }), 0.6), 50), 14, 0.2), 28, 0.1);
  const endosomeAcid = uniform(0); // how sour the sorting bubble has turned
  const endosome = organic(mottled(wet(hero(physical(0xb08ad8, 0.52, 0, {
    clearcoat: 0.12, transmission: 0.2, thickness: 0.04, transparent: true,
  }), 0.7), 46), 13, 0.22), 26, 0.1);
  endosome.name = 'endosome';
  endosome.colorNode = mix(endosome.colorNode, color(0xff8a5c), endosomeAcid.mul(0.75));
  const proteasome = wet(hero(physical(0xd6a06a, 0.42, 0.15, { clearcoat: 0.15 }), 0.7), 160, 0.12, 0.12);

  const microtubule = wet(hero(physical(0x9dc4f0, 0.42, 0, { clearcoat: 0.15, clearcoatRoughness: 0.4 }), 0.7), 140, 0.1, 0.12);
  const centriole = wet(hero(physical(0xc3d8f5, 0.35, 0.1, { clearcoat: 0.2 }), 0.8), 200, 0.1, 0.1);
  const actin = wet(standard(0x7fd39a, 0.6), 180, 0.14, 0.14);
  const junction = wet(standard(0x74d2a4, 0.55), 90, 0.12, 0.12);
  junction.name = 'junction';
  const motor = wet(hero(physical(0x86e2a8, 0.42, 0, { clearcoat: 0.18 }), 0.8), 260, 0.12, 0.1);

  // ---- the virus, and the cells that answer it ----
  const virusCoat = mottled(wet(hero(physical(0xb07ee8, 0.38, 0, {
    clearcoat: 0.25, clearcoatRoughness: 0.3, iridescence: 0.3, iridescenceIOR: 1.3,
  }), 1), 300, 0.12), 60, 0.16);
  virusCoat.name = 'virusCoat';
  const virusSpike = wet(hero(physical(0xdcb6ff, 0.34, 0, { clearcoat: 0.25 }), 1), 400, 0.1, 0.1);
  const virusRna = standard(0xf0d9ff, 0.5);

  const tCell = mottled(wet(hero(physical(0xe0655c, 0.52, 0, { clearcoat: 0.12, clearcoatRoughness: 0.5 }), 0.7), 24), 5, 0.2);
  tCell.name = 'tCell';
  const macrophage = mottled(wet(hero(physical(0x57a86a, 0.58, 0, { clearcoat: 0.1, clearcoatRoughness: 0.5 }), 0.6), 18), 4, 0.2);
  macrophage.name = 'macrophage';
  const mhc = wet(hero(physical(0xff7a70, 0.42, 0, { clearcoat: 0.2 }), 0.8), 320, 0.12, 0.1);

  // ---- the set ----
  const basement = mottled(wet(standard(0x4a4250, 0.92), 16), 3, 0.2);
  const matrix = mottled(wet(standard(0x332c3c, 0.95), 12), 3, 0.18);
  const fibre = wet(standard(0x554a5c, 0.9), 40, 0.12, 0.1);
  const plinth = wet(standard(0x1b2029, 0.36, 0.85), 30, 0.05, 0.08, positionWorld);
  const strip = standard(0x000000, 0.4);
  strip.emissiveNode = color(PALETTE.blue).mul(0.12);

  const m = {
    membrane, membraneInner, envelope, nucleoplasm, nucleolus, chromatin, spindle,
    erSheet, erTube, ribosome, golgi, vesicle, mitoOuter, cristae, lysosome, peroxisome, endosome,
    endosomeAcid, proteasome, microtubule, centriole, actin, junction, motor, virusCoat, virusSpike,
    virusRna, tCell, macrophage, mhc, basement, matrix, fibre, plinth, strip,
  };
  // One cut version per kind of part, built once: the wedge through the hero cell shows a section
  // face on every solid body, and a section face is a shader like any other.
  m.cut = {};
  for (const key of ['nucleoplasm', 'nucleolus', 'erSheet', 'golgi', 'mitoOuter', 'lysosome', 'peroxisome', 'endosome']) {
    m.cut[key] = sectioned(m[key], planes);
  }
  return m;
}

/**
 * The neighbours: one material for the whole lining. Two instanced attributes drive it —
 * `tint` gives each cell its own blue so the block is not a row of copies, and `shield` turns it
 * to the green of the guarded state when the alarm reaches it.
 */
export function neighbourMaterial(m) {
  const material = m.membrane.clone();
  material.name = 'neighbour';
  material.transmission = 0.45; // cheaper than the hero cell, and it must read as solid tissue
  material.thickness = 0.4;
  material.iridescence = 0;
  const shield = attribute('shield', 'float');
  const tint = attribute('tint', 'float');
  const grain = mx_fractal_noise_float(positionLocal.mul(13).add(tint.mul(37)), 4, 2, 0.55);
  const base = mix(color(0x4d7cb4), color(0x7aa6d8), tint).mul(grain.mul(0.16).add(0.94));
  const rim = oneMinus(abs(dot(normalize(cameraPosition.sub(positionWorld)), normalWorld))).pow(2.4);
  material.colorNode = mix(base.add(rim.mul(0.22)), color(PALETTE.green).mul(0.75), shield.mul(0.8));
  material.roughnessNode = float(0.4).add(grain.mul(0.16)).clamp(0.1, 0.9);
  return material;
}

/**
 * The cilia of the neighbours, as one mesh. They bend in the vertex stage, and the phase of the
 * bend runs across the tissue, so the field beats in a wave the way real cilia do (the metachronal
 * wave that moves the mucus along). `apex` is the height their bases stand at, `length` their length.
 */
export function ciliaMaterial(m, apex, length) {
  const material = m.microtubule.clone();
  material.name = 'cilia';
  material.color = new THREE.Color(0xa8cfe8);
  // Height above the base, 0 at the foot and 1 at the tip. The instance transform is a translation
  // and a scale only (no turn), so after instancing the hair still stands along y.
  const h = clamp(positionLocal.y.sub(apex).div(length), 0, 1).toVar();
  const lean = h.mul(h);
  const phase = positionLocal.x.mul(26).add(positionLocal.z.mul(15)).sub(time.mul(7));
  const swing = sin(phase).mul(length * 0.42);
  const roll = cos(phase).mul(length * 0.16);
  material.positionNode = vec3(
    positionLocal.x.add(swing.mul(lean)),
    positionLocal.y.sub(lean.mul(length * 0.1)),
    positionLocal.z.add(roll.mul(lean)),
  );
  const shimmer = mx_noise_float(positionLocal.mul(40));
  material.colorNode = mix(color(0x86b6d8), color(0xd6ecff), h.mul(0.7).add(shimmer.mul(0.15)));
  material.roughnessNode = float(0.45).add(shimmer.mul(0.12));
  return material;
}

/**
 * The alarm, and only the alarm, glows: an expanding shell of light that leaves the cell when the
 * interferon goes out. `level` 0..1 sets its brightness.
 */
export function alarmMaterial() {
  const level = uniform(0);
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const edge = oneMinus(abs(dot(normalize(cameraPosition.sub(positionWorld)), normalWorld))).pow(1.6);
  const tint = color(PALETTE.green).mul(edge.mul(2.2).add(0.25));
  material.colorNode = vec4(tint, edge.mul(level).mul(0.65));
  material.mrtNode = mrt({ emissive: vec4(tint.mul(level), 1) }); // the one real emitter: it may bloom
  return { material, level };
}

/**
 * The highlight of the part the user picked: a thin glowing skin just outside the part, the only
 * other thing on the bench allowed into the bloom pass. One material for every part, so picking a
 * part never compiles a shader and never stalls the frame; `tint` takes the part's accent colour.
 */
export function highlightMaterial() {
  const tint = uniform(new THREE.Color(0x79c0ff));
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending });
  const pulse = sin(time.mul(3.4)).mul(0.18).add(0.55);
  const glow = tint.mul(pulse);
  material.colorNode = vec4(glow, pulse.mul(0.5));
  material.mrtNode = mrt({ emissive: vec4(glow.mul(0.8), 1) });
  return { material, tint };
}

/**
 * The same material with its cut faces closed. A clipped body shows its own back faces through the
 * opening; those are drawn as wet tissue — grainy, with the speckle of everything the section went
 * through — and lit with the normal of the nearest cut plane, so the opening reads as a section and
 * not as a hole. `planes` are world-space THREE.Plane objects.
 * (The pattern is the one used on the engines bench.)
 */
export function sectioned(base, planes, cutColour = PALETTE.cut) {
  const material = base.clone();
  material.name = `${base.name || base.type}-cut`;
  material.side = THREE.DoubleSide;
  material.shadowSide = THREE.DoubleSide;
  material.transmission = 0; // a section cap is opaque, or the cut reads as a hole
  material.transparent = false;
  if (planes.length === 0) return material;
  const normals = planes.map((p) => uniform(p.normal));
  const constants = planes.map((p) => uniform(0).onRenderUpdate(() => p.constant));
  let nearest = normals[0];
  if (planes.length === 2) {
    const d0 = abs(normals[0].dot(positionWorld).add(constants[0]));
    const d1 = abs(normals[1].dot(positionWorld).add(constants[1]));
    nearest = select(d0.lessThan(d1), normals[0], normals[1]);
  }
  const cutNormal = cameraViewMatrix.mul(vec4(nearest.negate(), 0)).xyz.normalize();
  // The face of a cut through tissue: fine grain, darker speckles where the section went through
  // something denser, and a wet sheen that is nothing like paint.
  const grain = mx_fractal_noise_float(positionWorld.mul(70), 4, 2, 0.6);
  const speckle = smoothstep(0.25, 0.6, mx_noise_float(positionWorld.mul(220)));
  // The cut face keeps the colour of what was cut, darkened and mixed with the wet pink of tissue,
  // so a sectioned mitochondrion still reads as a mitochondrion and not as a painted lid.
  const inside = vec3(base.colorNode ?? materialColor).mul(0.55);
  const face = mix(inside, color(cutColour), 0.45).mul(grain.mul(0.22).add(0.92)).mul(oneMinus(speckle.mul(0.35)));
  material.colorNode = select(frontFacing, base.colorNode ?? materialColor, face);
  material.roughnessNode = select(frontFacing, base.roughnessNode ?? materialRoughness, float(0.55).add(grain.mul(0.2)));
  material.metalnessNode = select(frontFacing, base.metalnessNode ?? materialMetalness, float(0));
  material.normalNode = select(frontFacing, normalView, cutNormal);
  return material;
}

// ---------- shape helpers ----------

/**
 * A superellipsoid direction map, written as plain node maths so it can be inlined anywhere:
 * takes a point on a unit sphere and returns the point on a rounded column of half-width `rx`, `rz`
 * and half-height `hy`. `e` sets how square the shoulders are (2 = an ellipsoid, 6 = nearly a
 * cylinder). Used for the hero cell, the neighbours and the nucleus, on the GPU and on the CPU
 * (see `superPointCPU`), so the decorations sit exactly on the surface the shader draws.
 */
export const superShape = (n, rx, hy, rz, e) => {
  const ax = abs(n.x).div(rx).pow(e);
  const ay = abs(n.y).div(hy).pow(e);
  const az = abs(n.z).div(rz).pow(e);
  return n.div(max(ax.add(ay).add(az), float(1e-6)).pow(float(1).div(e)));
};

/** The same map on the CPU, for placing microvilli, pins and docking points on the surface. */
export function superPointCPU(n, rx, hy, rz, e) {
  const s = (Math.abs(n.x) / rx) ** e + (Math.abs(n.y) / hy) ** e + (Math.abs(n.z) / rz) ** e;
  return n.clone().divideScalar(Math.max(s, 1e-6) ** (1 / e));
}

/** How wide the column still is at a height, as a fraction of its half width. */
export const outlineRadius = (yFraction, e) => (1 - Math.abs(yFraction) ** e) ** (1 / e);

/**
 * The belt of protein that seals the top of one cell to the next. It follows the outline of the
 * cell at that height, so it lies against the surface instead of standing off it like a hoop.
 */
export function beltGeometry(rx, rz, hy, yFraction, e, tube = 0.0055) {
  const k = outlineRadius(yFraction, e) * 0.995;
  const points = [];
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    points.push(new THREE.Vector3(
      Math.sign(c) * Math.abs(c) ** (2 / e) * rx * k,
      hy * yFraction,
      Math.sign(s) * Math.abs(s) ** (2 / e) * rz * k,
    ));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 96, tube, 7, true);
}

/**
 * Builds a displaced surface from a unit sphere: `shape(direction) -> position node`. The normal is
 * taken from three samples of the same function, so a strong deformation (a bleb, a cleavage furrow)
 * is lit correctly. Returns { positionNode, normalNode } for a node material.
 */
export function displacedSphere(shape, eps = 0.02) {
  const base = normalize(positionLocal);
  const helper = select(abs(base.y).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 1, 0));
  const t1 = normalize(cross(helper, base));
  const t2 = cross(base, t1);
  const p0 = shape(base).toVar('shapePoint');
  const p1 = shape(normalize(base.add(t1.mul(eps))));
  const p2 = shape(normalize(base.add(t2.mul(eps))));
  return {
    positionNode: p0,
    // `normalNode` is read in view space (NodeMaterial.setupNormal feeds normalView), so the local
    // normal of the displaced surface is transformed before it is handed over.
    normalNode: transformNormalToView(normalize(cross(p1.sub(p0), p2.sub(p0)))),
  };
}

/** A cylinder along x, so tubes and rails can be laid out in the cell's own frame. */
export function cylinderX(radius, length, segments = 24) {
  const g = new THREE.CylinderGeometry(radius, radius, length, segments, 1, false);
  g.rotateZ(-Math.PI / 2);
  return g;
}

/** Lathe profile [r, y] pairs around y. */
export function lathe(points, segments = 40) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

/** Invisible simple volume for the raycaster, on layer 1 so it is never drawn. */
export function pickVolume(geometry, part) {
  const volume = new THREE.Mesh(geometry, new THREE.MeshBasicNodeMaterial());
  volume.layers.set(1);
  volume.userData.part = part;
  volume.name = `pick-${part}`;
  return volume;
}

/** Deterministic noise, so the scene looks the same on every visit (mulberry32). */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
