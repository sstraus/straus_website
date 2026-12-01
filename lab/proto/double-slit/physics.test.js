// Run with: node --test lab/proto/double-slit/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  electronWavelength, electronSpeedFraction, fringeSpacing, APPARATUS, intensity, quantileTable, sampleTable, measureVisibility,
  STAGING, marbleShadow,
} from './physics.js';

const both = { ratio: 4, open: [1, 1], coherence: 1 };
const oneSlit = { ratio: 4, open: [1, 0], coherence: 1 };
const whichWay = { ratio: 4, open: [1, 1], coherence: 0 };
const U_MAX = 3.6;

// Seeded generator so a failing run can be reproduced.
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

function histogram(mode, n, bins, seed, uMax = U_MAX) {
  const table = quantileTable((u) => intensity(u, mode), uMax);
  const next = random(seed);
  const counts = new Float64Array(bins);
  for (let i = 0; i < n; i++) {
    const u = sampleTable(table, next());
    counts[Math.min(bins - 1, Math.floor(((u + uMax) / (2 * uMax)) * bins))]++;
  }
  return counts;
}

/** Trapezoid integral of f on [a, b]. */
function integrate(f, a, b, steps = 20000) {
  const h = (b - a) / steps;
  let sum = 0.5 * (f(a) + f(b));
  for (let i = 1; i < steps; i++) sum += f(a + i * h);
  return sum * h;
}

// The page's staging: each slit's pattern sits behind its own slit, `offset` fringes from the middle.
const staged = { ratio: STAGING.ratio, offset: STAGING.offset, open: [1, 1] };
const STAGED_U_MAX = STAGING.offset + STAGING.ratio;

test('50 kV wavelength includes the relativistic correction (catches the classical formula, 5.48 pm)', () => {
  assert.ok(Math.abs(electronWavelength(50e3) * 1e12 - 5.355) < 0.005);
});

test('50 kV electrons move at 41% of light speed (catches the classical formula, 44%)', () => {
  assert.ok(Math.abs(electronSpeedFraction(50e3) - 0.4127) < 0.001);
});

test('fringe spacing is λL/d (catches dividing by the slit width instead of the separation)', () => {
  const expected = (electronWavelength(50e3) * 0.35) / 2e-6;
  assert.equal(fringeSpacing(APPARATUS), expected);
  assert.ok(Math.abs(expected * 1e6 - 0.937) < 0.002);
});

test('two coherent slits: bright at integer orders, dark at half orders (catches cos instead of cos²)', () => {
  assert.equal(intensity(0, both), 4);
  assert.ok(intensity(0.5, both) < 1e-12);
  assert.ok(intensity(1, both) > 3);
});

test('slit width sets the envelope zero at u = d/a (catches a missing or inverted envelope)', () => {
  assert.ok(intensity(4, both) < 1e-12);
  assert.ok(intensity(4, oneSlit) < 1e-12);
});

test('one slit or a which-way detector has no dark fringe near the centre (catches coherence ignored)', () => {
  assert.ok(intensity(0.5, oneSlit) > 0.9 * intensity(0, oneSlit));
  assert.ok(Math.abs(intensity(0.5, whichWay) - 2 * intensity(0.5, oneSlit)) < 1e-12);
});

test('quantile table is monotonic and spans the range (catches an unsorted inverse CDF)', () => {
  const table = quantileTable((u) => intensity(u, both), U_MAX);
  for (let i = 1; i < table.length; i++) assert.ok(table[i] >= table[i - 1]);
  assert.ok(Math.abs(table[0] + U_MAX) < 1e-3);
  assert.ok(Math.abs(table[table.length - 1] - U_MAX) < 1e-3);
});

test('sampled hits follow |ψ|² within statistical error (catches a biased sampler)', () => {
  const n = 200000;
  const bins = 72;
  const counts = histogram(both, n, bins, 7);
  const width = (2 * U_MAX) / bins;
  // Expected counts per bin from direct numerical integration of the intensity.
  const expected = new Float64Array(bins);
  let total = 0;
  for (let i = 0; i < bins; i++) {
    for (let k = 0; k < 50; k++) expected[i] += intensity(-U_MAX + (i + (k + 0.5) / 50) * width, both);
    total += expected[i];
  }
  let chi2 = 0;
  let dof = 0;
  for (let i = 0; i < bins; i++) {
    const e = (expected[i] / total) * n;
    if (e < 5) continue;
    chi2 += (counts[i] - e) ** 2 / e;
    dof++;
  }
  // Mean of chi² is dof, sd is sqrt(2 dof): 5 sd is far outside chance.
  assert.ok(chi2 < dof + 5 * Math.sqrt(2 * dof), `chi2 ${chi2.toFixed(1)} for ${dof} bins`);
});

test('measured visibility reads ~1 for fringes and ~0 without them (catches uncorrected window bias)', () => {
  assert.ok(measureVisibility(histogram(both, 100000, 128, 1), U_MAX, 4) > 0.95);
  assert.ok(measureVisibility(histogram(whichWay, 100000, 128, 2), U_MAX, 4) < 0.05);
  assert.ok(measureVisibility(histogram(oneSlit, 100000, 128, 3), U_MAX, 4) < 0.05);
});

test('visibility is withheld with too few hits (catches a noisy number shown as a result)', () => {
  assert.equal(measureVisibility(histogram(both, 20, 128, 4), U_MAX, 4), null);
});

test('with no offset the staged formula is the far-field one (catches the offset model breaking the tested case)', () => {
  for (const u of [-3.3, -1, -0.5, 0, 0.25, 1.7, 3.9]) {
    for (const mode of [both, oneSlit, whichWay]) {
      assert.ok(Math.abs(intensity(u, { ...mode, offset: 0 }) - intensity(u, mode)) < 1e-12);
    }
  }
});

test('one open slit lights the screen behind that slit (catches a missing or mirrored offset)', () => {
  const alone = { ...staged, open: [1, 0], coherence: 1 };
  let best = 0;
  for (let u = -STAGED_U_MAX; u <= STAGED_U_MAX; u += 0.01) if (intensity(u, alone) > intensity(best, alone)) best = u;
  assert.ok(Math.abs(best - STAGING.offset) < 0.02, `peak at ${best.toFixed(2)}`);
});

test('watching the slits moves no electrons between regions a fringe wide (catches a cross term that adds or removes hits)', () => {
  for (let centre = -4; centre <= 4; centre++) {
    const window = [centre - 0.5, centre + 0.5];
    const free = integrate((u) => intensity(u, { ...staged, coherence: 1 }), ...window);
    const watched = integrate((u) => intensity(u, { ...staged, coherence: 0 }), ...window);
    assert.ok(Math.abs(free - watched) < 0.1 * Math.max(watched, 0.05), `u ${centre}: ${free.toFixed(3)} vs ${watched.toFixed(3)}`);
  }
});

test('the staging tells the story (catches parameters with no middle stripe or no two bands)', () => {
  const free = (u) => intensity(u, { ...staged, coherence: 1 });
  const watched = (u) => intensity(u, { ...staged, coherence: 0 });
  let top = 0;
  let stripes = 0;
  const step = 0.005;
  for (let u = -STAGED_U_MAX; u <= STAGED_U_MAX; u += step) top = Math.max(top, free(u));
  for (let u = -STAGED_U_MAX + step; u < STAGED_U_MAX; u += step) {
    if (free(u) > free(u - step) && free(u) >= free(u + step) && free(u) > 0.1 * top) stripes++;
  }
  assert.ok(stripes >= 7, `${stripes} stripes`);
  assert.ok(free(0) > 0.4 * top, 'the middle, where no marble lands, is a bright stripe');
  assert.ok(watched(0) < 0.4 * watched(STAGING.offset), 'with the lamp, two bands with a dip between them');
});

test('visibility reads the staged stripes and their absence (catches the far-field envelope used with an offset)', () => {
  const free = histogram({ ...staged, coherence: 1 }, 100000, 160, 5, STAGED_U_MAX);
  const watched = histogram({ ...staged, coherence: 0 }, 100000, 160, 6, STAGED_U_MAX);
  assert.ok(measureVisibility(free, STAGED_U_MAX, STAGING.ratio, STAGING.offset) > 0.9);
  assert.ok(measureVisibility(watched, STAGED_U_MAX, STAGING.ratio, STAGING.offset) < 0.1);
});

test('marble bands are the straight-line shadow of each slit (catches bands that reach the middle stripe)', () => {
  const { ratio, offset } = STAGING;
  for (const u of [0, 0.25, -0.25, 1.2, -1.2, 3.8, -3.8]) assert.equal(marbleShadow(u, STAGING), 0, `u = ${u}`);
  for (const u of [offset, -offset, offset + 0.6, -offset - 0.6]) assert.equal(marbleShadow(u, STAGING), 1, `u = ${u}`);
  // Each band is as wide as a slit: the separation (2·offset orders) divided by d/a.
  const width = integrate((u) => marbleShadow(u, STAGING), -STAGED_U_MAX, STAGED_U_MAX);
  assert.ok(Math.abs(width - (2 * 2 * offset) / ratio) < 1e-3, `total width ${width}`);
});
