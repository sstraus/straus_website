/**
 * Where the parts stand, free of three.js so node can test it. The beam runs
 * along −z: the gun stands behind the viewer, the slit foil is in front of the
 * screen, the screen lies in the plane z = 0 and faces the viewer.
 *
 * The slits are sized from the physics staging: a straight line from the gun
 * through the middle of a slit lands on u = ±offset, where that slit's own
 * pattern is centred, and separation/width = d/a.
 */
import { STAGING } from './physics.js';

export const SCREEN = { halfWidth: 1.5, halfHeight: 1.1, y: 2.35 };
export const U_MAX = STAGING.offset + STAGING.ratio; // fringe orders at the screen edge
export const FRINGE = SCREEN.halfWidth / U_MAX; // scene units per fringe order
export const PLATE_Z = 1.6;
export const GUN = { z: 13 }; // the anode hole every straight path starts from; far enough back for a phone's camera
export const MARBLE_RADIUS = 0.045;
/** Height of the dots on the screen: the slits' shadow, a little inside the phosphor edge. */
export const SPREAD = SCREEN.halfHeight * 0.92;

const SHRINK = (GUN.z - PLATE_Z) / GUN.z; // screen → foil along a straight path from the gun
export const SLIT = {
  separation: 2 * STAGING.offset * FRINGE * SHRINK,
  width: ((2 * STAGING.offset) / STAGING.ratio) * FRINGE * SHRINK,
  height: 2 * SPREAD * SHRINK,
};

/** The point where the straight path from the gun to a landing point crosses the foil. */
export function plateCrossing({ x, y }) {
  return { x: x * SHRINK, y: SCREEN.y + (y - SCREEN.y) * SHRINK };
}

/**
 * Landing points (screen x, y) of `count` marbles, half through each slit.
 * A marble centre must pass a slit with a radius to spare, so the bands are
 * a little narrower than the slits' shadow. Balls never overlap on the screen.
 */
export function marbleLandings(count, random = Math.random) {
  const clear = (SLIT.width / 2 - MARBLE_RADIUS) / SHRINK; // half-width of the band of centres
  const tall = (SLIT.height / 2 - MARBLE_RADIUS) / SHRINK;
  const centre = STAGING.offset * FRINGE;
  const landings = [];
  for (let i = 0; landings.length < count && i < count * 400; i++) {
    const side = landings.length % 2 ? 1 : -1;
    const x = side * centre + (random() * 2 - 1) * clear;
    const y = SCREEN.y + (random() * 2 - 1) * tall;
    if (landings.every((m) => Math.hypot(m.x - x, m.y - y) >= 2 * MARBLE_RADIUS)) landings.push({ x, y });
  }
  return landings;
}
