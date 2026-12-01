/**
 * The screenplay, free of three.js so node can test it. Three gestures:
 *
 *   1. Fire marbles: chrome marbles pass one slit or the other and make two bands.
 *   2. Fire electrons: single dots at random, faster and faster, until stripes
 *      appear, including the middle where marbles never land.
 *   3. Watch the slits: a lamp sees each electron's slit; the next run builds two bands.
 *
 * `state`: { phase: 'ready' | 'marbles' | 'electrons', marblesLanded, mode: 'both' | 'which',
 *   hits, running, visibility (null or 0..1), switched: null | 'on' | 'off' }.
 */

/** Hits needed before the stripe contrast counts as a result: below this it is noise. */
export const STRIPES_MIN_HITS = 400;

/** A run pauses on each of these counts, as in Tonomura's film, and ends on the last. */
export const MILESTONES = [10, 100, 3000, 70000];
export const LAST = MILESTONES[MILESTONES.length - 1];
/** Seconds a run holds on a milestone, so the picture can be seen. */
export const HOLD = 1.4;

const START_RATE = 2.5; // electrons per second for the first dots: one at a time
const GROWTH = 0.9; // then the rate is proportional to the count: it doubles about every 0.8 s
const MAX_RATE = 12000;

/** Electrons per second while a run builds up. */
export function runRate(hits) {
  return Math.min(MAX_RATE, Math.max(START_RATE, hits * GROWTH));
}

/** How many of `wanted` new electrons may leave the gun now: never past the next milestone. */
export function allowance(fired, wanted) {
  const stop = MILESTONES.find((m) => m > fired) ?? fired;
  return Math.max(0, Math.min(wanted, stop - fired));
}

/** True once the stripes are plain to see; drives the tag and the lamp hint. */
export function stripesClear({ phase, mode, hits, visibility }) {
  return phase === 'electrons' && mode === 'both' && hits >= STRIPES_MIN_HITS && visibility !== null && visibility > 0.6;
}

/** Value of the "Stripes" tile. */
export function stripesTile({ phase, hits, visibility }) {
  if (phase !== 'electrons' || hits === 0) return '—';
  if (hits < STRIPES_MIN_HITS || visibility === null) return 'forming';
  if (visibility > 0.6) return 'clear';
  return visibility < 0.3 ? 'none' : 'faint';
}

/** The one live sentence. Short, plain words, one idea. */
export function sentence(state) {
  const { phase, marblesLanded, mode, hits, running, switched } = state;
  if (phase === 'ready') return 'First, marbles. Fire them at the two slits.';
  if (phase === 'marbles') return marblesLanded
    ? 'Two slits, two bands. Now try electrons.'
    : 'Each marble goes through one slit or the other.';
  if (switched === 'on') return 'A lamp now sees which slit each electron takes.';
  if (switched === 'off') return 'Lamp off. Nobody sees the path any more.';
  if (mode === 'which') {
    if (hits >= LAST) return 'Watching the slits turned the stripes into two bands.';
    if (hits >= MILESTONES[2] && stripesTile(state) === 'none') return 'Two bands, like the marbles. The stripes are gone.';
    return 'Each electron flashes at one slit. Watch the dots.';
  }
  if (hits >= LAST) return '70,000 dots made stripes. Now watch the slits.';
  if (!running && hits > 0) return 'Paused. Every dot stays where it landed.';
  if (hits === 0) return 'One electron at a time. Watch where each lands.';
  if (hits < MILESTONES[0]) return 'Each electron lands as one dot, at a random place.';
  if (hits < MILESTONES[1]) return 'Still no pattern. The dots look random.';
  if (stripesClear(state)) return 'Stripes! Dots pile up where marbles never land.';
  return 'Some places fill up. Some stay empty.';
}

/** Label and state of the controls. */
export function controls({ phase, marblesLanded, hits, running }) {
  let fire;
  if (phase === 'ready') fire = { label: 'Fire marbles', enabled: true };
  else if (phase === 'marbles') fire = marblesLanded ? { label: 'Fire electrons', enabled: true } : { label: 'Fire marbles', enabled: false };
  else if (hits >= LAST) fire = { label: 'Fire again', enabled: true };
  else fire = { label: running ? 'Pause' : 'Resume', enabled: true };
  return { fire, eye: phase === 'electrons', restart: phase !== 'ready' };
}

/** The control that should glow as the next step, or null. */
export function nextStep(state) {
  const { phase, marblesLanded, mode, hits } = state;
  if (phase === 'ready') return 'fire';
  if (phase === 'marbles') return marblesLanded ? 'fire' : null;
  if (hits >= LAST) return mode === 'both' ? 'eye' : 'restart';
  return null;
}
