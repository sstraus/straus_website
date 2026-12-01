// Run with: node --test lab/proto/cell/
import test from 'node:test';
import assert from 'node:assert/strict';
import { state, CHAPTERS } from './life.js';
import { sentence, CHAPTER_TITLES, CHAPTER_LINES, MODE_LINES, apartSentence } from './story.js';

/** Every state the page can reach: the whole scrub, both endings, several beats. */
function* states() {
  for (let i = 0; i <= 300; i++) {
    for (const necrosis of [false, true]) {
      for (let beat = 0; beat < 7; beat++) yield [state(i / 300, { necrosis }), beat];
    }
  }
}

// The words a biologist reaches for. They belong in the spec cards and the essay, with room to
// explain them, never in the one line a visitor reads in ten seconds.
const JARGON = /cytosol|phosphoryl|ubiquitin|endocyt|exocyt|organelle|cisterna|sialic|caspase|apopto|necro|interferon|epitheli|cytoskelet|ribonucleo|vRNP|MHC|RIG-I|MAVS|NS1|haemagglutinin|neuraminidase|mitotic|metaphase|anaphase|perforin|granzyme|antigen|proteasom/i;

test('no live sentence uses biology jargon (catches the essay vocabulary leaking into the main UI)', () => {
  for (const [s, beat] of states()) {
    const text = sentence(s, beat);
    assert.ok(!JARGON.test(text), `${s.chapter} @ ${s.hours.toFixed(2)} h → "${text}"`);
  }
});

test('every live sentence reads at a glance (catches a paragraph where one line belongs)', () => {
  for (const [s, beat] of states()) {
    const text = sentence(s, beat);
    assert.ok(text.length > 0 && text.length <= 72, `${text.length} chars: "${text}"`);
  }
});

test('every chapter says something of its own (catches a chapter that falls through to a default)', () => {
  const byChapter = new Map(CHAPTERS.map((c) => [c.id, new Set()]));
  for (const [s, beat] of states()) byChapter.get(s.chapter).add(sentence(s, beat));
  for (const [id, set] of byChapter) {
    assert.ok(set.size >= 3, `${id} only ever says ${set.size} thing(s)`);
    assert.equal(typeof CHAPTER_TITLES[id], 'string', `${id} has no title`);
    assert.ok(CHAPTER_LINES[id].length <= 72, `${id} intro line is ${CHAPTER_LINES[id].length} chars`);
  }
});

test('the birth chapter follows the chromosomes in order (catches a sentence stuck on one stage)', () => {
  const lines = Array.from({ length: 60 }, (_, i) => sentence(state((i / 60) * 0.2), 0));
  const order = ['packs into 46', 'line up', 'pulled apart', 'pinches', 'Two cells'];
  let last = -1;
  for (const needle of order) {
    const index = lines.findIndex((line, i) => i > last && line.includes(needle));
    assert.ok(index > last, `"${needle}" never appears after the previous beat`);
    last = index;
  }
});

test('the infection chapter counts the particles from the model (catches a hard-coded number)', () => {
  const late = state(0.615); // deep in the infection chapter
  assert.ok(late.virionsInside > 0 || late.virionsReleased > 0, 'the fixture has no particles yet');
  const texts = [0, 1, 2, 3].map((beat) => sentence(late, beat));
  const shown = String(late.virionsReleased > 0 ? late.virionsReleased : late.virionsInside);
  const compact = `${(Number(shown) / 1000).toFixed(1)}k`;
  assert.ok(texts.some((t) => t.includes(shown) || t.includes(compact)), texts.join(' | '));
});

test('the two endings tell different stories (catches a burst that reads like a tidy death)', () => {
  const tidy = sentence(state(1, { necrosis: false }), 0);
  const burst = sentence(state(1, { necrosis: true }), 0);
  assert.notEqual(tidy, burst);
  assert.match(tidy, /Sealed|cleaner/);
  assert.match(burst, /burst|loose/);
});

test('the defence chapter never claims a full alarm (catches copy that ignores the virus fighting back)', () => {
  for (let beat = 0; beat < 7; beat++) {
    const text = sentence(state(0.72), beat);
    assert.ok(!/100%/.test(text), text);
  }
});

test('the mode lines and the exploded-view lines read at a glance, in plain words (catches jargon or a paragraph in the one line)', () => {
  const lines = [...Object.values(MODE_LINES), ...[0, 1, 2, 3, 4].map((beat) => apartSentence(beat))];
  assert.deepEqual(Object.keys(MODE_LINES).sort(), ['cell', 'divide', 'virus'], 'a mode opens with no line of its own');
  for (const text of lines) {
    assert.ok(text.length > 0 && text.length <= 72, `${text.length} chars: "${text}"`);
    assert.ok(!JARGON.test(text), text);
  }
  assert.ok(new Set([0, 1, 2].map((beat) => apartSentence(beat))).size === 3, 'the exploded view says the same thing over and over');
});
