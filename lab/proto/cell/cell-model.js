// The hero cell: one human airway club cell, with the parts a cell biologist expects to find.
// Frame and surface shape come from shape.js; the first and the last chapter from division.js.
// Units: scene units, 1 µm = UNIT (anatomy.js).
import * as THREE from 'three/webgpu';
import { color, uniform, mix } from 'three/tsl';
import { sceneSize, LAYERS } from './anatomy.js';
import {
  mesh, pickVolume, lathe, cylinderX, seeded, alarmMaterial, beltGeometry, PALETTE,
} from './materials.js';
import { TAU, µ, CELL, surfacePoint, surfaceNormal, randomDirection, cutPlanes, cellUniforms, shell } from './shape.js';
import { buildMitosis, buildBodies } from './division.js';

// ---------- the surface ----------

/**
 * The sheet of fat that holds the cell together, with the things that sit in it and on it: the
 * microvilli of the apex, the sugar coat, the display holders and the mesh of actin under it.
 */
function buildSurface(m, u) {
  const group = new THREE.Group();
  group.name = 'surface';
  const thickness = sceneSize('membrane'); // 5 nm, shown 35× thicker so the cut can be seen
  const outer = shell(m.membrane, u, 0);
  const inner = shell(m.membraneInner, u, thickness, { segments: 72, rings: 54, cast: false });
  group.add(outer, inner);

  const rand = seeded(4211);
  // Microvilli: short fingers on the apex, at true scale (0.1 × 1 µm).
  const villusHeight = µ(1.5);
  const villus = new THREE.CapsuleGeometry(µ(0.055), villusHeight, 4, 8);
  villus.translate(0, villusHeight / 2, 0);
  const microvilli = new THREE.InstancedMesh(villus, m.membrane.clone(), 150);
  microvilli.name = 'microvilli';
  microvilli.castShadow = false;
  microvilli.material.transmission = 0.3;
  placeOnSurface(microvilli, 150, rand, (n) => n.y > 0.45);

  // The sugar coat: a fuzz of short branched chains over the whole surface.
  const sugar = new THREE.ConeGeometry(µ(0.03), µ(0.16), 5);
  sugar.translate(0, µ(0.08), 0);
  const glycocalyx = new THREE.InstancedMesh(sugar, m.virusSpike.clone(), 420);
  glycocalyx.name = 'sugar coat';
  glycocalyx.castShadow = false;
  glycocalyx.material.color = new THREE.Color(0x9ad0ff);
  placeOnSurface(glycocalyx, 420, seeded(99), () => true);

  // Class I display holders: a stalk with a flat head that holds one piece of protein.
  const pin = new THREE.Group();
  const stalkHeight = sceneSize('mhc');
  const stalk = mesh(new THREE.CylinderGeometry(µ(0.012), µ(0.012), stalkHeight, 6), m.mhc, { cast: false });
  stalk.position.y = stalkHeight / 2;
  const head = mesh(new THREE.SphereGeometry(µ(0.05), 10, 8), m.mhc, { cast: false });
  head.scale.set(1, 0.55, 1);
  head.position.y = stalkHeight;
  pin.add(stalk, head);
  const display = new THREE.Group();
  display.name = 'class I display';
  const pins = [];
  for (let i = 0; i < 60; i++) {
    const clone = pin.clone();
    clone.scale.setScalar(0.001);
    display.add(clone);
    pins.push(clone);
  }
  layOnSurface(pins, seeded(777), (n) => n.y > 0.1);

  // The virus proteins that reach the surface before a new particle buds from it.
  const viralSpike = new THREE.ConeGeometry(µ(0.05), µ(0.3), 6);
  viralSpike.translate(0, µ(0.15), 0);
  const viralPatch = new THREE.InstancedMesh(viralSpike, m.virusSpike, 260);
  viralPatch.name = 'viral spikes';
  viralPatch.castShadow = false;
  viralPatch.count = 0;
  placeOnSurface(viralPatch, 260, seeded(1313), (n) => n.y > 0.2);

  // The actin mesh: short filaments lying flat just under the surface. It sets the shape, closes
  // the cleavage furrow, and lets go when the cell dies.
  const filament = new THREE.CapsuleGeometry(sceneSize('actin') / 2, µ(0.9), 3, 6);
  filament.rotateZ(Math.PI / 2);
  const cortex = new THREE.InstancedMesh(filament, m.actin, 260);
  cortex.name = 'actin cortex';
  cortex.castShadow = false;
  placeUnderSurface(cortex, 260, seeded(5150), 0.94);

  // The seal to the neighbours: a belt of protein round the top of the cell, flush on the outline.
  const belt = mesh(beltGeometry(CELL.rx, CELL.rz, CELL.hy, 0.7, CELL.e, µ(0.09)), m.junction, { cast: false, receive: false });
  belt.name = 'tight junction';
  // The cortex is made here, where its shape comes from, but it belongs to the skeleton: the
  // exploded view lifts it with the rails and the ropes (see buildCell).
  group.add(microvilli, glycocalyx, display, viralPatch, belt);

  // Four hotspots on the surface rather than four shells around it: nested shells would all lie
  // under the pointer at once and the nearest one would always win.
  const hotspot = () => new THREE.SphereGeometry(µ(1.4), 12, 10);
  const at = (volume, direction, inset = 1) => {
    volume.position.copy(surfacePoint(new THREE.Vector3(...direction))).multiplyScalar(inset);
    group.add(volume);
    return volume;
  };
  const picks = [
    at(pickVolume(hotspot(), 'membrane'), [-0.95, 0.25, 0.2]),
    at(pickVolume(hotspot(), 'sialic'), [0.15, 1, 0.25]),
    at(pickVolume(hotspot(), 'mhc'), [0.6, 0.62, -0.5]),
  ];
  const cortexPick = pickVolume(hotspot(), 'actin');
  cortexPick.position.copy(surfacePoint(new THREE.Vector3(-0.45, -0.25, 0.85))).multiplyScalar(0.9);
  return { group, outer, inner, microvilli, glycocalyx, display: pins, viralPatch, cortex, cortexPick, picks };
}

/** Scatters instances over the working surface, standing along the outward normal. */
function placeOnSurface(instanced, count, rand, accept) {
  const matrix = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  const quaternion = new THREE.Quaternion();
  let placed = 0;
  let guard = 0;
  while (placed < count && guard++ < count * 40) {
    const n = randomDirection(rand);
    if (!accept(n)) continue;
    const p = surfacePoint(n);
    const normal = surfaceNormal(n);
    quaternion.setFromUnitVectors(up, normal);
    matrix.compose(p, quaternion, new THREE.Vector3(1, 1, 1));
    instanced.setMatrixAt(placed++, matrix);
  }
  instanced.count = placed;
  instanced.userData.placed = placed; // the page may show fewer, never more than this
  instanced.instanceMatrix.needsUpdate = true;
}

/** The same, for real objects (so each one can be scaled on its own). */
function layOnSurface(objects, rand, accept) {
  const up = new THREE.Vector3(0, 1, 0);
  for (const object of objects) {
    let n = randomDirection(rand);
    let guard = 0;
    while (!accept(n) && guard++ < 200) n = randomDirection(rand);
    object.position.copy(surfacePoint(n));
    object.quaternion.setFromUnitVectors(up, surfaceNormal(n));
  }
}

/** Filaments lying flat just inside the surface. */
function placeUnderSurface(instanced, count, rand, inset) {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  const x = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < count; i++) {
    const n = randomDirection(rand);
    const normal = surfaceNormal(n);
    // A direction along the surface, turned by a random angle around the normal.
    const tangent = new THREE.Vector3().crossVectors(normal, new THREE.Vector3(0, 1, 0.001)).normalize();
    tangent.applyAxisAngle(normal, rand() * TAU);
    quaternion.setFromUnitVectors(x, tangent);
    matrix.compose(surfacePoint(n).multiplyScalar(inset), quaternion, scale);
    instanced.setMatrixAt(i, matrix);
  }
  instanced.instanceMatrix.needsUpdate = true;
}

// ---------- the nucleus ----------

function buildNucleus(m) {
  const group = new THREE.Group();
  group.name = 'nucleus';
  group.position.copy(CELL.nucleus.centre);
  const r = CELL.nucleus.radius;
  const gap = µ(0.045); // the space between the two sheets of the envelope, shown about 1.5× wide

  // The envelope is two sheets, one inside the other, slightly squashed like a real nucleus.
  const shape = (radius) => {
    const geometry = new THREE.SphereGeometry(radius, 72, 54);
    geometry.scale(1, 0.88, 0.96);
    return geometry;
  };
  const outer = mesh(shape(r), m.envelope, { cast: false, receive: false });
  const inner = mesh(shape(r - gap), m.envelope.clone(), { cast: false, receive: false });
  inner.material.transmission = 0.35;
  const plasm = mesh(shape(r - gap * 1.6), m.cut.nucleoplasm, { cast: false, receive: false });
  plasm.name = 'nucleoplasm';
  // The nucleus takes a purple cast once the virus is copying itself inside it.
  const viral = uniform(0);
  plasm.material.colorNode = mix(plasm.material.colorNode, color(PALETTE.purple).mul(0.65), viral.mul(0.8));
  group.add(outer, inner, plasm);

  // The doors: rings set into the envelope. The scene shows 54 of about 2000.
  const ring = new THREE.TorusGeometry(sceneSize('pore') / 2, sceneSize('pore') / 6, 8, 18);
  ring.rotateX(Math.PI / 2);
  const pores = new THREE.InstancedMesh(ring, m.envelope.clone(), 54);
  pores.name = 'nuclear pores';
  pores.castShadow = false;
  pores.material.transmission = 0;
  pores.material.color = new THREE.Color(0x9cc6f5);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const rand = seeded(6021);
  for (let i = 0; i < 54; i++) {
    const n = randomDirection(rand);
    const p = new THREE.Vector3(n.x * r, n.y * r * 0.88, n.z * r * 0.96);
    quaternion.setFromUnitVectors(up, p.clone().normalize());
    matrix.compose(p, quaternion, new THREE.Vector3(1, 1, 1));
    pores.setMatrixAt(i, matrix);
  }
  group.add(pores);

  // The nucleolus: the dense spot where ribosomes are built.
  const nucleolus = mesh(new THREE.IcosahedronGeometry(sceneSize('nucleolus') / 2, 3), m.cut.nucleolus, { cast: false, receive: false });
  nucleolus.name = 'nucleolus';
  nucleolus.position.set(r * 0.3, -r * 0.2, r * 0.1);
  const nucleolus2 = nucleolus.clone();
  nucleolus2.position.set(-r * 0.35, r * 0.25, -r * 0.2);
  nucleolus2.scale.setScalar(0.62);
  group.add(nucleolus, nucleolus2);

  // Chromatin: loose strands of DNA on their spools, filling the nucleus.
  const chromatin = new THREE.Group();
  chromatin.name = 'chromatin';
  const crand = seeded(313);
  for (let i = 0; i < 14; i++) {
    const points = [];
    const start = randomDirection(crand).multiplyScalar(r * 0.75);
    for (let k = 0; k < 5; k++) {
      points.push(start.clone().add(randomDirection(crand).multiplyScalar(r * 0.42)).multiplyScalar(0.9));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const strand = mesh(new THREE.TubeGeometry(curve, 28, µ(0.12) * (0.7 + crand() * 0.7), 6, false), m.chromatin, { cast: false, receive: false });
    // A dying nucleus pulls its chromatin into dense lumps against the envelope: this is the way out.
    strand.userData.pull = randomDirection(crand).multiplyScalar(r * 0.45);
    chromatin.add(strand);
  }
  group.add(chromatin);
  group.add(pickVolume(new THREE.SphereGeometry(r * 1.02, 20, 16), 'nucleus'));
  const nucleolusPick = pickVolume(new THREE.SphereGeometry(sceneSize('nucleolus') / 2, 14, 12), 'nucleolus');
  nucleolusPick.position.copy(nucleolus.position);
  const chromatinPick = pickVolume(new THREE.SphereGeometry(r * 0.8, 16, 12), 'chromatin');
  const porePick = pickVolume(new THREE.SphereGeometry(r * 1.06, 20, 16), 'pore');
  group.add(nucleolusPick, chromatinPick, porePick);

  return { group, plasm, pores, chromatin, nucleoli: [nucleolus, nucleolus2], viral };
}

// ---------- the factory: rough and smooth ER, ribosomes, the Golgi ----------

function buildFactory(m) {
  const group = new THREE.Group();
  group.name = 'factory';

  // Rough ER: flattened sheets wrapped round the nucleus, studded with ribosomes.
  const er = new THREE.Group();
  er.name = 'rough ER';
  const ribosomePoints = [];
  const cisternae = [
    { radius: µ(3.5), y: µ(-2.4), arc: 4.2, start: 0.5, tilt: 0.06 },
    { radius: µ(4.0), y: µ(-1.0), arc: 3.4, start: 2.4, tilt: -0.05 },
    { radius: µ(3.7), y: µ(0.4), arc: 3.8, start: 4.1, tilt: 0.08 },
    { radius: µ(3.1), y: µ(1.9), arc: 3.0, start: 0.9, tilt: -0.07 },
  ];
  for (const c of cisternae) {
    const geometry = new THREE.TorusGeometry(c.radius, µ(0.45), 10, 60, c.arc);
    geometry.rotateX(Math.PI / 2);
    const sheet = mesh(geometry, m.cut.erSheet, { cast: false, receive: false });
    sheet.scale.y = 0.22;
    sheet.position.y = c.y;
    sheet.rotation.y = c.start;
    sheet.rotation.x = c.tilt;
    er.add(sheet);
    const pick = pickVolume(geometry.clone(), 'er');
    pick.scale.copy(sheet.scale);
    pick.position.copy(sheet.position);
    pick.rotation.copy(sheet.rotation);
    er.add(pick);
    // Ribosomes sit on the outer face of the sheet, facing the cytoplasm.
    for (let i = 0; i < 90; i++) {
      const a = c.start + (i / 90) * c.arc;
      const side = i % 2 ? 1 : -1;
      const wobble = (i % 7) / 7 - 0.5;
      ribosomePoints.push(new THREE.Vector3(
        Math.cos(a) * (c.radius + µ(0.42) * side * 0.7),
        c.y + wobble * µ(0.16) + µ(0.1) * side,
        Math.sin(a) * (c.radius + µ(0.42) * side * 0.7),
      ));
    }
  }
  const ribosomes = new THREE.InstancedMesh(new THREE.SphereGeometry(sceneSize('ribosome') / 2, 8, 6), m.ribosome, ribosomePoints.length);
  ribosomes.name = 'ribosomes';
  ribosomes.castShadow = false;
  const matrix = new THREE.Matrix4();
  const rand = seeded(8080);
  ribosomePoints.forEach((p, i) => {
    matrix.makeRotationY(rand() * TAU);
    matrix.setPosition(p);
    ribosomes.setMatrixAt(i, matrix);
  });
  er.add(ribosomes);
  const ribosomePick = pickVolume(new THREE.TorusGeometry(µ(3.7), µ(0.7), 6, 24), 'ribosome');
  ribosomePick.rotateX(Math.PI / 2);
  ribosomePick.scale.y = 0.5;
  ribosomePick.position.y = µ(-1.0);
  er.add(ribosomePick);
  group.add(er);

  // Smooth ER: tubes with no ribosomes on them.
  const smooth = new THREE.Group();
  smooth.name = 'smooth ER';
  const srand = seeded(2468);
  for (let i = 0; i < 5; i++) {
    const a = 1.8 + i * 0.5;
    const points = [];
    for (let k = 0; k < 5; k++) {
      points.push(new THREE.Vector3(
        Math.cos(a + k * 0.5) * µ(2.4 + srand() * 1.4),
        µ(1.2 + k * 0.5 + srand() * 0.6),
        Math.sin(a + k * 0.5) * µ(2.4 + srand() * 1.4),
      ));
    }
    const tube = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 30, µ(0.13), 8, false), m.erTube, { cast: false, receive: false });
    smooth.add(tube);
  }
  smooth.add(pickVolume(new THREE.SphereGeometry(µ(1.6), 14, 12), 'smoothEr'));
  smooth.children[smooth.children.length - 1].position.set(µ(-1.6), µ(2.4), µ(1.8));
  group.add(smooth);

  // The Golgi: a stack of flat sacs, biggest on the side that faces the ER.
  const golgi = new THREE.Group();
  golgi.name = 'golgi';
  golgi.position.copy(CELL.golgi);
  golgi.rotation.set(0.22, -0.5, 0.16);
  const cisternaCount = 6;
  for (let i = 0; i < cisternaCount; i++) {
    const r = µ(1.05) * (1 - i * 0.09);
    const h = µ(0.1);
    const profile = [
      [0, h / 2], [r * 0.7, h / 2], [r - h * 0.4, h / 2], [r, h * 0.16],
      [r, -h * 0.16], [r - h * 0.4, -h / 2], [r * 0.7, -h / 2], [0, -h / 2],
    ];
    const sac = mesh(lathe(profile, 44), m.cut.golgi, { cast: false, receive: false });
    sac.position.y = (i - (cisternaCount - 1) / 2) * µ(0.26);
    sac.rotation.z = (i - 2.5) * 0.02;
    golgi.add(sac);
  }
  // Vesicles budding off the edges of the stack.
  const budRand = seeded(4242);
  for (let i = 0; i < 9; i++) {
    const bud = mesh(new THREE.IcosahedronGeometry(µ(0.1) * (0.7 + budRand() * 0.8), 2), m.vesicle, { cast: false, receive: false });
    const a = budRand() * TAU;
    bud.position.set(Math.cos(a) * µ(1.15), (budRand() - 0.5) * µ(1.4), Math.sin(a) * µ(1.15));
    golgi.add(bud);
  }
  golgi.add(pickVolume(new THREE.CylinderGeometry(µ(1.15), µ(1.15), µ(1.7), 16), 'golgi'));
  group.add(golgi);

  return { group, er, smooth, golgi, ribosomes };
}

// ---------- power: mitochondria with their folded inner membrane ----------

function buildPower(m) {
  const group = new THREE.Group();
  group.name = 'power';
  const length = sceneSize('mitochondrion');
  const radius = µ(0.28);
  const rand = seeded(1717);
  const bodies = [];
  for (let i = 0; i < 9; i++) {
    const mito = new THREE.Group();
    mito.name = `mitochondrion-${i}`;
    const scale = 0.7 + rand() * 0.6;
    // The noise that makes it a bag and not a pill is in the shared material, offset by where the
    // body stands (see `organic`), so nine mitochondria are nine shapes out of one shader.
    const body = mesh(new THREE.CapsuleGeometry(radius, length * scale - radius * 2, 6, 20), m.cut.mitoOuter, { cast: false, receive: false });
    body.rotation.z = Math.PI / 2;
    mito.add(body);
    // Cristae: the inner membrane folded into plates across the body. Visible in the cut.
    const plates = Math.round(6 * scale);
    for (let k = 0; k < plates; k++) {
      const plate = mesh(new THREE.CylinderGeometry(radius * 0.78, radius * 0.78, µ(0.035), 18), m.cristae, { cast: false, receive: false });
      plate.rotation.z = Math.PI / 2 + (rand() - 0.5) * 0.5;
      plate.position.x = (k / (plates - 1) - 0.5) * (length * scale - radius * 2.4);
      plate.scale.set(1, 1, 0.82);
      mito.add(plate);
    }
    const a = (i / 9) * TAU + 0.3;
    const ring = µ(3.1 + rand() * 0.5);
    mito.position.set(Math.cos(a) * ring, µ(-3 + (i % 4) * 1.9) + (rand() - 0.5) * µ(0.6), Math.sin(a) * ring);
    mito.rotation.y = a + Math.PI / 2 + (rand() - 0.5) * 0.8;
    mito.rotation.x = (rand() - 0.5) * 0.5;
    const pick = pickVolume(new THREE.CapsuleGeometry(radius * 1.3, length * scale, 4, 10), 'mitochondrion');
    pick.rotation.z = Math.PI / 2;
    mito.add(pick);
    group.add(mito);
    bodies.push(mito);
  }
  return { group, bodies };
}

// ---------- waste and sorting: lysosomes, peroxisomes, endosomes, proteasomes ----------

// Where the sorting bubble sits, and where it takes the virus: down to the door of the nucleus.
const ENDOSOME_HOME = new THREE.Vector3(µ(1.4), µ(3.4), µ(1.6));
const ENDOSOME_DELIVERY = CELL.nucleus.centre.clone().add(new THREE.Vector3(µ(1.2), µ(1.6), µ(1.2)));

function buildWaste(m) {
  const group = new THREE.Group();
  group.name = 'waste';
  const rand = seeded(909);
  const blob = (radius, material, name) => {
    const body = mesh(new THREE.IcosahedronGeometry(radius, 3), material, { cast: false, receive: false });
    body.name = name;
    return body;
  };
  const scatter = (object, ring, y) => {
    const a = rand() * TAU;
    object.position.set(Math.cos(a) * ring, y, Math.sin(a) * ring);
    object.rotation.set(rand() * TAU, rand() * TAU, rand() * TAU);
  };

  for (let i = 0; i < 5; i++) {
    const body = blob(sceneSize('lysosome') / 2 * (0.7 + rand() * 0.6), m.cut.lysosome, 'lysosome');
    scatter(body, µ(2.2 + rand() * 1.4), µ(-1 + rand() * 4));
    body.add(pickVolume(new THREE.SphereGeometry(sceneSize('lysosome') * 0.7, 12, 10), 'lysosome'));
    group.add(body);
  }
  for (let i = 0; i < 6; i++) {
    const body = blob(sceneSize('peroxisome') / 2 * (0.6 + rand() * 0.5), m.cut.peroxisome, 'peroxisome');
    scatter(body, µ(2.4 + rand() * 1.2), µ(-3 + rand() * 5));
    body.add(pickVolume(new THREE.SphereGeometry(sceneSize('peroxisome') * 0.7, 12, 10), 'peroxisome'));
    group.add(body);
  }

  // The sorting bubble. It is the one that carries the virus in, so it keeps its own handle.
  const endosome = blob(sceneSize('endosome') / 2, m.cut.endosome, 'endosome');
  endosome.position.copy(ENDOSOME_HOME);
  endosome.add(pickVolume(new THREE.SphereGeometry(sceneSize('endosome') * 0.8, 12, 10), 'endosome'));
  group.add(endosome);

  // Proteasomes: barrels with four stacked rings, scattered through the cytoplasm.
  const barrel = new THREE.Group();
  const bodyRadius = sceneSize('proteasome') / 3;
  for (let k = 0; k < 4; k++) {
    const disc = mesh(new THREE.CylinderGeometry(bodyRadius, bodyRadius, sceneSize('proteasome') / 4.6, 12), m.proteasome, { cast: false, receive: false });
    disc.position.y = (k - 1.5) * sceneSize('proteasome') / 4.2;
    disc.scale.setScalar(k === 0 || k === 3 ? 0.88 : 1);
    barrel.add(disc);
  }
  const proteasomes = new THREE.Group();
  proteasomes.name = 'proteasomes';
  for (let i = 0; i < 22; i++) {
    const clone = barrel.clone();
    scatter(clone, µ(1.4 + rand() * 2.6), µ(-3.5 + rand() * 7));
    proteasomes.add(clone);
  }
  const proteasomePick = pickVolume(new THREE.SphereGeometry(µ(0.4), 10, 8), 'proteasome');
  proteasomePick.position.copy(proteasomes.children[0].position);
  proteasomes.add(proteasomePick);
  group.add(proteasomes);

  return { group, endosome, acid: m.endosomeAcid, proteasomes };
}

// ---------- the skeleton, and the motor that walks on it ----------

function buildSkeleton(m) {
  const group = new THREE.Group();
  group.name = 'skeleton';

  // The centrosome: two barrels of nine triplets, set at right angles. The rails grow from here.
  const centrosome = new THREE.Group();
  centrosome.name = 'centrosome';
  centrosome.position.copy(CELL.centrosome);
  const centriole = (axis) => {
    const barrel = new THREE.Group();
    const tubeLength = sceneSize('centrosome') * 0.8;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      for (let t = 0; t < 3; t++) {
        const rod = mesh(cylinderX(µ(0.018), tubeLength, 8), m.centriole, { cast: false, receive: false });
        const r = µ(0.09) + t * µ(0.016);
        rod.position.set(0, Math.cos(a) * r, Math.sin(a) * r);
        rod.rotation.x = a;
        barrel.add(rod);
      }
    }
    if (axis === 'y') barrel.rotation.z = Math.PI / 2;
    return barrel;
  };
  centrosome.add(centriole('x'), centriole('y'));
  centrosome.children[1].position.set(µ(0.2), µ(0.25), 0);
  centrosome.add(pickVolume(new THREE.SphereGeometry(µ(0.42), 12, 10), 'centrosome'));
  group.add(centrosome);

  // Microtubules: stiff rails from the centrosome out to the surface.
  const rails = new THREE.Group();
  rails.name = 'microtubules';
  const radius = sceneSize('microtubule') / 2;
  const rand = seeded(3612);
  for (let i = 0; i < 14; i++) {
    const n = randomDirection(rand);
    const end = surfacePoint(n).multiplyScalar(0.93);
    const mid = CELL.centrosome.clone().lerp(end, 0.55).addScaledVector(randomDirection(rand), µ(0.7));
    const curve = new THREE.CatmullRomCurve3([CELL.centrosome.clone(), mid, end]);
    rails.add(mesh(new THREE.TubeGeometry(curve, 26, radius, 7, false), m.microtubule, { cast: false, receive: false }));
  }
  const railPick = pickVolume(new THREE.SphereGeometry(µ(0.5), 10, 8), 'microtubule');
  railPick.position.copy(CELL.centrosome.clone().lerp(surfacePoint(new THREE.Vector3(-0.4, 0.5, 0.7)), 0.5));
  rails.add(railPick);
  group.add(rails);

  // Intermediate filaments: the ropes that take the pull when the cell is stretched.
  const ropes = new THREE.Group();
  ropes.name = 'intermediate filaments';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const points = [
      surfacePoint(new THREE.Vector3(Math.cos(a), -0.8, Math.sin(a))).multiplyScalar(0.9),
      new THREE.Vector3(Math.cos(a + 0.4) * µ(2.6), µ(-0.5), Math.sin(a + 0.4) * µ(2.6)),
      surfacePoint(new THREE.Vector3(Math.cos(a + 0.9), 0.9, Math.sin(a + 0.9))).multiplyScalar(0.9),
    ];
    ropes.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, µ(0.05), 6, false), m.actin, { cast: false, receive: false }));
  }
  group.add(ropes);

  // The close-up: one rail across the front of the cell with a motor walking a cargo along it.
  const rail = new THREE.Group();
  rail.name = 'transport rail';
  const from = new THREE.Vector3(µ(-2.6), µ(-1.4), µ(2.4));
  const to = new THREE.Vector3(µ(2.4), µ(3.6), µ(2.2));
  const axis = to.clone().sub(from);
  const railLength = axis.length();
  const track = mesh(cylinderX(radius * 1.15, railLength, 14), m.microtubule, { cast: false, receive: false });
  track.position.copy(from.clone().lerp(to, 0.5));
  track.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), axis.clone().normalize());
  rail.add(track);

  // The motor: two feet, a coiled stalk and the cargo it pulls.
  const motor = new THREE.Group();
  motor.name = 'kinesin';
  const footSize = sceneSize('kinesin') / 8;
  const foot = (name) => {
    const f = new THREE.Group();
    const head = mesh(new THREE.IcosahedronGeometry(footSize, 2), m.motor, { cast: false, receive: false });
    head.scale.set(1.3, 0.8, 1);
    const neck = mesh(cylinderX(footSize * 0.28, sceneSize('kinesin') * 0.36, 8), m.motor, { cast: false, receive: false });
    neck.position.x = sceneSize('kinesin') * 0.18;
    f.add(head, neck);
    f.name = name;
    return f;
  };
  const footA = foot('foot A');
  const footB = foot('foot B');
  const stalk = mesh(cylinderX(footSize * 0.22, sceneSize('kinesin') * 0.5, 8), m.motor, { cast: false, receive: false });
  const cargo = mesh(new THREE.IcosahedronGeometry(sceneSize('vesicle') / 2, 3), m.vesicle, { cast: false, receive: false });
  motor.add(footA, footB, stalk, cargo);
  motor.add(pickVolume(new THREE.SphereGeometry(sceneSize('kinesin') * 0.8, 12, 10), 'kinesin'));
  rail.add(motor);

  return {
    group, rail, centrosome, rails, motor, footA, footB, stalk, cargo,
    track: { from, to, length: railLength, direction: axis.clone().normalize() },
  };
}

// ---------- the whole cell ----------

export function buildCell(m, planes = cutPlanes()) {
  const clip = new THREE.ClippingGroup();
  clip.clippingPlanes = planes;
  clip.clipIntersection = true; // the wedge where both planes are behind is removed
  clip.clipShadows = false;
  clip.name = 'hero cell';

  const u = cellUniforms();
  const surface = buildSurface(m, u);
  const nucleus = buildNucleus(m);
  const factory = buildFactory(m);
  const power = buildPower(m);
  const waste = buildWaste(m);
  const skeleton = buildSkeleton(m);
  const division = buildMitosis(m);
  const parcels = buildBodies(m);

  // The alarm: a shell of light that leaves the cell and washes over the neighbours.
  const alarm = alarmMaterial();
  const wave = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), alarm.material);
  wave.name = 'alarm';
  wave.scale.setScalar(0.001);
  wave.renderOrder = 4;

  // Everything inside the cell is cut by the same wedge, like a section through real tissue.
  const inside = new THREE.Group();
  inside.name = 'inside';
  skeleton.group.add(surface.cortex, surface.cortexPick);
  inside.add(nucleus.group, factory.group, power.group, waste.group, skeleton.group);
  clip.add(surface.group, inside, division.group);

  const root = new THREE.Group();
  root.name = 'cell';
  // The walking motor stays out of the clipping group: a rail sliced in half by the wedge reads as
  // a broken part, and this close-up is one of the things the bench exists to show.
  // The parcels and the walking motor stay out of the clipping group: a parcel with a quarter
  // missing is not a parcel, and a rail sliced in half reads as a broken part.
  root.add(clip, parcels.group, skeleton.rail, wave);

  const pickables = [];
  clip.traverse((o) => {
    if (!o.userData.part) return;
    // The raycaster must ignore whatever the wedge has removed (see inCutAway in interact.js).
    o.userData.clip = planes;
    o.userData.clipIntersection = true;
    pickables.push(o);
  });

  // What the exploded view takes apart: five layers on one vertical axis, top to bottom (the order
  // and the words are in anatomy.js LAYERS). Each layer is a few groups that lift together, and its
  // span is the height it fills in the closed cell (see stack.js).
  const OBJECTS = {
    membrane: [surface.group],
    // The rail travels with the skeleton it belongs to, even though it lives outside the wedge.
    skeleton: [skeleton.group, skeleton.rail],
    factory: [factory.group],
    power: [power.group, waste.group],
    nucleus: [nucleus.group],
  };
  root.updateMatrixWorld(true);
  const layers = LAYERS.map((layer) => {
    const objects = OBJECTS[layer.id].map((object) => ({ object, home: object.position.clone() }));
    const box = measure(objects.map((o) => o.object));
    // The two shells of the membrane are displaced on the GPU from a unit sphere, so their real
    // height comes from the shape itself: base to apex, plus what stands on the apex.
    if (layer.id === 'membrane') box.min.y = Math.min(box.min.y, -CELL.hy);
    return { ...layer, objects, span: { bottom: box.min.y, top: box.max.y } };
  });

  // ---- the state the page drives ----
  const live = {
    walk: 0, // how many 8 nm steps the motor has taken
    vesicles: [],
    mrna: [],
    vrnp: [],
  };
  // Cargo in flight: bubbles from the Golgi to the surface, and messages from the nucleus to the ER.
  const cargoRand = seeded(6464);
  for (let i = 0; i < 5; i++) {
    const bubble = mesh(new THREE.IcosahedronGeometry(sceneSize('vesicle') / 2 * (0.6 + cargoRand() * 0.6), 2), m.vesicle, { cast: false, receive: false });
    bubble.userData.phase = i / 5;
    bubble.userData.target = surfacePoint(new THREE.Vector3(cargoRand() - 0.5, 1.6, cargoRand() - 0.5).normalize());
    live.vesicles.push(bubble);
    factory.group.add(bubble);
  }
  factory.group.add(pickVolume(new THREE.SphereGeometry(sceneSize('vesicle'), 10, 8), 'vesicle'));
  factory.group.children[factory.group.children.length - 1].position.copy(live.vesicles[0].userData.target);

  for (let i = 0; i < 3; i++) {
    const message = mesh(new THREE.CapsuleGeometry(µ(0.05), µ(0.4), 3, 6), m.ribosome, { cast: false, receive: false });
    message.userData.phase = i / 3;
    live.mrna.push(message);
    nucleus.group.add(message);
  }
  // The eight pieces of the virus genome, on their way to the nucleus.
  for (let i = 0; i < 8; i++) {
    const piece = mesh(new THREE.CapsuleGeometry(µ(0.06), µ(0.34), 3, 6), m.virusRna, { cast: false, receive: false });
    piece.scale.setScalar(0.001);
    live.vrnp.push(piece);
    inside.add(piece);
  }

  const tmp = new THREE.Vector3();
  const axisX = new THREE.Vector3(1, 0, 0);

  /** `apart` is how far the exploded view is open: the cargo in flight between layers hides. */
  function update(s, dt, apart = 0) {
    const inFlight = Math.max(0.001, 1 - apart * 2.5);
    const m0 = s.mitosis;
    const dividing = s.chapter === 'birth' && !m0.split;
    // ---- which body is on screen ----
    division.group.visible = s.chapter === 'birth';
    division.u.furrow.value = m0.furrow;
    division.u.gap.value = µ(1.9) * m0.furrow;
    // The daughters are born: the mother fades as the working cell takes over.
    const born = dividing ? 0 : Math.min(1, (s.hours - 0.95) / 0.05);
    division.skin.material.opacity = Math.max(0, 1 - born);
    division.skin.material.transparent = true;
    surface.outer.material.opacity = s.chapter === 'birth' ? born : 1;
    surface.inner.material.opacity = (s.chapter === 'birth' ? born : 1) * 0.85;
    surface.group.visible = born > 0.01;
    inside.visible = born > 0.01;

    // ---- the chromosomes on the spindle ----
    for (const pair of division.chromosomes) {
      const i = pair.userData.index;
      const a = (i / 12) * TAU;
      const ring = µ(1.5) * (0.5 + ((i * 7) % 5) / 5);
      const side = i % 2 ? 1 : -1;
      const scattered = new THREE.Vector3(side * µ(2.4), Math.cos(a) * ring, Math.sin(a) * ring);
      const lined = new THREE.Vector3(0, Math.cos(a) * ring, Math.sin(a) * ring);
      const pulled = new THREE.Vector3(side * µ(4.2), Math.cos(a) * ring * 0.7, Math.sin(a) * ring * 0.7);
      pair.position.copy(scattered).lerp(lined, m0.aligned).lerp(pulled, m0.separation);
      pair.scale.setScalar(Math.max(0.001, m0.condensed) * (1 - m0.furrow * 0.25));
      pair.rotation.z = a * 0.4 + m0.separation * 0.6 * side;
      // The two copies come apart as they are pulled to the poles.
      pair.children[0].position.x = -m0.separation * µ(0.5);
      pair.children[1].position.x = m0.separation * µ(0.5);
    }
    // Spindle fibres run from each pole to the chromosome it pulls.
    division.fibres.forEach((fibre, i) => {
      const pole = fibre.userData.pole;
      const pair = division.chromosomes[i % 12];
      tmp.copy(pair.position).sub(pole);
      const length = tmp.length();
      fibre.position.copy(pole).addScaledVector(tmp, 0.5);
      fibre.quaternion.setFromUnitVectors(axisX, tmp.clone().normalize());
      fibre.scale.x = length;
      fibre.material.opacity = 0.55 * Math.min(1, m0.condensed * 2) * (1 - m0.furrow);
    });

    // ---- the surface of the working cell ----
    u.bleb.value = s.blebbing * (s.necrosis ? 0.3 : 1);
    u.swell.value = s.necrosis ? Math.max(0, 1 - s.integrity) : 0;
    u.shrink.value = s.necrosis ? 0 : s.fragmented * 0.9;
    const alive = 1 - s.fragmented;
    surface.microvilli.scale.setScalar(Math.max(0.001, alive * (1 - s.blebbing)));
    surface.cortex.scale.setScalar(Math.max(0.001, 1 - s.blebbing * 0.9));
    surface.viralPatch.count = Math.round(surface.viralPatch.userData.placed * Math.min(1, s.virionsAssembled / 900));

    // Display holders: the scene shows up to 60 of the 600 that carry virus pieces.
    const shownPins = Math.round((s.mhcViral / 600) * 60);
    surface.display.forEach((p, i) => {
      const on = i < shownPins ? 1 : 0.001;
      p.scale.setScalar(THREE.MathUtils.lerp(p.scale.x, on, Math.min(1, dt * 4)));
    });

    // ---- the nucleus ----
    nucleus.viral.value = Math.min(1, s.infectionAge / 4) * (s.infected ? 1 : 0);
    const condense = s.caspase;
    nucleus.group.scale.setScalar(1 - condense * 0.45);
    for (const strand of nucleus.chromatin.children) {
      strand.scale.setScalar(1 + condense * 0.6);
      strand.position.copy(strand.userData.pull).multiplyScalar(condense);
    }

    // ---- the factory keeps working while the cell is alive ----
    const pace = Math.max(0, 1 - s.caspase) * (s.chapter === 'birth' ? 0.2 : 1);
    live.walk += dt * pace * 5.5; // about 5 steps a second on screen
    const step = sceneSize('kinesin') / 10; // 8 nm, at the same enlargement as the motor
    const stepsAlong = Math.floor(skeleton.track.length / step);
    const n = Math.floor(live.walk) % Math.max(1, stepsAlong - 4);
    const f = live.walk % 1;
    const along = (k) => skeleton.track.from.clone().addScaledVector(skeleton.track.direction, k * step);
    const stand = along(n + 1);
    const moving = along(n).lerp(along(n + 2), f);
    moving.addScaledVector(surfaceUp(skeleton.track.direction), Math.sin(f * Math.PI) * step * 1.4);
    skeleton.footA.position.copy(n % 2 ? stand : moving);
    skeleton.footB.position.copy(n % 2 ? moving : stand);
    const body = stand.clone().lerp(moving, 0.5).addScaledVector(surfaceUp(skeleton.track.direction), sceneSize('kinesin') * 0.42);
    skeleton.stalk.position.copy(body);
    skeleton.stalk.quaternion.setFromUnitVectors(axisX, surfaceUp(skeleton.track.direction));
    skeleton.cargo.position.copy(body).addScaledVector(surfaceUp(skeleton.track.direction), sceneSize('vesicle') * 0.55);
    for (const foot of [skeleton.footA, skeleton.footB]) foot.quaternion.setFromUnitVectors(axisX, skeleton.track.direction);

    // Bubbles leaving the Golgi for the surface, and messages leaving the nucleus.
    for (const bubble of live.vesicles) {
      bubble.userData.phase = (bubble.userData.phase + dt * pace * 0.09) % 1;
      const p = bubble.userData.phase;
      tmp.copy(CELL.golgi).lerp(bubble.userData.target, p);
      tmp.y += Math.sin(p * Math.PI) * µ(0.6);
      bubble.position.copy(tmp);
      // It empties its cargo at the surface and disappears for a moment.
      bubble.scale.setScalar((p > 0.94 ? Math.max(0.001, (1 - p) * 16) : 1) * inFlight);
    }
    live.mrna.forEach((message, i) => {
      message.userData.phase = (message.userData.phase + dt * pace * 0.14) % 1;
      const p = message.userData.phase;
      const exit = new THREE.Vector3(Math.cos(i * 2.1), 0.5, Math.sin(i * 2.1)).normalize().multiplyScalar(CELL.nucleus.radius);
      message.position.copy(exit.clone().multiplyScalar(0.3)).lerp(exit.clone().multiplyScalar(2.6), p);
      message.quaternion.setFromUnitVectors(axisX, exit.clone().normalize());
      message.scale.setScalar((p > 0.9 ? Math.max(0.001, (1 - p) * 10) : 1) * inFlight);
    });

    // ---- the virus inside ----
    // The bubble that swallowed it turns sour, sinks towards the nucleus and lets the pieces out.
    const age = s.infectionAge;
    waste.acid.value = s.infected ? THREE.MathUtils.clamp((age - 0.4) / 0.8, 0, 1) : 0;
    // Always driven from the state, so a cell that was never infected has it at home again.
    const delivered = s.infected ? THREE.MathUtils.clamp((age - 0.3) / 1.4, 0, 1) : 0;
    waste.endosome.position.lerpVectors(ENDOSOME_HOME, ENDOSOME_DELIVERY, delivered);
    live.vrnp.forEach((piece, i) => {
      const start = 1.5 + i * 0.06;
      const p = s.infected ? THREE.MathUtils.clamp((age - start) / 0.9, 0, 1) : 0;
      piece.scale.setScalar(p > 0 && p < 1 ? 1 : 0.001);
      if (p <= 0 || p >= 1) return;
      const a = (i / 8) * TAU;
      const from = waste.endosome.position;
      const to = CELL.nucleus.centre.clone().add(new THREE.Vector3(Math.cos(a), 0.3, Math.sin(a)).multiplyScalar(CELL.nucleus.radius * 0.8));
      piece.position.lerpVectors(from, to, p);
      piece.quaternion.setFromUnitVectors(axisX, to.clone().sub(from).normalize());
    });

    // ---- the alarm ----
    // One shell of light leaving the cell, over and over while the alarm is up: it grows outwards
    // and fades as it goes, and the neighbours it passes switch to the guarded state (tissue.js).
    const alarmLevel = s.interferon;
    const pulse = (s.hours * 0.8) % 1;
    wave.scale.setScalar(alarmLevel > 0.02 ? µ(6) + pulse * µ(32) : 0.001);
    alarm.level.value = alarmLevel * (1 - pulse) * 1.4;

    // ---- the parcels ----
    parcels.group.visible = !s.necrosis && s.fragmented > 0.01;
    for (const body of parcels.bodies) {
      const k = THREE.MathUtils.clamp(s.fragmented * 1.4 - 0.1, 0, 1);
      body.scale.setScalar(Math.max(0.001, k));
      body.position.copy(body.userData.home).addScaledVector(body.userData.drift, k);
    }

    // The exploded view and the cutaway are driven by the page (see explode.js and main.js).
  }

  return {
    root, clip, planes, inside, surface, nucleus, factory, power, waste, skeleton, division,
    parcels, wave, pickables, layers, update,
    stages: {
      surface: surface.group, nucleus: nucleus.group, factory: factory.group, power: power.group,
      waste: waste.group, skeleton: skeleton.group, division: division.group, parcels: parcels.group,
    },
  };
}

/**
 * The box of what a layer draws, in the cell's frame: pick volumes (layer 1, never drawn) and the
 * displaced membrane shells (a unit sphere until the GPU shapes it) are left out.
 */
function measure(objects) {
  const box = new THREE.Box3();
  for (const object of objects) {
    object.traverse((o) => {
      if (!o.geometry || o.layers.mask === 2 || o.name.startsWith('membrane-')) return;
      // Only the object's own geometry: its children are visited on their own.
      if (o.isInstancedMesh) o.computeBoundingBox();
      else if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union((o.isInstancedMesh ? o.boundingBox : o.geometry.boundingBox).clone().applyMatrix4(o.matrixWorld));
    });
  }
  return box;
}

/** A direction across the rail, so the motor stands on top of it instead of inside it. */
const UP_HELPER = new THREE.Vector3(0, 1, 0);
const upCache = new THREE.Vector3();
function surfaceUp(direction) {
  upCache.copy(UP_HELPER).addScaledVector(direction, -UP_HELPER.dot(direction)).normalize();
  return upCache;
}
