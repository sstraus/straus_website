// The first chapter and the last one: the cell that divides into the hero cell, and the sealed
// parcels a tidy death leaves behind. Both use the same displaced surface as the working cell
// (shape.js), so a division and a death are the same mesh with different numbers.
import * as THREE from 'three/webgpu';
import { positionLocal, mx_fractal_noise_float, modelPosition } from 'three/tsl';
import { sceneSize } from './anatomy.js';
import { mesh, cylinderX, pickVolume, seeded } from './materials.js';
import { TAU, µ, cellUniforms, shell, randomDirection } from './shape.js';

// ---------- the dividing cell, and what it leaves behind ----------

/** The mother cell of the first chapter: rounded up, with its chromosomes on the spindle. */
export function buildMitosis(m) {
  const group = new THREE.Group();
  group.name = 'mitosis';
  // A cell that is about to divide rounds up and sits on the basement membrane: the ball is
  // smaller than the column it came from, because it holds the same volume in a rounder shape.
  group.position.y = -µ(2.1);
  const u = cellUniforms();
  u.round.value = 1;
  const skin = shell(m.membrane, u, 0, { segments: 84, rings: 64 });
  skin.name = 'mother';
  group.add(skin);

  // Twelve of the forty-six chromosomes, each a pair of copies joined at the middle.
  const chromosomes = [];
  const arm = sceneSize('chromatin');
  const rand = seeded(2121);
  for (let i = 0; i < 12; i++) {
    const pair = new THREE.Group();
    for (const side of [-1, 1]) {
      const chromatid = new THREE.Group();
      for (const end of [-1, 1]) {
        const rod = mesh(new THREE.CapsuleGeometry(arm * 0.45, arm * (1 + rand() * 0.8), 5, 12), m.chromatin, { cast: false, receive: false });
        rod.position.set(side * arm * 0.38, end * arm * 0.9, 0);
        rod.rotation.z = side * 0.16 * end;
        chromatid.add(rod);
      }
      pair.add(chromatid);
    }
    pair.userData.index = i;
    chromosomes.push(pair);
    group.add(pair);
  }

  // The spindle: rails from the two poles to the chromosomes, and the asters around each pole.
  const poles = [new THREE.Vector3(-µ(5.2), 0, 0), new THREE.Vector3(µ(5.2), 0, 0)];
  const fibres = [];
  for (const pole of poles) {
    for (let i = 0; i < 12; i++) {
      const fibre = mesh(cylinderX(µ(0.035), 1, 6), m.spindle, { cast: false, receive: false });
      fibre.userData.pole = pole;
      fibres.push(fibre);
      group.add(fibre);
    }
    const aster = new THREE.Group();
    for (let i = 0; i < 14; i++) {
      const n = randomDirection(rand);
      const ray = mesh(cylinderX(µ(0.03), µ(1.6 + rand() * 1.2), 5), m.spindle, { cast: false, receive: false });
      ray.position.copy(pole).addScaledVector(n, µ(0.9));
      ray.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), n);
      aster.add(ray);
    }
    group.add(aster);
  }
  group.add(pickVolume(new THREE.SphereGeometry(µ(2), 14, 12), 'chromatin'));
  return { group, skin, u, chromosomes, fibres, poles };
}

/** The sealed parcels a tidy death leaves behind, and the lumps of broken DNA inside them. */
export function buildBodies(m) {
  const group = new THREE.Group();
  group.name = 'apoptotic bodies';
  const rand = seeded(1234);
  // One material for all seven: the noise that gives each parcel its own shape is offset by where
  // the parcel sits, so they are seven shapes out of one shader instead of seven shader builds.
  const skin = m.membrane.clone();
  skin.name = 'parcel';
  skin.transmission = 0.6;
  skin.positionNode = positionLocal.mul(
    mx_fractal_noise_float(positionLocal.mul(6).add(modelPosition.mul(31)), 3, 2, 0.5).mul(0.18).add(1),
  );
  const bodies = [];
  for (let i = 0; i < 7; i++) {
    const radius = µ(0.9 + rand() * 1.1);
    const body = mesh(new THREE.IcosahedronGeometry(radius, 3), skin, { cast: true, receive: false });
    const a = rand() * TAU;
    body.userData.home = new THREE.Vector3(Math.cos(a) * µ(1.6 + rand() * 1.6), µ(-3 + rand() * 5), Math.sin(a) * µ(1.6 + rand() * 1.6));
    body.userData.drift = randomDirection(rand).multiplyScalar(µ(0.5));
    body.position.copy(body.userData.home);
    body.scale.setScalar(0.001);
    // A lump of broken-up DNA inside each parcel, so it reads as a piece of the cell.
    const lump = mesh(new THREE.IcosahedronGeometry(radius * 0.45, 2), m.chromatin, { cast: false, receive: false });
    lump.position.set(radius * 0.2, -radius * 0.1, 0);
    body.add(lump);
    group.add(body);
    bodies.push(body);
  }
  return { group, bodies };
}
