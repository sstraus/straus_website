import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rollDice, resolveBattle, createRound } from './rules.js';
import { simulateThrow, faceUp, faceTurn, FACE_NORMALS, TRAY } from './throw.js';
import * as CANNON from '../../vendor/cannon-es.min.js';
import { seeded } from '../lib/sketch.js';
import { wake } from './sound.js';

// Catches: modulo bias. Every accepted byte value once must give each face exactly 42 times.
test('the roll is uniform over the accepted bytes and rejects the rest', () => {
  let next = 0;
  const values = rollDice(252, () => next++);
  for (let face = 1; face <= 6; face++) assert.equal(values.filter((v) => v === face).length, 42);
  const bytes = [255, 252, 5];
  assert.deepEqual(rollDice(1, () => bytes.shift()), [6]);
});

// Catches: dice compared in the order they were thrown, ties given to the attack, extra dice counted.
test('battles follow the board rules', () => {
  const losses = (a, d) => Object.values(resolveBattle(a, d).losses);
  assert.deepEqual(losses([1, 6, 3], [5, 2]), [0, 2]);
  assert.deepEqual(losses([4], [4]), [1, 0]);
  assert.deepEqual(losses([6, 6, 6], [6, 6, 6]), [3, 0]);
  assert.deepEqual(losses([2, 5, 5], [6, 4, 1]), [1, 2]);
  assert.deepEqual(losses([6], [1, 1, 1]), [0, 1]);
  assert.deepEqual(resolveBattle([1, 6, 3], [5, 2]).pairs, [
    { attack: 1, defence: 0, winner: 'attack' },
    { attack: 2, defence: 1, winner: 'attack' },
  ]);
});

// Catches: a second try for a side that did not like its dice, and dice left over from the last round.
test('each side throws once per round, in any order', () => {
  const round = createRound();
  round.throwDice('defence', [3]);
  assert.equal(round.canThrow('defence'), false);
  assert.equal(round.canSetCount('defence'), false);
  assert.equal(round.canThrow('attack'), true);
  assert.equal(round.settle('defence'), null);
  assert.equal(round.throwDice('attack', [5]), false);
  assert.deepEqual(round.settle('attack').losses, { attack: 0, defence: 1 });
  assert.equal(round.canThrow('attack'), false); // the duel runs
  round.finishDuel();
  assert.equal(round.throwDice('defence', [1]), true);
  assert.equal(round.values('attack'), null);
  assert.equal(round.status('attack'), 'ready');
});

// Catches: the wrong quaternion order, which shows a face other than the one that was rolled.
test('the turned pips show the wanted value for every pair of faces', () => {
  for (let actual = 1; actual <= 6; actual++) {
    const tilt = new CANNON.Quaternion().setFromVectors(new CANNON.Vec3(...FACE_NORMALS[actual]), new CANNON.Vec3(0, 1, 0));
    const yaw = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 1, 0), 0.7);
    const body = yaw.mult(tilt);
    assert.equal(faceUp(body.toArray()).value, actual);
    for (let wanted = 1; wanted <= 6; wanted++) {
      const shown = body.mult(new CANNON.Quaternion(...faceTurn(wanted, actual)));
      const up = faceUp(shown.toArray());
      assert.equal(up.value, wanted);
      assert.ok(up.level > 0.9999);
    }
  }
});

// Catches: silent walls or dice, and a contact between two dice that is heard twice.
test('a throw reports felt, wood and dice contacts once, in order', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const { impacts } = simulateThrow(-1, 3, seeded(seed));
    impacts.forEach((hit, i) => {
      kinds.add(hit.kind);
      if (i) assert.ok(hit.time >= impacts[i - 1].time);
    });
    const dice = impacts.filter((hit) => hit.kind === 'die').map((hit) => `${hit.time} ${hit.speed.toFixed(6)}`);
    assert.equal(new Set(dice).size, dice.length);
  }
  assert.deepEqual([...kinds].sort(), ['die', 'felt', 'wood']);
});

// Catches: a slot table that points past the end of the recording (silence).
test('the recording holds ten audible hits', () => {
  const wav = readFileSync(new URL('./audio/dice.wav', import.meta.url));
  const samples = new Int16Array(wav.buffer.slice(wav.byteOffset + 44, wav.byteOffset + wav.length));
  const slot = 44100 / 4;
  assert.equal(samples.length, 10 * slot);
  for (let i = 0; i < 10; i++) {
    const peak = samples.slice(i * slot, i * slot + 2000).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(peak > 20000, `slot ${i}: ${peak}`);
  }
});

// Catches: dice that fall through a wall, sink into the felt, stop on an edge or overlap at rest.
test('every throw ends flat, apart and inside its own half', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const sign = seed % 2 ? -1 : 1;
    const count = (seed % 3) + 1;
    const run = simulateThrow(sign, count, seeded(seed));
    assert.ok(run.duration < 3.2 && run.impacts.length >= count);
    for (let f = 0; f < run.frames; f++) {
      for (let i = 0; i < count; i++) {
        const [x, y, z] = run.poses.slice((f * count + i) * 7);
        assert.ok(y > 0.4, `seed ${seed}: y ${y}`);
        assert.ok(x * sign > TRAY.inner + 0.35 && x * sign < TRAY.outer - 0.35, `seed ${seed}: x ${x}`);
        assert.ok(Math.abs(z) < TRAY.halfWidth - 0.35, `seed ${seed}: z ${z}`);
      }
    }
    const rest = Array.from({ length: count }, (_, i) => run.poses.slice(((run.frames - 1) * count + i) * 7).slice(0, 7));
    rest.forEach((p, i) => {
      assert.ok(Math.abs(p[1] - 0.5) < 0.03, `seed ${seed}: rests at ${p[1]}`);
      for (const q of rest.slice(i + 1)) assert.ok(Math.hypot(p[0] - q[0], p[2] - q[2]) > 0.97, `seed ${seed}: overlap`);
    });
  }
});

/** An AudioContext as iOS leaves it after a screen lock. The clock runs only while `alive`. */
function lockedContext(state, alive) {
  const context = {
    state, alive, currentTime: 4.3,
    async suspend() { context.state = 'suspended'; context.alive = false; },
    // As in WebKit: resume() on a context that says it is running does not touch the output.
    async resume() { if (context.state !== 'running') { context.state = 'running'; context.alive = true; } },
  };
  return context;
}

// Catches: silence after a screen lock, both when the context says so and when it claims to run.
test('the audio clock runs again after a screen lock', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const context of [lockedContext('interrupted', false), lockedContext('suspended', false), lockedContext('running', false)]) {
    const left = context.state;
    wake(context);
    t.mock.timers.tick(1000);
    await new Promise(setImmediate);
    assert.ok(context.state === 'running' && context.alive, `left ${left}`);
  }
});

// Catches: a gap in the sound at every throw, from restarting a context that works.
test('a healthy context is never suspended', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const context = lockedContext('running', true);
  context.suspend = () => assert.fail('suspended a working context');
  wake(context);
  context.currentTime += 0.5;
  t.mock.timers.tick(1000);
});
