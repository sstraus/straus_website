import test from 'node:test';
import assert from 'node:assert/strict';
import { attenuate, larmorMHz, relaxation, makePhantom, radon, reconstruct, normalizedError } from './physics.js';

test('Beer-Lambert catches linear rather than exponential attenuation', () => {
  assert.ok(Math.abs(attenuate(100, 2, 0.5) - 100 / Math.E) < 1e-10);
  assert.ok(attenuate(100, 4, 0.5) < attenuate(100, 2, 0.5));
});
test('Larmor catches using hertz instead of megahertz or ignoring field strength', () => {
  assert.equal(larmorMHz(1.5), 63.87);
  assert.equal(larmorMHz(3), 127.74);
});
test('Relaxation catches T1 recovery being confused with T2 decay', () => {
  assert.equal(relaxation(0, 1, 0.1).longitudinal, 0);
  assert.equal(relaxation(0, 1, 0.1).transverse, 1);
  assert.ok(relaxation(1, 1, 0.1).longitudinal > 0.6);
  assert.ok(relaxation(1, 1, 0.1).transverse < 0.001);
});
test('Radon catches treating projection shadows as identical at every angle', () => {
  const n = 32, phantom = makePhantom(n);
  const [a, b] = radon(phantom, n, [0, Math.PI / 2]);
  assert.ok(a.some((v, i) => Math.abs(v - b[i]) > 0.02));
  assert.ok(a.every(Number.isFinite));
});
test('Filtered back projection catches reconstructions that do not improve with more angles', () => {
  const n = 32, phantom = makePhantom(n);
  const angles = Array.from({ length: 96 }, (_, i) => i * 2 * Math.PI / 96);
  const projections = radon(phantom, n, angles);
  const few = reconstruct(projections.slice(0, 8), angles.slice(0, 8), n);
  const many = reconstruct(projections, angles, n);
  assert.ok(normalizedError(many, phantom) < normalizedError(few, phantom));
});

test('K-space decoding catches lost spatial position and phase sign', async () => {
  const { encodeKSpace, addKSpaceLine } = await import('./physics.js');
  const n = 8, source = new Float32Array(n * n);
  source[2 * n + 5] = 1;
  const encoded = encodeKSpace(source, n), decoded = new Float32Array(n * n);
  for (let ky = 0; ky < n; ky++) addKSpaceLine(decoded, encoded, n, ky);
  assert.ok(Math.abs(decoded[2 * n + 5] - 1) < 1e-5);
  assert.ok(Math.abs(decoded[5 * n + 2]) < 1e-5);
});
