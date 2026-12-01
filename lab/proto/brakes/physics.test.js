import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, stepBraking, kineticEnergy, usableAfterDischarge } from './physics.js';

const near = (actual, expected, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

test('Catches deceleration independent of pedal pressure: harder braking slows the car faster', () => {
  const gentle = stepBraking(createState(100), { pressure: 0.2, dt: 1 });
  const hard = stepBraking(createState(100), { pressure: 0.8, dt: 1 });
  assert.ok(hard.speedMps < gentle.speedMps);
  assert.ok(gentle.speedMps < 100 / 3.6);
});

test('Catches missing gravity or double counted energy: downhill input equals heat plus stored energy and loss', () => {
  const start = createState(70);
  const end = stepBraking(start, { pressure: 0.3, dt: 1, grade: 0.06 });
  const energyIn = start.kineticJ + end.gravityJ;
  near(energyIn, end.kineticJ + end.regenHeatJ + end.recoveredJ + end.lossesJ, 0.01);
  near(energyIn, end.kineticJ + end.discHeatJ, 0.01);
});

test('Catches disc cooling applied as brake work: hot discs cool without losing kinetic energy', () => {
  const hot = { ...createState(0), discTempC: 300, regenDiscTempC: 300 };
  const cool = stepBraking(hot, { pressure: 0, dt: 10 });
  assert.ok(cool.discTempC < hot.discTempC);
  assert.ok(cool.discTempC > 20);
  near(cool.kineticJ, hot.kineticJ);
  near(cool.discHeatJ, 0);
});

test('Catches power cap bypass: regen is motor and battery limited and tapers near zero', () => {
  const fast = stepBraking(createState(100), { pressure: 1, dt: 0.1 });
  const slow = stepBraking(createState(4), { pressure: 1, dt: 0.1 });
  assert.ok(fast.regenPowerW <= 85000);
  assert.ok(fast.regenPowerW > slow.regenPowerW);
  assert.ok(slow.regenHeatJ > 0);
});

test('Catches free battery energy: recovered joules include conversion loss', () => {
  const end = stepBraking(createState(80), { pressure: 0.5, dt: 0.5 });
  assert.ok(end.recoveredJ > 0);
  assert.ok(end.lossesJ > 0);
  near(end.recoveredJ / (end.recoveredJ + end.lossesJ), 0.72, 1e-9);
  near(kineticEnergy(1500, 20), 300000);
});

test('Catches discharge treated as free: a complete storage round trip yields less than battery input', () => {
  const end = stepBraking(createState(80), { pressure: 0.5, dt: 0.5 });
  near(usableAfterDischarge(end.recoveredJ), end.recoveredJ * 0.9);
  assert.ok(usableAfterDischarge(end.recoveredJ) < end.recoveredJ);
});
