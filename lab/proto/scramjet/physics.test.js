import test from 'node:test';
import assert from 'node:assert/strict';
import { atmosphere, speedOfSound, stagnationTemperature, shockAngle, normalShock, engineState } from './physics.js';

const near = (actual, expected, tolerance) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);

test('ISA tropopause temperature and pressure do not keep sea-level lapse rate', () => {
  const air = atmosphere(11000);
  near(air.temperature, 216.65, 0.01);
  near(air.pressure, 22632, 25);
  near(air.density, 0.364, 0.002);
});
test('speed of sound uses ambient temperature rather than Mach or altitude alone', () => {
  near(speedOfSound(288.15), 340.3, 0.2);
  near(speedOfSound(216.65), 295.1, 0.2);
});
test('Mach 6 stagnation temperature includes the quadratic compression term', () => {
  near(stagnationTemperature(216.65, 6), 1776.53, 0.1);
});
test('weak oblique shock solves theta beta Mach relation rather than Mach angle', () => {
  const beta = shockAngle(2, 10 * Math.PI / 180);
  near(beta * 180 / Math.PI, 39.31, 0.15);
});
test('detached shock is reported when turn angle exceeds attached-shock limit', () => {
  assert.equal(shockAngle(2, 30 * Math.PI / 180), null);
  assert.equal(shockAngle(1, 10 * Math.PI / 180), null);
});
test('normal shock makes downstream air subsonic and heats static flow', () => {
  const result = normalShock(2);
  near(result.downstreamMach, 0.57735, 0.001);
  near(result.pressureRatio, 4.5, 0.001);
  near(result.temperatureRatio, 1.6875, 0.001);
});
test('scramjet cannot light at low Mach while rocket still works in vacuum', () => {
  assert.equal(engineState(3, 25000).scramjet.lit, false);
  assert.equal(engineState(6, 25000).scramjet.lit, true);
  assert.equal(engineState(0, 80000).rocket.isp > 0, true);
});
test('scramjet ISP stays in indicative range and rocket ISP remains lower', () => {
  const state = engineState(8, 30000);
  assert.ok(state.scramjet.isp >= 1000 && state.scramjet.isp <= 3000);
  assert.ok(state.rocket.isp >= 280 && state.rocket.isp <= 340);
});
