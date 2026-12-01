// Run with: node --test lab/proto/cell/
import test from 'node:test';
import assert from 'node:assert/strict';
import { stackLifts, liftAt, stackSpan } from './stack.js';

// Five layers of very different heights that all overlap inside the closed cell, as in the scene:
// membrane, skeleton, ER and Golgi, mitochondria, nucleus (top to bottom), in µm.
const SPANS = [
  { bottom: -7, top: 8.6 },
  { bottom: -6.6, top: 6.6 },
  { bottom: -2.6, top: 3.9 },
  { bottom: -3.6, top: 4.1 },
  { bottom: -5.3, top: 1.0 },
];
const GAP = 3;

test('taken apart, every layer floats the same gap above the one below (catches a fixed step that crushes a tall layer into its neighbour)', () => {
  const lifts = stackLifts(SPANS, GAP);
  for (let i = 0; i < SPANS.length - 1; i++) {
    const gap = (SPANS[i].bottom + lifts[i]) - (SPANS[i + 1].top + lifts[i + 1]);
    assert.ok(Math.abs(gap - GAP) < 1e-9, `gap under layer ${i} is ${gap}, not ${GAP}`);
  }
});

test('the bottom layer stays on the stand and nothing is pushed down (catches a layer sinking through the plinth)', () => {
  const lifts = stackLifts(SPANS, GAP);
  assert.equal(lifts[lifts.length - 1], 0);
  for (const [i, lift] of lifts.entries()) assert.ok(lift >= 0, `layer ${i} lifts by ${lift}`);
  // Up the stack, each layer lifts further than the one below it.
  for (let i = 0; i < lifts.length - 1; i++) assert.ok(lifts[i] > lifts[i + 1], `layer ${i} lifts less than the one under it`);
});

test('closed means closed: at 0 every layer is home (catches a cell that never quite closes)', () => {
  const lifts = stackLifts(SPANS, GAP);
  assert.deepEqual(liftAt(lifts, 0), lifts.map(() => 0));
  assert.deepEqual(liftAt(lifts, 1), lifts);
  assert.deepEqual(liftAt(lifts, -0.5), liftAt(lifts, 0), 'a slider below 0 pushes layers down');
  assert.deepEqual(liftAt(lifts, 1.5), liftAt(lifts, 1), 'a slider past 1 overshoots the stack');
});

test('the slider moves every layer the same way all the way (catches a layer that goes up and comes back)', () => {
  const lifts = stackLifts(SPANS, GAP);
  let previous = liftAt(lifts, 0);
  for (let i = 1; i <= 50; i++) {
    const now = liftAt(lifts, i / 50);
    now.forEach((lift, k) => assert.ok(lift >= previous[k], `layer ${k} went back at ${i / 50}`));
    previous = now;
  }
});

test('the span of the stack is what the camera must frame (catches a camera that cuts off the top layer)', () => {
  const lifts = stackLifts(SPANS, GAP);
  const closed = stackSpan(SPANS, lifts, 0);
  assert.deepEqual(closed, { bottom: -7, top: 8.6 });
  const open = stackSpan(SPANS, lifts, 1);
  const height = SPANS.reduce((sum, s) => sum + s.top - s.bottom, 0) + GAP * (SPANS.length - 1);
  assert.ok(Math.abs(open.top - open.bottom - height) < 1e-9, `the open stack is ${open.top - open.bottom} tall, not ${height}`);
  assert.equal(open.bottom, -5.3, 'the open stack starts at the bottom of the nucleus');
});
