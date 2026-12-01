import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatYear, formatRange, yearsAgo, zoomAt, panBy, clampView, packRows, sliceSentence,
  meanwhile, cursorYear, ticks,
} from './timeline.js';

const limits = { min: -10500, max: 2100, minSpan: 20 };
const lanes = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
const span = (id, lane, from, to) => ({ id, lane, kind: 'span', name: id, from, to });
const event = (id, lane, y) => ({ id, lane, kind: 'event', name: id, from: y, to: y });

// Catches: BC years printed as negative numbers, or "AD" missing on early AD years.
test('years read as BC and AD', () => {
  assert.equal(formatYear(-10000), '10,000 BC');
  assert.equal(formatYear(105), 'AD 105');
  assert.equal(formatYear(1492), '1492');
});

// Catches: a range that crosses the era boundary printed as "-100 – 350".
test('a range across the era boundary names both eras', () => {
  assert.equal(formatRange(span('k', 'a', -100, 350), { now: 2026 }), '100 BC – AD 350');
  assert.equal(formatRange(span('i', 'a', -3300, -1300), { now: 2026 }), 'c. 3300 – 1300 BC');
  assert.equal(formatRange(span('u', 'a', 1776, 2026), { now: 2026 }), '1776 – today');
});

// Catches: counting a year 0 that never existed (off by one for every BC date).
test('years ago skips the missing year 0', () => {
  assert.equal(yearsAgo(-1, 1), 1);
  assert.equal(yearsAgo(-30, 1969), 1998);
});

// Catches: zoom that drifts the point under the finger, which makes pinch feel slippery.
test('zoom keeps the anchor year at the same screen fraction', () => {
  const v = { start: -4000, end: 0 };
  const z = zoomAt(v, 4, -1000, limits);
  assert.ok(Math.abs((-1000 - z.start) / (z.end - z.start) - 0.75) < 1e-9);
  assert.ok(Math.abs(z.end - z.start - 1000) < 1e-9);
});

// Catches: zooming or panning out past the edges, so the map can be lost or inverted.
test('the window never leaves the limits or shrinks below the minimum span', () => {
  const out = zoomAt({ start: -10500, end: 2100 }, 0.1, 0, limits);
  assert.deepEqual(out, { start: -10500, end: 2100 });
  const deep = zoomAt({ start: 0, end: 100 }, 1000, 50, limits);
  assert.equal(deep.end - deep.start, 20);
  const p = panBy({ start: 1900, end: 2050 }, 500, limits);
  assert.equal(p.end, 2100);
  assert.equal(p.end - p.start, 150);
  assert.deepEqual(clampView({ start: -20000, end: -19000 }, limits), { start: -10500, end: -9500 });
});

// Catches: overlapping polities drawn on the same row, on top of each other.
test('overlapping spans in a lane get different rows, and a free row is reused', () => {
  const { rowsOf, rowCount } = packRows([
    span('x', 'a', 0, 100), span('y', 'a', 50, 150), span('z', 'a', 100, 200), span('w', 'b', 50, 60),
  ]);
  assert.notEqual(rowsOf.get('x'), rowsOf.get('y'));
  assert.equal(rowsOf.get('z'), rowsOf.get('x'));
  assert.equal(rowCount.get('a'), 2);
  assert.equal(rowsOf.get('w'), 0);
});

// Catches: the "at the same moment" sentence picking a long background span over the
// polity that actually rules there, or listing two spans of the same lane.
test('the slice sentence names one specific polity per lane', () => {
  const items = [span('Old', 'a', -5000, 2000), span('Rome', 'a', -27, 476), span('Han', 'b', -202, 220)];
  assert.equal(sliceSentence(items, lanes, 100), 'In AD 100, all at once: Rome and Han.');
  assert.equal(sliceSentence(items, lanes, -6000), 'In 6000 BC, no state on this map exists yet.');
});

// Catches: "meanwhile" that lists the item's own lane, or misses a span that covers it.
test('meanwhile looks only at the other lanes and finds what covers the moment', () => {
  const items = [
    event('e', 'a', 1000), span('same', 'a', 900, 1100), span('cover', 'b', 500, 1500),
    event('near', 'c', 1030), event('far', 'c', 1400),
  ];
  const m = meanwhile(items[0], items, lanes);
  assert.deepEqual(m.map((g) => g.lane.id), ['b', 'c']);
  assert.deepEqual(m[0].items.map((i) => i.id), ['cover']);
  assert.deepEqual(m[1].items.map((i) => i.id), ['near']);
});

// Catches: a cursor at the era boundary showing the non-existent "AD 0".
test('the cursor never shows year 0', () => {
  assert.notEqual(cursorYear({ start: -2000, end: 2000 }, 400), 0);
  assert.notEqual(cursorYear({ start: -2, end: 2 }, 400), 0);
});

// Catches: tick labels crammed together on a phone, or none at all after a deep zoom.
test('ticks are round and spaced for the width', () => {
  const { step, years } = ticks({ start: -10000, end: 2000 }, 390, 72);
  assert.ok(step * (390 / 12000) >= 72);
  assert.ok(years.length >= 3);
  assert.ok(ticks({ start: 1914, end: 1945 }, 390, 72).years.length >= 3);
});
