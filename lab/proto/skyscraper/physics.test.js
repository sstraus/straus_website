import test from 'node:test';
import assert from 'node:assert/strict';
import { tuning, response, createMotion, energy, NATURAL_FREQUENCY } from './physics.js';

const near = (actual, expected, tolerance) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);

test('a wrong tuning ratio loses the absorber advantage at the building resonance', () => {
  const rigid = response(NATURAL_FREQUENCY, { damper: false, forcing: 'wind' });
  const damped = response(NATURAL_FREQUENCY, { damper: true, forcing: 'wind' });
  near(tuning(0.02).frequencyRatio, 1 / 1.02, 1e-12);
  assert.ok(damped.roof < rigid.roof * 0.45, `damped ${damped.roof}, rigid ${rigid.roof}`);
});

test('a narrow notch that creates a worse nearby peak fails to reduce the full resonant band', () => {
  let rigidPeak = 0, dampedPeak = 0;
  for (let f = 0.18; f <= 0.3; f += 0.001) {
    rigidPeak = Math.max(rigidPeak, response(f, { damper: false }).roof);
    dampedPeak = Math.max(dampedPeak, response(f, { damper: true }).roof);
  }
  assert.ok(dampedPeak < rigidPeak * 0.5, `damped peak ${dampedPeak}, rigid peak ${rigidPeak}`);
});

test('a missing stiffness term fails to put the rigid peak near its natural frequency', () => {
  const centre = response(NATURAL_FREQUENCY, { damper: false }).roof;
  assert.ok(centre > response(NATURAL_FREQUENCY * 0.65, { damper: false }).roof * 8);
  assert.ok(centre > response(NATURAL_FREQUENCY * 1.35, { damper: false }).roof * 8);
});

test('an integrator that injects energy fails over 100 undamped cycles', () => {
  const motion = createMotion({ damper: true, structuralDamping: 0, damperDamping: 0 });
  motion.state = [0.1, 0, 0, 0];
  const initial = energy(motion.state, motion.parameters);
  for (let i = 0; i < 100 * 400; i++) motion.step(1 / (NATURAL_FREQUENCY * 400), 0, 0);
  near(energy(motion.state, motion.parameters) / initial, 1, 0.0001);
});

test('a ground force applied to only one mass gives the wrong earthquake response', () => {
  const motion = createMotion({ damper: true });
  motion.step(0.01, 0, 0.2);
  assert.ok(motion.state[1] < 0);
  assert.ok(motion.state[3] < 0);
});
