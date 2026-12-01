// The others in the story: the virus particles, the killer T cell that ends the cell, and the
// macrophage that clears up afterwards. Everything here is placed from the timeline state, never
// from an accumulator, so scrubbing backwards puts every particle back where it was.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uniform, positionLocal, mx_fractal_noise_float, mx_noise_float, time, vec3 } from 'three/tsl';
import { sceneSize } from './anatomy.js';
import { mesh, pickVolume, seeded } from './materials.js';
import { TAU, µ, surfacePoint } from './shape.js';

const RELEASE_HOUR = 6; // hours after the virus arrives: the first particles leave
const FLYERS = 90;
const FLIGHT_HOURS = 1.6; // how long a released particle stays on screen
const BURST_HOUR = 1.2; // hours into the death chapter at which a bursting cell tears open

/**
 * One virus particle: a round coat with two kinds of spike on it. About 300 to 400 of the binding
 * spikes and 40 to 50 of the cutting ones sit on a real particle; the model draws 64 and 10, enough
 * to read the two shapes apart. Built as one merged geometry so a hundred of them cost one draw.
 */
function virionGeometry(radius, { binding = 64, cutting = 10, detail = 2, sides = 5 } = {}) {
  // Every piece is an indexed geometry, so they can be merged into one: mergeGeometries refuses a
  // mix of indexed and non-indexed parts (which is why the coat is a sphere, not an icosahedron).
  const parts = [new THREE.SphereGeometry(radius, 10 + detail * 6, 8 + detail * 4)];
  const rand = seeded(7331);
  const place = (geometry, n) => {
    const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    const matrix = new THREE.Matrix4().compose(n.clone().multiplyScalar(radius * 0.94), quaternion, new THREE.Vector3(1, 1, 1));
    parts.push(geometry.clone().applyMatrix4(matrix));
  };
  // The binding spike: a thin stalk with a rounded head. It is the one that grabs the sugar coat.
  const ha = mergeGeometries([
    new THREE.CylinderGeometry(radius * 0.05, radius * 0.06, radius * 0.4, sides).translate(0, radius * 0.2, 0),
    new THREE.SphereGeometry(radius * 0.1, sides + 2, sides).translate(0, radius * 0.44, 0),
  ]);
  // The cutting spike: a short stalk with a flat square head, the one that frees the new particles.
  const na = mergeGeometries([
    new THREE.CylinderGeometry(radius * 0.04, radius * 0.04, radius * 0.3, sides).translate(0, radius * 0.15, 0),
    new THREE.BoxGeometry(radius * 0.22, radius * 0.07, radius * 0.22).translate(0, radius * 0.33, 0),
  ]);
  for (let i = 0; i < binding; i++) place(ha, sphereDirection(i, binding, rand));
  for (let i = 0; i < cutting; i++) place(na, sphereDirection(i * 6.1, cutting * 6.1, rand));
  const merged = mergeGeometries(parts);
  ha.dispose();
  na.dispose();
  return merged;
}

/** Evenly spread directions (a Fibonacci sphere), with a little scatter so it is not a lattice. */
function sphereDirection(i, count, rand) {
  const y = 1 - (2 * (i + 0.5)) / count;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const a = i * 2.399963;
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    .add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.06))
    .normalize();
}

/** Where the first particle lands, and where the T cell docks: the top of the cell, towards us. */
const DOCK_DIRECTION = new THREE.Vector3(0.35, 0.9, 0.42).normalize();

export function buildActors(m) {
  const group = new THREE.Group();
  group.name = 'actors';
  const dock = surfacePoint(DOCK_DIRECTION);

  // ---- the particles ----
  const radius = sceneSize('virion') / 2;
  // The particles in flight are a tenth of the width of the cell: a light version is enough.
  const flyerGeometry = virionGeometry(radius, { binding: 18, cutting: 4, detail: 0, sides: 4 });
  const flyers = new THREE.InstancedMesh(flyerGeometry, m.virusCoat, FLYERS);
  flyers.name = 'virus particles';
  flyers.castShadow = false;
  flyers.count = 0;
  group.add(flyers);

  // The one particle the story follows, twice the size of the others so its spikes can be read,
  // with the eight pieces of its genome inside and a bite out of its coat to show them.
  const hero = new THREE.Group();
  hero.name = 'virion';
  const heroRadius = radius * 1.9;
  const coat = mesh(new THREE.SphereGeometry(heroRadius, 40, 30, 0, TAU * 0.76), m.virusCoat, { cast: false, receive: false });
  coat.material = m.virusCoat.clone();
  coat.material.side = THREE.DoubleSide;
  coat.material.positionNode = positionLocal.mul(mx_noise_float(positionLocal.mul(60)).mul(0.05).add(1));
  const spikes = mesh(virionGeometry(heroRadius, { binding: 70, cutting: 12, detail: 2 }), m.virusSpike, { cast: false, receive: false });
  const rods = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    // Eight pieces of RNA, each wound on its own protein core, shortest to longest.
    const rod = mesh(new THREE.CapsuleGeometry(heroRadius * 0.07, heroRadius * (0.5 + i * 0.07), 4, 8), m.virusRna, { cast: false, receive: false });
    rod.position.set((i % 3 - 1) * heroRadius * 0.28, (Math.floor(i / 3) - 1) * heroRadius * 0.3, (i % 2 - 0.5) * heroRadius * 0.25);
    rod.rotation.set(0.3 * i, 0.2 * i, 0.15 * i);
    rods.add(rod);
  }
  hero.add(coat, spikes, rods);
  hero.add(pickVolume(new THREE.SphereGeometry(heroRadius * 1.5, 14, 12), 'virion'));
  hero.scale.setScalar(0.001);
  group.add(hero);

  // ---- the killer T cell ----
  const tcell = new THREE.Group();
  tcell.name = 'tcell';
  const tRadius = sceneSize('tcell') / 2;
  const tBody = mesh(new THREE.IcosahedronGeometry(tRadius, 4), m.tCell.clone(), { cast: true, receive: false });
  // A ruffled surface: a T cell is not a smooth ball, it is covered in folds.
  tBody.material.positionNode = positionLocal.mul(mx_fractal_noise_float(positionLocal.mul(11).add(vec3(0, time.mul(0.12), 0)), 3, 2, 0.55).mul(0.13).add(1));
  tBody.material.transmission = 0.25;
  tBody.material.thickness = µ(2);
  tBody.material.transparent = true;
  const tNucleus = mesh(new THREE.SphereGeometry(tRadius * 0.62, 24, 18), m.nucleoplasm, { cast: false, receive: false });
  tNucleus.scale.set(1, 0.8, 0.95);
  tNucleus.position.set(-tRadius * 0.15, tRadius * 0.1, 0);
  // The granules it empties into the cell it has chosen.
  const granules = new THREE.Group();
  const grand = seeded(4004);
  for (let i = 0; i < 9; i++) {
    const granule = mesh(new THREE.IcosahedronGeometry(tRadius * (0.08 + grand() * 0.05), 2), m.mhc, { cast: false, receive: false });
    granule.userData.home = new THREE.Vector3(grand() - 0.5, grand() - 0.5, grand() - 0.5).multiplyScalar(tRadius * 0.9);
    granule.position.copy(granule.userData.home);
    granules.add(granule);
  }
  tcell.add(tBody, tNucleus, granules);
  tcell.add(pickVolume(new THREE.SphereGeometry(tRadius * 1.1, 14, 12), 'tcell'));
  tcell.scale.setScalar(0.001);
  group.add(tcell);

  // ---- the cleaner ----
  const macrophage = new THREE.Group();
  macrophage.name = 'macrophage';
  const mRadius = sceneSize('macrophage') / 2;
  const mBody = mesh(new THREE.IcosahedronGeometry(mRadius, 4), m.macrophage.clone(), { cast: true, receive: false });
  const reach = uniform(0); // how far it stretches its arms over the parcels
  mBody.material.positionNode = positionLocal.mul(
    mx_fractal_noise_float(positionLocal.mul(4.5).add(vec3(0, time.mul(0.1), 0)), 4, 2, 0.6).mul(0.22).mul(reach.mul(0.6).add(0.6)).add(1),
  );
  mBody.scale.set(1, 0.55, 1);
  const mNucleus = mesh(new THREE.SphereGeometry(mRadius * 0.4, 24, 18), m.nucleoplasm, { cast: false, receive: false });
  mNucleus.scale.set(1, 0.55, 1);
  mNucleus.position.set(mRadius * 0.2, 0, 0);
  macrophage.add(mBody, mNucleus);
  macrophage.add(pickVolume(new THREE.SphereGeometry(mRadius * 0.9, 14, 12), 'macrophage'));
  macrophage.scale.setScalar(0.001);
  group.add(macrophage);

  const pickables = [];
  group.traverse((o) => { if (o.userData.part) pickables.push(o); });

  // ---- the flight plans, all worked out from the clock ----
  const rand = seeded(2027);
  const plan = Array.from({ length: FLYERS }, (_, i) => ({
    launch: RELEASE_HOUR + i * 0.055,
    from: surfacePoint(randomUpward(rand)),
    away: randomUpward(rand),
    spin: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(6),
    speed: 0.8 + rand() * 0.8,
  }));
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  const position = new THREE.Vector3();
  const euler = new THREE.Euler();

  function update(s, dt) {
    const age = s.infectionAge;

    // The particle that starts it all: down from the air, onto the sugar coat, then in.
    const arrive = THREE.MathUtils.clamp(age / 0.3, 0, 1);
    const sink = THREE.MathUtils.clamp((age - 0.35) / 0.35, 0, 1);
    if (s.infected && sink < 1) {
      hero.scale.setScalar(Math.max(0.001, 1 - sink * 0.6));
      hero.position.copy(dock).addScaledVector(DOCK_DIRECTION, µ(9) * (1 - arrive) - µ(0.6) * sink);
      hero.rotation.y += dt * 0.6;
    } else {
      // Before the infection there is no virus anywhere near this cell, and nothing floating over it.
      hero.scale.setScalar(0.001);
    }

    // The particles that leave, and the ones that spill out if the cell bursts.
    let shown = 0;
    // A cell that bursts throws out everything at once: every particle leaves on the same clock.
    const burstAge = s.necrosis ? s.deathAge - BURST_HOUR : -1;
    for (const [i, p] of plan.entries()) {
      let t;
      if (burstAge >= 0) {
        t = (burstAge - i * 0.004) / 1.2;
        if (t <= 0) continue;
        t = Math.min(t, 1);
      } else {
        if (age < p.launch) continue;
        t = (age - p.launch) / FLIGHT_HOURS / p.speed;
        if (t > 1) continue;
      }
      // It buds out of the surface, then drifts away into the airway. A burst throws it further.
      position.copy(p.from).addScaledVector(p.away, µ(burstAge >= 0 ? 34 : 14) * t * t);
      position.y += µ(3) * t;
      euler.set(p.spin.x * t, p.spin.y * t, p.spin.z * t);
      quaternion.setFromEuler(euler);
      const grow = Math.min(1, t * 8);
      scale.setScalar(grow);
      matrix.compose(position, quaternion, scale);
      flyers.setMatrixAt(shown++, matrix);
      if (shown >= FLYERS) break;
    }
    flyers.count = shown;
    if (shown > 0) flyers.instanceMatrix.needsUpdate = true;

    // ---- the killer T cell ----
    const approach = s.chapter === 'death' || (s.chapter === 'defence' && s.shielded > 0.8) ? s.tCell.approach : 0;
    const visible = approach > 0.01 && s.fragmented < 0.8;
    tcell.scale.setScalar(visible ? 1 : 0.001);
    if (visible) {
      const start = dock.clone().addScaledVector(DOCK_DIRECTION, µ(26)).add(new THREE.Vector3(µ(-10), µ(6), µ(4)));
      const contact = dock.clone().addScaledVector(DOCK_DIRECTION, sceneSize('tcell') / 2 * 0.92);
      tcell.position.lerpVectors(start, contact, ease(approach));
      tcell.rotation.y += dt * 0.25;
      // It empties its granules into the contact once it is attached.
      const fire = THREE.MathUtils.clamp((s.caspase - 0.05) * 3, 0, 1);
      granules.children.forEach((granule, i) => {
        const to = DOCK_DIRECTION.clone().multiplyScalar(-sceneSize('tcell') / 2 * 0.8);
        granule.position.lerpVectors(granule.userData.home, to, fire * (0.6 + (i % 3) * 0.2));
      });
    }

    // ---- the cleaner ----
    const eat = THREE.MathUtils.clamp((s.fragmented - 0.35) / 0.5, 0, 1);
    const arriving = s.necrosis ? 0 : eat;
    macrophage.scale.setScalar(arriving > 0.01 ? 1 : 0.001);
    if (arriving > 0.01) {
      const from = new THREE.Vector3(µ(26), µ(-2), µ(18));
      const to = new THREE.Vector3(µ(2), -µ(1), µ(4));
      macrophage.position.lerpVectors(from, to, ease(arriving));
      reach.value = arriving;
    }
  }

  return { group, flyers, hero, tcell, macrophage, pickables, dock, update };
}

const ease = (t) => t * t * (3 - 2 * t);

/** A direction on the upper half of the cell: the side that faces the air. */
function randomUpward(rand) {
  const y = 0.15 + rand() * 0.85;
  const a = rand() * TAU;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
}
