/**
 * The life of one human airway club cell, as a pure timeline model: no three.js, so node can test it.
 *
 * The scrub position `t` runs 0..1 over the whole life. Time is compressed and not linear: every
 * chapter takes a fixed share of the scrub, while the real clock inside it runs from `from` to `to`
 * hours after the cell was born. `state(t)` returns everything the scene and the tiles need, in real
 * units, so the renderer never invents a number.
 *
 * Sources for the numbers are listed in the `?` essay of index.html. Where the literature gives a
 * wide range (the number of new virus particles a single cell makes, how long a killer T cell needs),
 * the model takes a value inside the published range and the essay says so.
 */

export const MITOSIS_HOURS = 1; // M phase of a human cell in culture, about 1 h (BNID 112260)
export const WORK_HOURS = 4320; // 180 days of work: club cells are replaced on a scale of months
const INFECTION_HOURS = 6; // binding to the first new particles leaving: the eclipse period
const DEFENCE_HOURS = 6;
const DEATH_HOURS = 2.5;

export const CHAPTERS = [
  { id: 'birth', title: 'Birth', from: 0, to: MITOSIS_HOURS, share: 0.2 },
  { id: 'life', title: 'Life', from: MITOSIS_HOURS, to: WORK_HOURS, share: 0.22 },
  { id: 'infection', title: 'Infection', from: WORK_HOURS, to: WORK_HOURS + INFECTION_HOURS, share: 0.2 },
  { id: 'defence', title: 'Defence', from: WORK_HOURS + INFECTION_HOURS, to: WORK_HOURS + INFECTION_HOURS + DEFENCE_HOURS, share: 0.2 },
  { id: 'death', title: 'Death', from: WORK_HOURS + INFECTION_HOURS + DEFENCE_HOURS, to: WORK_HOURS + INFECTION_HOURS + DEFENCE_HOURS + DEATH_HOURS, share: 0.18 },
];

export const INFECTION_START = WORK_HOURS;
export const DEATH_START = CHAPTERS[4].from;

// Virus: a single infected cell makes hundreds to a few thousand particles. Heldt et al. (2015)
// measured 1 to 970 plaque-forming units from single cells, and most particles never form a plaque,
// so the model builds up to 2000 particles and the essay keeps the spread honest.
const BURST = 2000;
const ASSEMBLY_MIDPOINT = 4.5; // h after the virus arrives: the middle of the growth curve
const ASSEMBLY_RATE = 1.1; // per hour
const RELEASE_START = 6; // h: nothing leaves the cell before the eclipse period is over
const RELEASE_RATE = 0.55; // per hour, of the particles ready inside

// The alarm. Interferon messenger RNA appears hours after the infection, and the viral NS1 protein
// blocks part of the pathway, so the alarm never reaches full strength in this cell.
const IFN_START = 2.5; // h after the virus arrives
const IFN_RATE = 0.7; // per hour
const NS1_BLOCK = 0.45; // fraction of the alarm that NS1 holds back
const IFN_SLOWS_VIRUS = 0.5; // how much a full alarm slows the assembly line

// Antiviral state of the neighbours, following the alarm with a lag.
const SHIELD_LAG = 1.2; // h

// Killer T cell. In living tissue a T cell needs tens of minutes, not seconds: contact, then the
// target breaks up 20 to 120 min later (Halle et al., Immunity 2016).
const DOCK_HOURS = 0.4; // h after the death chapter starts: the T cell is attached
const CASPASE_HOURS = 0.9; // h: the switch is thrown
const CASPASE_RISE = 0.35; // h: from the switch to full activity

export const ATP_PER_SECOND = 1e9; // a mammalian cell of about 3000 µm³ (BNID 111476)
export const MHC_SURFACE = 1e5; // class I molecules on a nucleated cell
const MHC_VIRAL_MAX = 600; // virus-derived peptides shown on the surface at the peak

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const logistic = (x) => 1 / (1 + Math.exp(-x));
/** A sigmoid that is exactly 0 before `start` and climbs to 1 with rate `k`. */
function ramp(hours, start, k) {
  if (hours <= start) return 0;
  const raw = logistic((hours - start) * k - 2.2) - logistic(-2.2);
  return clamp01(raw / (1 - logistic(-2.2)));
}

/** The chapter that owns the scrub position, with the position 0..1 inside it. */
export function chapterAt(t) {
  const x = clamp01(t);
  let start = 0;
  for (const chapter of CHAPTERS) {
    if (x < start + chapter.share || chapter === CHAPTERS[CHAPTERS.length - 1]) {
      return { chapter, local: clamp01((x - start) / chapter.share) };
    }
    start += chapter.share;
  }
  throw new Error('unreachable');
}

/** The scrub position where a chapter starts. */
export function chapterStart(id) {
  let start = 0;
  for (const chapter of CHAPTERS) {
    if (chapter.id === id) return start;
    start += chapter.share;
  }
  throw new Error(`no chapter ${id}`);
}

/** Real hours since the cell was born, for a scrub position. */
export function hoursAt(t) {
  const { chapter, local } = chapterAt(t);
  return chapter.from + (chapter.to - chapter.from) * local;
}

/**
 * Mitosis, from the real clock: the chromosomes condense and line up, the sisters are pulled apart,
 * then the ring of actin and myosin pinches the cell in two.
 * `separation` 0..1 drives the pull, `furrow` 0..1 closes the cleavage furrow.
 */
export function mitosis(hours) {
  const f = clamp01(hours / MITOSIS_HOURS);
  if (hours >= MITOSIS_HOURS) return { stage: 'interphase', condensed: 0, aligned: 0, separation: 1, furrow: 1, split: true };
  const span = (a, b) => clamp01((f - a) / (b - a));
  const stage = f < 0.3 ? 'prophase' : f < 0.45 ? 'metaphase' : f < 0.65 ? 'anaphase' : f < 0.82 ? 'telophase' : 'cytokinesis';
  return {
    stage,
    condensed: span(0, 0.28), // chromatin becomes visible chromosomes
    aligned: span(0.2, 0.45), // they line up on the spindle
    separation: span(0.45, 0.68), // the sisters travel to the poles
    furrow: span(0.66, 0.95), // the ring closes
    split: f >= 0.95,
  };
}

/**
 * The whole state at a scrub position.
 * `necrosis`: the "what if it did not" toggle of the death chapter. A tidy death keeps the virus
 * inside the apoptotic bodies; a burst cell spills everything it had assembled.
 */
export function state(t, { necrosis = false } = {}) {
  const hours = hoursAt(t);
  const { chapter } = chapterAt(t);
  const m = mitosis(hours);

  // ---- the alarm ----
  const infectionAge = hours - INFECTION_START;
  const interferon = infectionAge <= 0 ? 0 : ramp(infectionAge, IFN_START, IFN_RATE) * (1 - NS1_BLOCK);
  const shielded = infectionAge <= 0 ? 0 : ramp(infectionAge, IFN_START + SHIELD_LAG, IFN_RATE * 0.8) * (1 - NS1_BLOCK);

  // ---- the death programme ----
  const deathAge = hours - DEATH_START;
  const docked = deathAge >= DOCK_HOURS;
  const tCellApproach = clamp01(deathAge / DOCK_HOURS);
  const caspase = clamp01((deathAge - CASPASE_HOURS) / CASPASE_RISE);
  const blebbing = clamp01((caspase - 0.25) / 0.45);
  const fragmented = clamp01((deathAge - (CASPASE_HOURS + CASPASE_RISE + 0.5)) / 0.7);
  const integrity = necrosis ? 1 - clamp01((deathAge - CASPASE_HOURS) / 0.3) : 1 - fragmented * 0.85;

  // ---- the virus ----
  // Assembly follows a growth curve, slowed by the alarm, and stops when the caspases cut the cell
  // apart: the assembly line needs the cell to work.
  const slowdown = 1 - IFN_SLOWS_VIRUS * interferon;
  const assemblyTime = Math.min(infectionAge, virusStopHour() - INFECTION_START);
  const assembled = infectionAge <= 0 ? 0
    : BURST * slowdown * clamp01(logistic((assemblyTime - ASSEMBLY_MIDPOINT) * ASSEMBLY_RATE) - logistic(-ASSEMBLY_MIDPOINT * ASSEMBLY_RATE));
  // Released: the part of what was assembled that has had time to bud out, integrated as an
  // exponential approach once the eclipse is over. Nothing leaves after the cell is taken apart.
  const budTime = Math.max(0, Math.min(infectionAge, virusStopHour() - INFECTION_START) - RELEASE_START);
  const buddedFraction = 1 - Math.exp(-RELEASE_RATE * budTime);
  let released = assembled * buddedFraction;
  const inside = Math.max(0, assembled - released);
  // A cell that bursts spills what it still holds; a tidy death packs it away inside the bodies.
  const spilled = necrosis && integrity <= 0 ? inside : 0;
  released += spilled;

  const atp = infectionAge <= 0
    ? (hours < MITOSIS_HOURS ? ATP_PER_SECOND * 1.4 : ATP_PER_SECOND)
    : ATP_PER_SECOND * (1 + 0.35 * clamp01(infectionAge / 6)) * (1 - caspase * 0.95);

  const mhcViral = infectionAge <= 0 ? 0 : MHC_VIRAL_MAX * ramp(infectionAge, 3, 0.6);

  return {
    t: clamp01(t),
    hours,
    chapter: chapter.id,
    mitosis: m,
    infected: infectionAge > 0,
    infectionAge: Math.max(0, infectionAge),
    deathAge: Math.max(0, deathAge),
    // Particles bound to the outside and on their way in, before the eclipse hides them.
    arriving: infectionAge <= 0 ? 0 : clamp01(1 - infectionAge / 0.6),
    virionsInside: Math.round(spilled > 0 ? 0 : inside),
    virionsReleased: Math.round(released),
    virionsAssembled: Math.round(assembled),
    interferon,
    shielded,
    mhcViral: Math.round(mhcViral),
    tCell: { approach: tCellApproach, docked },
    caspase,
    blebbing,
    fragmented,
    integrity: clamp01(integrity),
    necrosis,
    atp: Math.max(0, atp),
    alive: caspase < 0.5 && integrity > 0.2,
  };
}

/** The hour after which the cell can no longer make or release virus: the caspases are up. */
function virusStopHour() {
  return DEATH_START + CASPASE_HOURS + CASPASE_RISE * 0.5;
}

/** Real time since birth, in the shortest honest unit. */
export function ageLabel(hours) {
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 72) return `${hours.toFixed(1)} h`;
  return `${Math.round(hours / 24)} days`;
}

// ---------- the three modes of the bench ----------
// The bench shows one cell. Two simulations bring the rest of its life back: Divide plays the birth
// chapter, Virus attack plays the infection through the death. Each has its own clock 0..1, mapped
// onto its own stretch of the scrub, so neither can wander into the other's story.

const BIRTH_END = chapterStart('life') - 1e-6; // the last instant of the division: two cells, still in the birth chapter
const RANGES = {
  divide: { from: 0, to: BIRTH_END },
  virus: { from: chapterStart('infection'), to: 1 },
};
/** Cell mode: one moment of the working life, halfway through the months of work. */
export const CELL_T = chapterStart('life') + CHAPTERS[1].share * 0.5;

/** The scrub position of a simulation clock 0..1. Cell mode has no clock and always gives CELL_T. */
export function modeScrub(mode, clock) {
  const range = RANGES[mode];
  if (!range) return CELL_T;
  return range.from + (range.to - range.from) * clamp01(clock);
}

/** The simulation clock 0..1 of a scrub position, clamped to the mode's own range. */
export function modeClock(mode, t) {
  const range = RANGES[mode];
  if (!range) return 0;
  return clamp01((t - range.from) / (range.to - range.from));
}

/** The whole state of a mode at its clock. */
export function modeState(mode, clock, options) {
  return state(modeScrub(mode, clock), options);
}
