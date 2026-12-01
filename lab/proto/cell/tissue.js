// The set: the hero cell stands at the front edge of a cut block of airway lining, with its
// neighbours behind and beside it, so nothing stands between the camera and the opened cell.
// By default the bench shows the one cell alone on a small cut disc of basement membrane (the
// stand); the block and the neighbours come back only for the two simulations (setPresence).
// The neighbours are one instanced mesh with one material: fifteen materials for fifteen cells cost
// a second and a half of the load and looked like a row of copies anyway.
// Lighting and backdrop follow the shared lab style (see lab/proto/README.md).
import * as THREE from 'three/webgpu';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { color, mix, screenUV } from 'three/tsl';
import { mesh, superPointCPU, pickVolume, seeded, beltGeometry, ciliaMaterial, neighbourMaterial } from './materials.js';
import { TAU, µ, CELL } from './shape.js';

// The block: wider than deep, and its front face passes just in front of the hero cell.
export const BLOCK = { x: µ(26), front: µ(6.5), back: µ(30), base: -µ(7), basement: µ(0.7), matrix: µ(3.6) };
export const PLINTH = { x: µ(29), front: µ(10), back: µ(33), height: µ(1.8), top: -µ(7) - µ(0.7) - µ(3.6) };

const BODY = { rx: µ(4.6), rz: µ(4.4), hy: µ(6.6), e: 3.2 };
const BELT_Y = 0.7; // where the seal sits, as a fraction of the half height
const CILIA_LENGTH = µ(6.4);

// Where the neighbours stand. Nothing is placed in front of the hero cell (positive z), so the
// opened side of the cell is always clear. Slot 0 is the one the sister moves into after the
// division, and it stays empty until then.
const SLOTS = [
  [-µ(11.2), -µ(1.5)], [µ(11.2), -µ(1.8)],
  [-µ(4.9), -µ(9.2)], [µ(4.9), -µ(9.4)], [-µ(14.2), -µ(8.6)], [µ(14.2), -µ(8.4)],
  [0, -µ(17.6)], [-µ(9.6), -µ(17.2)], [µ(9.6), -µ(17.4)],
  [-µ(19), -µ(16.6)], [µ(19), -µ(16.4)], [-µ(18.8), -µ(1.2)], [µ(18.8), -µ(1.4)],
  [-µ(4.8), -µ(25)], [µ(4.8), -µ(24.8)], [-µ(14), -µ(24.6)], [µ(14), -µ(24.4)],
];
// The cells that carry cilia: only in the back rows, so their hairs never cross the hero cell.
const CILIATED = new Set([6, 7, 8, 9, 10, 13, 14, 15, 16]);
const CILIA_PER_CELL = 44;

/** A columnar cell body, built by pushing a sphere onto the superellipsoid of the cell shape. */
export function columnGeometry(rx, hy, rz, e, segments = 44, rings = 30) {
  const geometry = new THREE.SphereGeometry(1, segments, rings);
  const position = geometry.attributes.position;
  const n = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(position, i).normalize();
    const p = superPointCPU(n, rx, hy, rz, e);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The lining: the neighbours, the seal between them, the sheet they stand on and the tissue under
 * it. The guarded state of each cell rides in its instance colour, so the alarm can reach them one
 * after another without a material each.
 */
export function buildTissue(m) {
  const group = new THREE.Group();
  group.name = 'tissue';
  const rand = seeded(1024);

  const count = SLOTS.length;
  const geometry = columnGeometry(BODY.rx, BODY.hy, BODY.rz, BODY.e);
  // Two numbers per cell, read by neighbourMaterial in the shader: its own shade of blue, and how
  // far the alarm has reached it. An instanced attribute costs nothing; a material per cell cost a
  // second and a half.
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
  const shield = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
  geometry.setAttribute('tint', tint);
  geometry.setAttribute('shield', shield);
  const bodies = new THREE.InstancedMesh(geometry, neighbourMaterial(m), count);
  bodies.name = 'neighbours';
  bodies.castShadow = true;
  bodies.receiveShadow = true;
  const nuclei = new THREE.InstancedMesh(new THREE.SphereGeometry(µ(2.5), 22, 16), m.nucleoplasm, count);
  nuclei.name = 'neighbour nuclei';
  nuclei.castShadow = false;
  // The seal follows the outline of the cell at that height, so it lies flush against the surface
  // instead of standing off it like a hoop.
  const belts = new THREE.InstancedMesh(beltGeometry(BODY.rx, BODY.rz, BODY.hy, BELT_Y, BODY.e), m.junction, count);
  belts.name = 'tight junctions';
  belts.castShadow = false;

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  const poses = []; // where each neighbour's nucleus and seal sit, so they can shrink away inside it
  const cells = SLOTS.map(([x, z], index) => {
    // One scale per cell, the same on every axis: a squashed instance would tilt its own normals.
    const size = 0.86 + rand() * 0.2; // never taller than the hero cell, or its base would sink through the sheet
    const hy = BODY.hy * size;
    const y = CELL.hy - hy; // every apex reaches the same line: the surface of the airway
    position.set(x, y, z);
    quaternion.setFromAxisAngle(UP, rand() * TAU);
    scale.setScalar(size);
    matrix.compose(position, quaternion, scale);
    bodies.setMatrixAt(index, matrix);
    belts.setMatrixAt(index, matrix);
    matrix.compose(position.clone().setY(y - hy * 0.42), quaternion, scale);
    nuclei.setMatrixAt(index, matrix);
    tint.setX(index, rand());

    poses.push({ quaternion: quaternion.clone(), size, body: position.clone(), nucleus: position.clone().setY(y - hy * 0.42) });
    const pick = pickVolume(columnGeometry(BODY.rx * size * 1.03, hy * 1.03, BODY.rz * size * 1.03, BODY.e, 14, 10), 'neighbour');
    pick.position.set(x, y, z);
    group.add(pick);
    return { index, size, hy, home: new THREE.Vector3(x, y, z), distance: Math.hypot(x, z), pick };
  });
  tint.needsUpdate = true;
  group.add(bodies, nuclei, belts);

  // The cilia of the back rows: one mesh for the lot, bending in a travelling wave (ciliaMaterial).
  const ciliated = cells.filter((c) => CILIATED.has(c.index));
  const hair = new THREE.CylinderGeometry(µ(0.09), µ(0.13), CILIA_LENGTH, 6, 14);
  hair.translate(0, CILIA_LENGTH / 2, 0);
  const cilia = new THREE.InstancedMesh(hair, ciliaMaterial(m, CELL.hy, CILIA_LENGTH), ciliated.length * CILIA_PER_CELL);
  cilia.name = 'cilia';
  cilia.castShadow = false;
  cilia.material.transparent = true; // the hairs fade with their cells: transparent from the start, or the fade would build a new shader
  let slot = 0;
  for (const cell of ciliated) {
    for (let i = 0; i < CILIA_PER_CELL; i++) {
      const a = rand() * TAU;
      const r = Math.sqrt(rand()) * BODY.rx * cell.size * 0.82;
      position.set(cell.home.x + Math.cos(a) * r, CELL.hy - µ(0.35), cell.home.z + Math.sin(a) * r);
      matrix.compose(position, NO_TURN, scale.setScalar(0.82 + rand() * 0.36));
      cilia.setMatrixAt(slot++, matrix);
    }
  }
  group.add(cilia);

  // The sheet the cells stand on, and the tissue below it: the floor of the diorama, cut flat at
  // the front so the block reads as a sample and not as an island.
  const depth = BLOCK.front + BLOCK.back;
  const centre = (BLOCK.front - BLOCK.back) / 2;
  const base = new THREE.Group();
  base.name = 'block';
  const sheet = mesh(new THREE.BoxGeometry(BLOCK.x * 2, BLOCK.basement, depth), m.basement, { cast: false, receive: true });
  sheet.position.set(0, BLOCK.base - BLOCK.basement / 2, centre);
  sheet.name = 'basement membrane';
  const under = mesh(new THREE.BoxGeometry(BLOCK.x * 2, BLOCK.matrix, depth), m.matrix, { cast: false, receive: true });
  under.position.set(0, BLOCK.base - BLOCK.basement - BLOCK.matrix / 2, centre);
  under.name = 'connective tissue';
  base.add(sheet, under);

  // Fibres and small vessels in the tissue under the sheet, so the base is not a flat slab.
  const frand = seeded(555);
  const fibres = new THREE.Group();
  fibres.name = 'fibres';
  for (let i = 0; i < 16; i++) {
    const points = [];
    for (let k = 0; k < 4; k++) {
      points.push(new THREE.Vector3(
        (frand() - 0.5) * BLOCK.x * 2,
        BLOCK.base - BLOCK.basement - frand() * BLOCK.matrix,
        BLOCK.front - frand() * depth,
      ));
    }
    fibres.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 14, µ(0.14), 5, false), m.fibre, { cast: false, receive: false }));
  }
  base.add(fibres);
  group.add(base);

  /**
   * How much of the tissue is there, 0 (the one cell alone) .. 1 (the whole block). The neighbours
   * fade (their bodies and hairs by opacity; the nuclei and seals, whose materials the hero cell
   * and the T cell share, shrink away inside the fading bodies), and the block draws in under the
   * hero cell to the size of its stand. At 0 the group shrinks away, so it casts no shadow and
   * catches no taps.
   */
  let shownSee = 1;
  function setPresence(p) {
    const see = THREE.MathUtils.smoothstep(p, 0.3, 1);
    bodies.material.opacity = see;
    cilia.material.opacity = see;
    bodies.castShadow = see > 0.5;
    if (Math.abs(see - shownSee) > 1e-4 || (see !== shownSee && (see === 0 || see === 1))) {
      shownSee = see;
      poses.forEach((pose, i) => {
        const k = pose.size * Math.max(0.001, see);
        matrix.compose(pose.body, pose.quaternion, scale.setScalar(k));
        belts.setMatrixAt(i, matrix);
        matrix.compose(pose.nucleus, pose.quaternion, scale);
        nuclei.setMatrixAt(i, matrix);
      });
      belts.instanceMatrix.needsUpdate = true;
      nuclei.instanceMatrix.needsUpdate = true;
    }
    const k = Math.max(0.001, 1 - (1 - p) ** 2);
    base.scale.set(k, 1, k);
    group.scale.setScalar(p < 0.002 ? 0.0001 : 1);
  }

  return { group, base, cells, bodies, nuclei, belts, cilia, setPresence, update: updater(cells, bodies, shield) };
}

const UP = new THREE.Vector3(0, 1, 0);
const NO_TURN = new THREE.Quaternion();

/**
 * Two things happen to the neighbours: the sister born in the first chapter moves into the empty
 * slot next door, and the alarm spreads outwards, the nearest cells switching to the guarded state
 * first. Both ride in the instance buffers, so neither costs a draw call.
 */
function updater(cells, bodies, shieldAttribute) {
  const order = [...cells].sort((a, b) => a.distance - b.distance);
  const sister = cells[0];
  const born = new THREE.Vector3(-µ(2.1), sister.home.y, 0); // the left half of the dividing cell
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  const shield = new Array(cells.length).fill(0);
  return function update(s, dt) {
    // The sister: nothing there while the cell divides, then she settles into her place as the
    // furrow closes, at the same moment the hero cell takes its working shape (cell-model.js).
    const settle = THREE.MathUtils.clamp((s.hours - 0.95) / 0.05, 0, 1);
    bodies.getMatrixAt(sister.index, matrix);
    matrix.decompose(position, quaternion, scale);
    position.lerpVectors(born, sister.home, settle * settle);
    scale.setScalar(Math.max(0.0001, sister.size * settle));
    matrix.compose(position, quaternion, scale);
    bodies.setMatrixAt(sister.index, matrix);
    bodies.instanceMatrix.needsUpdate = true;
    sister.pick.scale.setScalar(Math.max(0.0001, settle));
    sister.pick.position.copy(position);

    let changed = false;
    for (const [i, cell] of order.entries()) {
      const reach = s.shielded * order.length * 1.6;
      const target = THREE.MathUtils.clamp(reach - i, 0, 1);
      const next = shield[cell.index] + (target - shield[cell.index]) * Math.min(1, dt * 2.5);
      if (Math.abs(next - shield[cell.index]) < 1e-4) continue;
      shield[cell.index] = next;
      shieldAttribute.setX(cell.index, next);
      changed = true;
    }
    if (changed) shieldAttribute.needsUpdate = true;
  };
}

// ---------- studio ----------

/**
 * Backdrop and reflections, as on the other benches: the scene gets a soft RoomEnvironment, and the
 * returned map is a dark studio with softboxes, for the wet highlights on the membranes. There is no
 * ground plane: a visible horizon is banned, and the block floats in the gradient.
 */
export function setupEnvironment(renderer, scene) {
  scene.backgroundNode = mix(color(0x141d2c), color(0x05070b), screenUV.y.oneMinus().pow(0.7).oneMinus());
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;
  return pmrem.fromScene(softboxStudio(), 0.02).texture;
}

function softboxStudio() {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(100, 60, 100), new THREE.MeshBasicMaterial({ color: 0x07090d, side: THREE.BackSide })));
  const panel = (w, h, hex, intensity, position) => {
    const light = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(intensity), side: THREE.DoubleSide }));
    light.position.set(...position);
    light.lookAt(0, 0, 0);
    scene.add(light);
  };
  panel(30, 18, 0xfff1e0, 3.0, [0, 28, 6]); // overhead softbox
  panel(26, 4, 0xfff4e8, 3.6, [-24, 20, -36]); // strip opposite the camera
  panel(8, 40, 0xffe2c4, 4.4, [-40, 8, 18]); // warm key strip
  panel(5, 36, 0x58a6ff, 4.2, [42, 6, -14]); // blue rim strip
  panel(30, 3, 0xd2a8ff, 2.6, [0, 4, -48]); // low violet glow at the back
  panel(18, 10, 0xd8e4ff, 2.4, [20, 14, 44]); // soft fill behind the camera
  return scene;
}

/**
 * The plinths. It floats: no floor, so there is no horizon. `big` carries the block of tissue in the
 * simulations and draws in with it; `stand` is the small cut disc the one cell stands on by itself:
 * a disc of basement membrane, a puck of the tissue under it, and a turned plinth with a light strip.
 * The stand sits inside the block when the block is there, a little lower, so no faces are coplanar.
 */
export function buildStudio(m) {
  const group = new THREE.Group();
  group.name = 'studio';
  const big = new THREE.Group();
  big.name = 'big plinth';
  const depth = PLINTH.front + PLINTH.back;
  const plinth = mesh(new RoundedBoxGeometry(PLINTH.x * 2, PLINTH.height, depth, 4, µ(0.35)), m.plinth, { cast: true, receive: true });
  plinth.position.set(0, PLINTH.top - PLINTH.height / 2, (PLINTH.front - PLINTH.back) / 2);
  big.add(plinth);

  const strip = mesh(new THREE.BoxGeometry(PLINTH.x * 1.9, µ(0.1), µ(0.1)), m.strip, { cast: false, receive: false });
  strip.position.set(0, PLINTH.top - PLINTH.height * 0.55, PLINTH.front + µ(0.03));
  big.add(strip);

  const stand = new THREE.Group();
  stand.name = 'stand';
  const top = BLOCK.base - STAND.drop;
  const disc = mesh(roundedDisc(STAND.radius, BLOCK.basement, µ(0.12)), m.basement, { cast: false, receive: true });
  disc.position.y = top - BLOCK.basement / 2;
  disc.name = 'basement disc';
  const puck = mesh(roundedDisc(STAND.radius * 0.97, STAND.tissue, µ(0.2)), m.matrix, { cast: false, receive: true });
  puck.position.y = top - BLOCK.basement - STAND.tissue / 2;
  puck.name = 'tissue puck';
  const foot = mesh(roundedDisc(STAND.foot, STAND.plinth, µ(0.35)), m.plinth, { cast: true, receive: true });
  foot.position.y = top - BLOCK.basement - STAND.tissue - STAND.plinth / 2;
  foot.name = 'stand plinth';
  const ring = mesh(new THREE.TorusGeometry(STAND.foot + µ(0.02), µ(0.05), 6, 96), m.strip, { cast: false, receive: false });
  ring.rotation.x = Math.PI / 2;
  ring.position.y = foot.position.y - STAND.plinth * 0.05;
  stand.add(disc, puck, foot, ring);
  group.add(big, stand);
  return { group, big, stand };
}

/** The one cell's stand, in scene units. */
export const STAND = { radius: µ(7.4), foot: µ(8.8), drop: µ(0.08), tissue: µ(2.2), plinth: µ(1.4) };

/** A short cylinder with rounded edges, turned on a lathe: a machined disc, not a faceted can. */
function roundedDisc(radius, height, bevel) {
  const points = [new THREE.Vector2(0, -height / 2)];
  const b = Math.min(bevel, height / 2);
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    points.push(new THREE.Vector2(radius - b + Math.sin(a) * b, -height / 2 + b - Math.cos(a) * b));
  }
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    points.push(new THREE.Vector2(radius - b + Math.cos(a) * b, height / 2 - b + Math.sin(a) * b));
  }
  points.push(new THREE.Vector2(0, height / 2));
  return new THREE.LatheGeometry(points, 96);
}

export function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0x2a3d5c, 0x07090d, 0.5));

  const key = new THREE.SpotLight(0xffd6a5, 62, µ(140), 0.5, 0.8, 2);
  key.position.set(µ(-20), µ(38), µ(28));
  key.target.position.set(0, 0, -µ(6));
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.02;
  key.shadow.camera.near = µ(10);
  key.shadow.camera.far = µ(120);
  scene.add(key, key.target);

  const rim = new THREE.SpotLight(0xd6e4ff, 30, µ(140), 0.55, 0.7, 2);
  rim.position.set(µ(26), µ(28), µ(-36));
  rim.target.position.set(0, 0, -µ(6));
  scene.add(rim, rim.target);

  const fill = new THREE.SpotLight(0xbcd4ff, 14, µ(140), 0.6, 1, 2);
  fill.position.set(µ(24), µ(14), µ(44));
  fill.target.position.set(0, 0, -µ(4));
  scene.add(fill, fill.target);
  return { key, rim, fill };
}
