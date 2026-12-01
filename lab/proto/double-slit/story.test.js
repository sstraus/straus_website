// Run with: node --test lab/proto/double-slit/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sentence, stripesClear, stripesTile, nextStep, controls, runRate, allowance, STRIPES_MIN_HITS, MILESTONES, LAST, HOLD,
} from './story.js';

// Every combination the page can reach, so no branch of the screenplay escapes the checks.
function* states() {
  for (const phase of ['ready', 'marbles', 'electrons']) {
    for (const mode of ['both', 'which']) {
      for (const hits of [0, 1, 9, 10, 99, 100, STRIPES_MIN_HITS - 1, STRIPES_MIN_HITS, 2999, 3000, 69999, LAST]) {
        for (const visibility of [null, 0.05, 0.45, 0.95]) {
          for (const switched of [null, 'on', 'off']) {
            for (const flag of [false, true]) {
              yield { phase, mode, hits, visibility, switched, running: flag, marblesLanded: flag };
            }
          }
        }
      }
    }
  }
}

const JARGON = /quantum|interfer|coheren|superposition|wave ?function|probabilit|diffract|fringe|which-way|de broglie|ψ|\|psi\|/i;

test('no live sentence uses physics jargon (catches the essay vocabulary leaking into the main UI)', () => {
  for (const state of states()) {
    const text = sentence(state);
    assert.ok(!JARGON.test(text), `${JSON.stringify(state)} → "${text}"`);
  }
});

test('every live sentence reads at a glance (catches a paragraph where one line belongs)', () => {
  for (const state of states()) {
    const text = sentence(state);
    assert.ok(text.length > 0 && text.length <= 72, `${text.length} chars: "${text}"`);
  }
});

test('only clear stripes claim that dots land where marbles never do (catches the claim made over noise or two bands)', () => {
  for (const state of states()) {
    if (/marbles never/i.test(sentence(state))) assert.ok(stripesClear(state), JSON.stringify(state));
  }
});

test('stripes never count as clear while the lamp watches the slits (catches the tag showing with the path known)', () => {
  const state = { phase: 'electrons', mode: 'which', hits: 50000, visibility: 0.95 };
  assert.equal(stripesClear(state), false);
  assert.equal(stripesClear({ ...state, mode: 'both' }), true);
});

test('a high contrast from a few hundred dots is not yet a result (catches noise showing the tag early)', () => {
  const early = { phase: 'electrons', mode: 'both', hits: STRIPES_MIN_HITS - 1, visibility: 0.95 };
  assert.equal(stripesClear(early), false);
  assert.equal(stripesTile(early), 'forming');
});

test('with the lamp on and enough dots the tile says the stripes are gone (catches a stale "clear")', () => {
  assert.equal(stripesTile({ phase: 'electrons', hits: 5000, visibility: 0.02 }), 'none');
});

test('the lamp is out of reach until electrons fly (catches watching marbles, which changes nothing)', () => {
  for (const phase of ['ready', 'marbles']) {
    assert.equal(controls({ phase, marblesLanded: true, hits: 0, running: false }).eye, false);
  }
  assert.equal(controls({ phase: 'electrons', marblesLanded: true, hits: 0, running: true }).eye, true);
});

test('the main button follows the three gestures (catches a label that offers the wrong next step)', () => {
  assert.deepEqual(controls({ phase: 'ready', hits: 0 }).fire, { label: 'Fire marbles', enabled: true });
  assert.equal(controls({ phase: 'marbles', marblesLanded: false, hits: 0 }).fire.enabled, false);
  assert.equal(controls({ phase: 'marbles', marblesLanded: true, hits: 0 }).fire.label, 'Fire electrons');
  assert.equal(controls({ phase: 'electrons', hits: 50, running: true }).fire.label, 'Pause');
  assert.equal(controls({ phase: 'electrons', hits: 50, running: false }).fire.label, 'Resume');
  assert.equal(controls({ phase: 'electrons', hits: LAST, running: false }).fire.label, 'Fire again');
  assert.equal(nextStep({ phase: 'electrons', mode: 'both', hits: LAST, visibility: 0.95 }), 'eye');
});

test('the first electrons arrive slowly enough to see one dot at a time (catches a run that starts as a spray)', () => {
  for (let hits = 0; hits < 3; hits++) assert.ok(runRate(hits) <= 3, `${runRate(hits)}/s at ${hits} dots`);
  assert.ok(runRate(LAST - 1) >= 5000, 'the end of the run must not crawl');
});

/** Plays a whole run at 60 frames per second with the same rules as the page. */
function play() {
  const dt = 1 / 60;
  let fired = 0;
  let time = 0;
  let holdUntil = 0;
  let debt = 0;
  const reached = [];
  while (fired < LAST && time < 120) {
    time += dt;
    if (time < holdUntil) continue;
    debt += runRate(fired) * dt;
    const n = allowance(fired, Math.floor(debt));
    debt -= Math.floor(debt);
    fired += n;
    if (MILESTONES.includes(fired) && reached.at(-1) !== fired) {
      reached.push(fired);
      holdUntil = time + HOLD;
    }
  }
  return { time, reached };
}

test('a run stops on every milestone and never jumps past one (catches 3,000 shown as 3,412)', () => {
  assert.deepEqual(play().reached, MILESTONES);
  assert.equal(allowance(95, 40), 5);
  assert.equal(allowance(LAST, 40), 0);
});

test('a whole run takes long enough to watch and short enough to wait for (catches a 2 s flash or a 2 min crawl)', () => {
  const { time } = play();
  assert.ok(time > 12 && time < 30, `${time.toFixed(1)} s`);
});
