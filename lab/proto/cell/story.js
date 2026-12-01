/**
 * The one live sentence under the tiles. Free of three.js, so node can test it.
 *
 * One idea at a time, in plain words: a non-biologist must get the story in ten seconds. The words a
 * biologist would use (apoptosis, interferon, caspase) belong in the spec cards and the essay, where
 * there is room to explain them. `story.test.js` keeps them out of here.
 *
 * `beat` is a counter the page advances every few seconds, so a chapter that stands still on the
 * timeline still has something new to say.
 */

const pick = (beats, beat) => beats[((beat % beats.length) + beats.length) % beats.length];
const round = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

const birth = (s) => {
  const m = s.mitosis;
  if (m.split) return 'Two cells where there was one. We follow the one on the left.';
  if (m.furrow > 0.05) return 'A ring of fibres tightens and pinches the cell into two.';
  if (m.separation > 0.05) return 'The two copies are pulled apart, one set to each end.';
  if (m.aligned > 0.4) return 'They line up across the middle, each one already copied.';
  if (m.condensed > 0.2) return 'The DNA packs into 46 short rods you can actually see.';
  return 'A cell is born. Its first job is to sort out its own DNA.';
};

const lifeBeats = [
  () => 'About a billion units of energy are spent here every second.',
  () => 'Ten million ribosomes read the instructions and build proteins.',
  () => 'A motor walks the rails, 8 nm a step, one step per energy unit.',
  () => 'The Golgi tags each protein with an address and sends it out.',
  () => 'Power stations burn sugar with the oxygen you just breathed in.',
  () => 'This cell works for months. It can still divide if a neighbour dies.',
];

const infection = (s, beat) => {
  if (s.arriving > 0.5) return 'A virus particle sticks to the sugar coat on the surface.';
  if (s.infectionAge < 1.2) return 'The cell swallows it. The bubble turns sour and the coat opens.';
  if (s.infectionAge < 2.4) return 'The virus genes slip into the nucleus. Nothing looks wrong yet.';
  if (s.virionsInside < 1) return 'The cell\'s own machines are now building parts for the virus.';
  if (s.virionsReleased < 1) {
    return pick([
      () => `${round(s.virionsInside)} new particles are ready inside. None has left yet.`,
      () => 'Six hours of quiet, then the first particles start to leave.',
    ], beat)();
  }
  return `${round(s.virionsReleased)} particles have left. Each one can infect another cell.`;
};

const defence = (s, beat) => {
  if (s.interferon < 0.05) return 'The cell smells the wrong kind of RNA and reaches for the alarm.';
  const beats = [
    () => 'The alarm goes out. Neighbours lock down before the virus arrives.',
    () => 'The virus fights back and holds nearly half the alarm shut.',
    () => `${round(s.mhcViral)} virus pieces are now on show on the surface.`,
    () => `${Math.round(s.shielded * 100)}% of the neighbours have switched to guard mode.`,
    () => 'Shredders chop the virus proteins. The pieces become evidence.',
  ];
  return pick(beats, beat)();
};

const death = (s) => {
  if (s.necrosis && s.integrity < 0.5) {
    return s.integrity <= 0
      ? `It burst. All ${round(s.virionsInside + s.virionsReleased)} particles are now loose.`
      : 'Without the tidy death it swells, and the wall starts to tear.';
  }
  if (s.fragmented > 0.5) return `Sealed up with ${round(s.virionsInside)} particles inside. A cleaner eats it.`;
  if (s.blebbing > 0.1) return 'The skeleton lets go. The surface bubbles and the DNA breaks up.';
  if (s.caspase > 0.05) return 'The switch is thrown. The cell begins to take itself apart.';
  if (s.tCell.docked) return 'The killer cell locks on and pushes the order through.';
  return 'A killer cell reads the evidence and comes straight for this one.';
};

/** The live sentence for a state from life.js and the page's beat counter. */
export function sentence(s, beat = 0) {
  switch (s.chapter) {
    case 'birth': return birth(s);
    case 'life': return pick(lifeBeats, beat)();
    case 'infection': return infection(s, beat);
    case 'defence': return defence(s, beat);
    default: return death(s);
  }
}

/** The headline of each chapter, for the segmented control and the chapter card. */
export const CHAPTER_TITLES = {
  birth: 'Birth',
  life: 'Life',
  infection: 'Infection',
  defence: 'Defence',
  death: 'Death',
};

/** One line that says what the chapter is about, shown when it opens. */
export const CHAPTER_LINES = {
  birth: 'One cell becomes two. We follow one of them.',
  life: 'A factory that never stops: energy, proteins, deliveries.',
  infection: 'A particle 150 times smaller takes over the factory.',
  defence: 'The cell warns the others and puts the evidence on show.',
  death: 'Its strongest weapon against the virus is its own death.',
};

/** The line that opens each mode of the bench. */
export const MODE_LINES = {
  cell: 'One cell from the lining of your airway. Slide to take it apart.',
  divide: CHAPTER_LINES.birth,
  virus: 'Influenza gets in. Watch how this cell fights back, and how it ends.',
};

const apartBeats = [
  'Five layers of one cell, each one fitted inside the one above it.',
  'Top to bottom: skin, skeleton, factory, power and the DNA library.',
  'All of it packs into one column 14 µm tall and 10 µm wide.',
];

/** The live sentence while the cell is taken apart: what the stack is, not what the cell does. */
export const apartSentence = (beat = 0) => pick(apartBeats.map((line) => () => line), beat)();
