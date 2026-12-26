/**
 * One throw, simulated to the end before the first frame is shown, then played back.
 * Rigid-body dynamics by cannon-es; no three.js here. The unit of length is the edge of a die.
 *
 * The values come from the random generator, not from the tumble: the simulation tells which face
 * ends up on top, and `faceTurn` turns the pips on the cube so that this face shows the value.
 * A cube has no preferred face, so the motion stays exactly as simulated.
 */
import * as CANNON from '../../vendor/cannon-es.min.js';

/** Inside of one half of the tray. x runs from the divider to the outer wall, z along the divider. */
export const TRAY = { inner: 0.28, outer: 7.2, halfWidth: 4, rim: 1.05, divider: 0.75 };
export const FRAME = 1 / 120; // seconds between recorded poses
const STEP = 1 / 240;
const GRAVITY = 54;
const MAX_TIME = 3.2;
const MIN_TIME = 1.2;
const STRIDE = 7; // x y z qx qy qz qw

/** Outward normal of each face value: opposite faces add up to 7, and 1-2-3 run anticlockwise. */
export const FACE_NORMALS = {
  1: [0, 1, 0], 2: [0, 0, 1], 3: [1, 0, 0], 4: [-1, 0, 0], 5: [0, 0, -1], 6: [0, -1, 0],
};

const vec = (a) => new CANNON.Vec3(...a);

/** The face value that looks up for the orientation [x, y, z, w], and how level it is (1 = flat). */
export function faceUp(q) {
  const quaternion = new CANNON.Quaternion(...q);
  let best = { value: 0, level: -1 };
  for (const [value, normal] of Object.entries(FACE_NORMALS)) {
    const level = quaternion.vmult(vec(normal)).y;
    if (level > best.level) best = { value: Number(value), level };
  }
  return best;
}

/** Turn of the pips on the cube that shows `wanted` where the simulated cube has `actual`. */
export function faceTurn(wanted, actual) {
  const q = new CANNON.Quaternion();
  if (wanted !== actual) q.setFromVectors(vec(FACE_NORMALS[wanted]), vec(FACE_NORMALS[actual]));
  return [q.x, q.y, q.z, q.w];
}

/** Where the dice wait in the hand of `sign` (-1 attack, +1 defence), above its outer edge. */
export function handPosition(sign, index, count) {
  return [sign * 6, 2.5, (index - (count - 1) / 2) * 1.75];
}

function buildWorld(sign) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -GRAVITY, 0) });
  world.solver.iterations = 24;
  const die = new CANNON.Material('die');
  const felt = new CANNON.Material('felt');
  const wood = new CANNON.Material('wood');
  world.addContactMaterial(new CANNON.ContactMaterial(die, felt, { friction: 0.32, restitution: 0.42 }));
  world.addContactMaterial(new CANNON.ContactMaterial(die, wood, { friction: 0.12, restitution: 0.55 }));
  world.addContactMaterial(new CANNON.ContactMaterial(die, die, { friction: 0.12, restitution: 0.4 }));
  const plane = (position, normal, material) => {
    const body = new CANNON.Body({ mass: 0, material, shape: new CANNON.Plane() });
    body.position.set(...position);
    body.quaternion.setFromVectors(new CANNON.Vec3(0, 0, 1), vec(normal));
    world.addBody(body);
    return body;
  };
  const floor = plane([0, 0, 0], [0, 1, 0], felt);
  const divider = plane([sign * TRAY.inner, 0, 0], [sign, 0, 0], wood);
  plane([sign * TRAY.outer, 0, 0], [-sign, 0, 0], wood);
  plane([0, 0, -TRAY.halfWidth], [0, 0, 1], wood);
  plane([0, 0, TRAY.halfWidth], [0, 0, -1], wood);
  return { world, die, floor, divider };
}

/** One attempt. Returns null when it does not look right (see the reasons below). */
function attempt(sign, count, random) {
  const { world, die, floor, divider } = buildWorld(sign);
  const spread = (amount) => (random() * 2 - 1) * amount;
  const impacts = [];
  let time = 0;
  let escaped = false;

  const bodies = Array.from({ length: count }, (_, i) => {
    const body = new CANNON.Body({
      mass: 1, material: die, shape: new CANNON.Box(new CANNON.Vec3(0.5, 0.5, 0.5)),
      linearDamping: 0.05, angularDamping: 0.12,
    });
    body.position.set(...handPosition(sign, i, count));
    body.quaternion.setFromEuler(spread(Math.PI), spread(Math.PI), spread(Math.PI));
    body.velocity.set(-sign * (13 + random() * 8), 1 + random() * 5, spread(5));
    body.angularVelocity.set(spread(14), spread(14), sign * (10 + random() * 14));
    body.addEventListener('collide', ({ body: hit, contact }) => {
      const speed = Math.abs(contact.getImpactVelocityAlongNormal());
      // The walls of the simulation have no top. A bounce above the real edge would hit thin air.
      const top = hit === divider ? TRAY.divider : TRAY.rim;
      if (hit.mass === 0 && hit !== floor && body.position.y > top + 0.35) escaped = true;
      const kind = hit === floor ? 'felt' : hit.mass === 0 ? 'wood' : 'die';
      if (kind === 'die' && hit.id < body.id) return; // both dice report the same contact
      if (speed > 1.2) impacts.push({ time, die: i, kind, x: body.position.x, z: body.position.z, speed });
    });
    world.addBody(body);
    return body;
  });

  const poses = [];
  const record = () => {
    for (const { position: p, quaternion: q } of bodies) poses.push(p.x, p.y, p.z, q.x, q.y, q.z, q.w);
  };
  record();
  let still = 0;
  while (still < 0.12) {
    for (let i = 0; i < Math.round(FRAME / STEP); i++) {
      world.step(STEP);
      time += STEP;
    }
    record();
    if (escaped || time > MAX_TIME) return null;
    const moving = bodies.some((b) => b.velocity.lengthSquared() > 0.02 || b.angularVelocity.lengthSquared() > 0.04);
    still = moving ? 0 : still + FRAME;
  }
  if (time < MIN_TIME) return null;

  const up = bodies.map((b) => faceUp(b.quaternion.toArray()));
  const leaning = up.some(({ level }) => level < 0.998); // against a wall or on another die
  const stacked = bodies.some((b) => b.position.y > 0.56);
  if (leaning || stacked) return null;
  return { count, frames: poses.length / STRIDE / count, duration: time - still, poses, impacts, up: up.map((u) => u.value) };
}

/** A complete throw of `count` dice for the side `sign`. `random` returns [0, 1). */
export function simulateThrow(sign, count, random = Math.random) {
  for (let i = 0; i < 200; i++) {
    const run = attempt(sign, count, random);
    if (run) return run;
  }
  throw new Error('no clean throw in 200 attempts');
}

/** Pose of one die at `time`: writes the position and the two orientations to blend, returns the blend. */
export function samplePose(run, die, time, position, from, to) {
  const at = Math.min(Math.max(time / FRAME, 0), run.frames - 1);
  const i = Math.min(Math.floor(at), run.frames - 2);
  const k = at - i;
  const a = (i * run.count + die) * STRIDE;
  const b = a + run.count * STRIDE;
  const { poses } = run;
  position.set(
    poses[a] + (poses[b] - poses[a]) * k,
    poses[a + 1] + (poses[b + 1] - poses[a + 1]) * k,
    poses[a + 2] + (poses[b + 2] - poses[a + 2]) * k,
  );
  from.fromArray(poses, a + 3);
  to.fromArray(poses, b + 3);
  return k;
}
