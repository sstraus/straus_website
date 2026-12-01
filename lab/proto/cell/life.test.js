// Run with: node --test lab/proto/cell/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAPTERS, INFECTION_START, DEATH_START, ATP_PER_SECOND,
  chapterAt, chapterStart, hoursAt, mitosis, state, ageLabel, modeScrub, modeClock, modeState,
} from './life.js';

const scrub = (n = 400) => Array.from({ length: n + 1 }, (_, i) => i / n);
const at = (hours) => {
  // The scrub position of a real hour, found by bisection on the monotone map.
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (hoursAt(mid) < hours) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
};

test('the chapters cover the whole scrub exactly once (catches a gap that freezes the story)', () => {
  const total = CHAPTERS.reduce((sum, c) => sum + c.share, 0);
  assert.ok(Math.abs(total - 1) < 1e-9, `shares sum to ${total}`);
  assert.equal(chapterAt(0).chapter.id, 'birth');
  assert.equal(chapterAt(1).chapter.id, 'death');
  for (const c of CHAPTERS) {
    const start = chapterStart(c.id);
    assert.equal(chapterAt(start + c.share / 2).chapter.id, c.id, c.id);
    assert.ok(Math.abs(hoursAt(start) - c.from) < 1e-6, `${c.id} starts at ${hoursAt(start)} h, not ${c.from} h`);
  }
});

test('the clock only moves forward as you scrub forward (catches a chapter mapped backwards)', () => {
  let previous = -1;
  for (const t of scrub()) {
    const hours = hoursAt(t);
    assert.ok(hours >= previous, `t=${t} went back from ${previous} to ${hours}`);
    previous = hours;
  }
});

test('scrubbing is a pure function of the position (catches state kept between frames)', () => {
  const before = state(0.35);
  state(0.95); // walk to the end of the life
  const after = state(0.35);
  assert.deepEqual(after, before);
});

test('mitosis finishes inside the birth chapter (catches chromosomes still moving during the working life)', () => {
  const stages = scrub(200).map((t) => mitosis(hoursAt(t)));
  assert.ok(stages.some((m) => m.stage === 'metaphase'));
  assert.ok(stages.some((m) => m.stage === 'anaphase'));
  assert.ok(mitosis(1).split, 'the cell has not split when the birth chapter ends');
  assert.equal(mitosis(50).stage, 'interphase');
  // The furrow never reopens.
  let furrow = -1;
  for (const t of scrub(200)) {
    const m = mitosis(hoursAt(t));
    assert.ok(m.furrow >= furrow - 1e-9, `the furrow reopened at t=${t}`);
    furrow = m.furrow;
  }
});

test('nothing leaves the cell during the eclipse (catches virus released the moment it gets in)', () => {
  for (let h = 0.1; h < 6; h += 0.25) {
    const s = state(at(INFECTION_START + h));
    assert.equal(s.virionsReleased, 0, `${s.virionsReleased} released ${h} h after the virus arrived`);
  }
  const late = state(at(INFECTION_START + 9));
  assert.ok(late.virionsReleased > 0, 'nothing ever leaves the cell');
});

test('the count inside never exceeds what was assembled (catches particles counted twice)', () => {
  for (const t of scrub()) {
    const s = state(t);
    assert.ok(s.virionsInside + s.virionsReleased <= s.virionsAssembled + 1, `t=${t}: ${s.virionsInside}+${s.virionsReleased} > ${s.virionsAssembled}`);
  }
});

test('the tidy death stops the production line (catches a corpse that keeps making virus)', () => {
  const stop = state(at(DEATH_START + 1.3));
  const end = state(1);
  assert.ok(end.virionsAssembled <= stop.virionsAssembled + 1, `assembly went on: ${stop.virionsAssembled} → ${end.virionsAssembled}`);
  assert.ok(end.virionsReleased <= stop.virionsReleased + 1, `release went on: ${stop.virionsReleased} → ${end.virionsReleased}`);
  assert.ok(end.virionsInside > 0, 'the tidy death should keep the particles it had inside');
});

test('a burst cell spills everything it had assembled (catches necrosis that loses the count)', () => {
  const tidy = state(1, { necrosis: false });
  const burst = state(1, { necrosis: true });
  assert.equal(burst.virionsInside, 0, 'a burst cell still holds particles');
  assert.ok(burst.virionsReleased > tidy.virionsReleased, `burst released ${burst.virionsReleased}, tidy ${tidy.virionsReleased}`);
  assert.ok(Math.abs(burst.virionsReleased - burst.virionsAssembled) <= 1, 'the spill does not add up to what was assembled');
});

test('the virus holds the alarm down (catches an alarm that reaches full strength anyway)', () => {
  const peak = Math.max(...scrub().map((t) => state(t).interferon));
  assert.ok(peak > 0.2, `the alarm never rises: peak ${peak}`);
  assert.ok(peak < 0.6, `the alarm reached ${peak}: the virus is not blocking it`);
  assert.equal(state(at(INFECTION_START - 1)).interferon, 0, 'the alarm sounds before the infection');
});

test('the neighbours are warned after the alarm, never before (catches a shield with no cause)', () => {
  for (const t of scrub()) {
    const s = state(t);
    assert.ok(s.shielded <= s.interferon + 1e-6, `t=${t}: shielded ${s.shielded} > alarm ${s.interferon}`);
  }
  assert.ok(state(at(DEATH_START)).shielded > 0.1, 'the neighbours never switch on');
});

test('a dying cell stops paying its energy bill (catches full power in a cell being taken apart)', () => {
  assert.ok(Math.abs(state(0.35).atp - ATP_PER_SECOND) < ATP_PER_SECOND * 0.05);
  assert.ok(state(1).atp < ATP_PER_SECOND * 0.1, `${state(1).atp} ATP/s at the end`);
  assert.equal(state(1).alive, false);
  assert.equal(state(0.35).alive, true);
});

test('the age reads in the unit a human would use (catches 4320.0 h printed as an age)', () => {
  assert.equal(ageLabel(0.5), '30 min');
  assert.equal(ageLabel(6), '6.0 h');
  assert.equal(ageLabel(4320), '180 days');
});

// ---------- the three modes of the bench: Cell, Divide, Virus attack ----------

const clocks = (n = 200) => Array.from({ length: n + 1 }, (_, i) => i / n);

test('Divide runs the whole division and never leaks into the working life (catches a run that ends mid-furrow or reads the life beats)', () => {
  assert.equal(modeState('divide', 0).mitosis.condensed, 0, 'Divide does not start before the DNA packs');
  assert.equal(modeState('divide', 0).mitosis.split, false);
  const end = modeState('divide', 1);
  assert.equal(end.mitosis.split, true, 'Divide ends before the two cells are apart');
  for (const c of clocks()) assert.equal(modeState('divide', c).chapter, 'birth', `clock ${c} is in ${modeState('divide', c).chapter}`);
});

test('Virus attack starts at the moment of infection and ends with the death (catches a run that starts inside the eclipse or stops early)', () => {
  const first = modeState('virus', 0);
  assert.equal(first.infected, false, 'the virus is already inside at the start');
  assert.ok(Math.abs(first.hours - INFECTION_START) < 1e-6, `starts at ${first.hours} h`);
  assert.deepEqual(modeState('virus', 1), state(1));
  const chapters = new Set(clocks().map((c) => modeState('virus', c).chapter));
  assert.deepEqual([...chapters], ['infection', 'defence', 'death']);
  assert.equal(modeState('virus', 1, { necrosis: true }).virionsInside, 0, 'the burst toggle does not reach the model');
});

test('Cell is one working moment that the clock cannot move (catches a Cell view that drifts into the infection)', () => {
  const s = modeState('cell', 0);
  assert.equal(s.chapter, 'life');
  assert.equal(s.infected, false);
  assert.equal(s.mitosis.split, true);
  assert.equal(s.alive, true);
  assert.equal(s.atp, ATP_PER_SECOND);
  for (const c of [0.3, 1, 7]) assert.deepEqual(modeState('cell', c), s);
});

test('each simulation clock maps forwards and back onto its own range (catches a slider that jumps when it is grabbed)', () => {
  for (const mode of ['divide', 'virus']) {
    let previous = -1;
    for (const c of clocks()) {
      const t = modeScrub(mode, c);
      assert.ok(t > previous, `${mode}: clock ${c} went back to t=${t}`);
      previous = t;
      assert.ok(Math.abs(modeClock(mode, t) - c) < 1e-9, `${mode}: clock ${c} → t ${t} → ${modeClock(mode, t)}`);
    }
  }
});

test('a clock past either end stays inside its own mode (catches a slider overshoot that scrubs into another story)', () => {
  assert.equal(modeScrub('divide', 1.4), modeScrub('divide', 1));
  assert.equal(modeScrub('virus', -0.3), modeScrub('virus', 0));
  assert.equal(modeClock('divide', 0.9), 1, 'a scrub position past the division reads as the end of Divide');
  assert.equal(modeClock('virus', 0.05), 0, 'a scrub position before the infection reads as the start of Virus attack');
});
