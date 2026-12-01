// Run with: node --test lab/proto/double-slit/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { intensity, quantileTable, sampleTable, STAGING } from './physics.js';
import { SCREEN, U_MAX, SPREAD } from './layout.js';
import { runRate, LAST } from './story.js';
import { MAP_WIDTH, glow, dotProfile, dotSize, flashSize, FLASH_DECAY } from './phosphor.js';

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

// The CPU twin of the GPU deposit: every hit adds one dot of the current size to the density map.
const W = MAP_WIDTH;
const H = Math.round((W * SCREEN.halfHeight) / SCREEN.halfWidth);
const TEXEL = (2 * SCREEN.halfWidth) / W;
function screenAfter(milestones, seed) {
  const table = quantileTable((u) => intensity(u, { ...STAGING, open: [1, 1], coherence: 1 }), U_MAX);
  const rnd = random(seed);
  const map = new Float32Array(W * H);
  const shots = {};
  let hits = 0;
  for (const target of milestones) {
    while (hits < target) {
      hits++;
      const x = (sampleTable(table, rnd()) * SCREEN.halfWidth) / U_MAX;
      const y = (rnd() * 2 - 1) * SPREAD;
      const cx = (x + SCREEN.halfWidth) / TEXEL;
      const cy = (y + SCREEN.halfHeight) / TEXEL;
      const r = dotSize(hits) / 2 / TEXEL;
      for (let j = Math.floor(cy - r); j <= Math.ceil(cy + r); j++) {
        for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) {
          if (i >= 0 && j >= 0 && i < W && j < H) map[j * W + i] += dotProfile(Math.hypot(i + 0.5 - cx, j + 0.5 - cy) / r);
        }
      }
    }
    shots[target] = map.map(glow);
  }
  return shots;
}

// What the eye sees at fringe order u: the mean glow of a thin column band across the beam.
function seen(image, u, halfWidthOrders = 0.06) {
  const column = (x) => Math.round((x + SCREEN.halfWidth) / TEXEL);
  const from = column(((u - halfWidthOrders) * SCREEN.halfWidth) / U_MAX);
  const to = column(((u + halfWidthOrders) * SCREEN.halfWidth) / U_MAX);
  let sum = 0;
  let n = 0;
  for (let j = Math.round(H * 0.2); j < Math.round(H * 0.8); j++) {
    for (let i = from; i <= to; i++, n++) sum += image[j * W + i];
  }
  return sum / n;
}

// Bright and dark fringes of the pattern inside the beam (|u| ≤ 3.5), found on |ψ|² itself.
const pattern = (u) => intensity(u, { ...STAGING, open: [1, 1], coherence: 1 });
const BRIGHT = [];
const DARK = [];
for (let u = -3.5; u <= 3.5; u += 0.01) {
  const [left, here, right] = [pattern(u - 0.01), pattern(u), pattern(u + 0.01)];
  if (here > left && here > right) BRIGHT.push(u);
  if (here < left && here < right) DARK.push(u);
}
const shots = screenAfter([3000, LAST], 11);

// A stripe is a dark fringe that |ψ|² makes at least 20% darker than its brighter neighbour's dimmer side.
// Near u = ±1 the two envelopes cross and the extrema are a flat shoulder, not a stripe.
const contrast = (i) => pattern(DARK[i]) / Math.min(pattern(BRIGHT[i]), pattern(BRIGHT[i + 1]));
const STRIPES = DARK.map((u, i) => i).filter((i) => contrast(i) < 0.8);

test('the beam holds 9 bright fringes and 6 dark stripes between them (catches a test that compares the wrong places)', () => {
  assert.equal(BRIGHT.length, 9, `bright at ${BRIGHT.map((u) => u.toFixed(2))}`);
  DARK.forEach((u, i) => assert.ok(BRIGHT[i] < u && u < BRIGHT[i + 1]));
  assert.equal(STRIPES.length, 6, `stripes at ${STRIPES.map((i) => DARK[i].toFixed(2))}`);
});

test('after 70,000 hits the screen is not a uniform field (catches dots that add up to saturation)', () => {
  const image = shots[LAST];
  const brightest = Math.max(...BRIGHT.map((u) => seen(image, u)));
  assert.ok(brightest < 0.85, `brightest fringe glows ${brightest.toFixed(3)}: saturated`);
  assert.ok(brightest > 0.35, `brightest fringe glows only ${brightest.toFixed(3)}: too dim to read`);
});

test('after 70,000 hits every dark fringe is darker than its bright neighbours, as |ψ|² says (catches washed-out stripes)', () => {
  const image = shots[LAST];
  for (const i of STRIPES) {
    const u = DARK[i];
    const neighbours = Math.min(seen(image, BRIGHT[i]), seen(image, BRIGHT[i + 1]));
    const expected = contrast(i);
    const shown = seen(image, u) / neighbours;
    // The screen may compress the contrast of |ψ|² a little, never lose it.
    assert.ok(shown < Math.min(0.9, expected + 0.2), `u ${u}: dark/bright ${shown.toFixed(2)}, |ψ|² ${expected.toFixed(2)}`);
  }
});

test('after 3,000 hits the stripes already show on the screen (catches stripes that only the histogram can see)', () => {
  const image = shots[3000];
  const mean = (list) => list.reduce((a, u) => a + seen(image, u), 0) / list.length;
  const dark = mean(STRIPES.map((i) => DARK[i]));
  const bright = mean(STRIPES.flatMap((i) => [BRIGHT[i], BRIGHT[i + 1]]));
  assert.ok(dark / bright < 0.6, `dark/bright ${(dark / bright).toFixed(2)}`);
});

test('one dot is bright at its core and dots shrink as they pile up (catches first dots too faint to see)', () => {
  assert.ok(glow(dotProfile(0)) > 0.9);
  assert.equal(glow(0), 0);
  for (let hits = 1; hits < LAST; hits *= 3) assert.ok(dotSize(hits * 3) <= dotSize(hits));
  assert.ok(dotSize(1) > 2 * dotSize(LAST));
});

test('live flashes never carpet the screen, even at the top rate (catches a green haze while the counter races)', () => {
  // Share of the unit sprite square a flash lights, weighted by its profile.
  let profileArea = 0;
  const steps = 200;
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < steps; i++) profileArea += dotProfile(2 * Math.hypot((i + 0.5) / steps - 0.5, (j + 0.5) / steps - 0.5));
  }
  profileArea /= steps * steps;
  const screenArea = 2 * SCREEN.halfWidth * 2 * SPREAD;
  const lifetime = Math.log(10) / FLASH_DECAY; // above a tenth of the peak
  for (const hits of [10, 100, 1000, 3000, 20000, LAST]) {
    const live = runRate(hits) * lifetime;
    const cover = (live * flashSize(hits) ** 2 * profileArea) / screenArea;
    assert.ok(cover < 0.03, `${hits} hits: live flashes light ${(cover * 100).toFixed(1)}% of the screen`);
  }
});
