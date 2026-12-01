// Run with: node --test lab/proto/double-slit/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAGING, marbleShadow } from './physics.js';
import { SCREEN, SLIT, PLATE_Z, GUN, U_MAX, FRINGE, MARBLE_RADIUS, marbleLandings, plateCrossing } from './layout.js';

function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('the slits cast their shadow where each slit pattern is centred (catches a foil that disagrees with the physics)', () => {
  // A straight line from the gun through the middle of a slit lands on u = ±offset.
  const scale = GUN.z / (GUN.z - PLATE_Z);
  assert.ok(Math.abs((SLIT.separation / 2) * scale - STAGING.offset * FRINGE) < 1e-9);
  assert.ok(Math.abs(SLIT.separation / SLIT.width - STAGING.ratio) < 1e-9);
  assert.ok(Math.abs(U_MAX * FRINGE - SCREEN.halfWidth) < 1e-9);
});

test('every marble path clears the slit edges and the foil (catches marbles that fly through metal)', () => {
  for (const seed of [1, 2, 3]) {
    for (const landing of marbleLandings(60, random(seed))) {
      const { x, y } = plateCrossing(landing);
      const centre = Math.sign(x) * SLIT.separation / 2;
      assert.ok(Math.abs(x - centre) <= SLIT.width / 2 - MARBLE_RADIUS + 1e-9, `x ${x}`);
      assert.ok(Math.abs(y - SCREEN.y) <= SLIT.height / 2 - MARBLE_RADIUS + 1e-9, `y ${y}`);
    }
  }
});

test('landed marbles never overlap (catches two chrome balls sunk into each other)', () => {
  const landings = marbleLandings(60, random(4));
  assert.equal(landings.length, 60);
  for (let i = 0; i < landings.length; i++) {
    for (let j = i + 1; j < landings.length; j++) {
      const gap = Math.hypot(landings[i].x - landings[j].x, landings[i].y - landings[j].y);
      assert.ok(gap >= 2 * MARBLE_RADIUS - 1e-9, `${i}, ${j}: ${gap}`);
    }
  }
});

test('marbles land only inside the marble curve of the graph (catches the drawn curve and the balls telling two stories)', () => {
  const landings = marbleLandings(60, random(5));
  for (const { x } of landings) assert.equal(marbleShadow(x / FRINGE, STAGING), 1, `u ${x / FRINGE}`);
  const left = landings.filter(({ x }) => x < 0).length;
  assert.ok(left > 15 && left < 45, `${left} of 60 on the left`);
});
