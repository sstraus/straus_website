import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANES, ITEMS, PHASES, SCHOOL_THREAD, SURPRISES, CIRCA, START, NOW } from './data.js';
import { lanesVisited } from './timeline.js';

const byId = new Map(ITEMS.map((it) => [it.id, it]));

// Catches: a duplicated id, so a tap opens the wrong card, or a typo in a lane id that hides an item.
test('every item has a unique id, a known lane, sane years and copy', () => {
  assert.equal(byId.size, ITEMS.length);
  const laneIds = new Set(LANES.map((l) => l.id));
  for (const it of ITEMS) {
    assert.ok(laneIds.has(it.lane), `${it.id}: lane ${it.lane}`);
    assert.ok(Number.isInteger(it.from) && Number.isInteger(it.to), it.id);
    assert.ok(it.from >= START && it.to <= NOW && it.from <= it.to, `${it.id}: ${it.from}..${it.to}`);
    assert.ok(it.from !== 0 && it.to !== 0, `${it.id}: there is no year 0`);
    assert.ok(it.text.length > 20 && it.text.length <= 240, `${it.id}: text length ${it.text.length}`);
    assert.ok(it.wiki && !it.wiki.includes('_'), `${it.id}: wiki title`);
    assert.ok(!/—/.test(it.text + it.name), `${it.id}: em dash`);
  }
});

// Catches: a phase key or a school-thread id that no longer exists after an edit.
test('phases and the school thread point to real items', () => {
  for (const p of PHASES) {
    assert.ok(p.from < p.to, p.id);
    for (const k of p.keys) assert.ok(byId.has(k), `${p.id}: ${k}`);
    // The live box holds three lines on a phone.
    assert.ok(p.thesis.length <= 120, `${p.id}: thesis is ${p.thesis.length} chars`);
  }
  for (const id of SCHOOL_THREAD) assert.ok(byId.has(id), id);
  for (const id of CIRCA) assert.ok(byId.has(id), id);
});

// Catches: phases that leave a gap or overlap, so some years belong to no phase or to two.
test('phases tile the whole timeline in order', () => {
  assert.equal(PHASES[0].from, START);
  assert.equal(PHASES.at(-1).to, NOW);
  for (let i = 1; i < PHASES.length; i++) {
    assert.ok(PHASES[i].from <= PHASES[i - 1].to, `${PHASES[i].id} leaves a gap`);
  }
});

// Catches: a thread out of chronological order, which would draw a line going back in time.
test('the school thread runs forward in time and skips most of the world', () => {
  for (let i = 1; i < SCHOOL_THREAD.length; i++) {
    assert.ok(byId.get(SCHOOL_THREAD[i]).from >= byId.get(SCHOOL_THREAD[i - 1]).from, SCHOOL_THREAD[i]);
  }
  assert.ok(lanesVisited(SCHOOL_THREAD, byId).length <= LANES.length / 2);
});

// Catches: a "did you know" claim that a data correction made false.
test('every surprise holds against the data', () => {
  const y = (id) => byId.get(id).from;
  for (const s of SURPRISES) {
    for (const id of s.ids) assert.ok(byId.has(id), id);
    assert.ok(s.holds(y), s.text);
  }
});
