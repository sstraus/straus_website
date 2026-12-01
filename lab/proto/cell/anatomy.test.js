// Run with: node --test lab/proto/cell/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PARTS, BY_ID, UNIT, toScene, sceneSize, isEnlarged, LAYERS } from './anatomy.js';

const ACCENTS = new Set(['blue', 'green', 'orange', 'red', 'purple']);
const SCENE_FILES = ['cell-model.js', 'division.js', 'tissue.js', 'actors.js'];

test('the real sizes keep the order a microscope would show (catches a virus bigger than a mitochondrion)', () => {
  const order = ['macrophage', 'neighbour', 'nucleus', 'tcell', 'mitochondrion', 'endosome', 'pore', 'virion', 'ribosome', 'mhc', 'membrane'];
  for (let i = 1; i < order.length; i++) {
    const big = BY_ID.get(order[i - 1]);
    const small = BY_ID.get(order[i]);
    assert.ok(big.size > small.size, `${big.name} (${big.size} m) is not bigger than ${small.name} (${small.size} m)`);
  }
  // The famous ratio: a cell is about 150 times wider than the particle that kills it.
  const ratio = BY_ID.get('neighbour').size / BY_ID.get('virion').size;
  assert.ok(ratio > 100 && ratio < 200, `cell / virus = ${ratio}`);
});

test('true-scale parts convert straight from their real size (catches a hidden fudge factor)', () => {
  assert.equal(toScene(1e-6), UNIT);
  assert.ok(Math.abs(sceneSize('nucleus') - 7 * UNIT) < 1e-12);
  for (const part of PARTS.filter((p) => p.show === 1)) {
    assert.equal(sceneSize(part.id), (part.size / 1e-6) * UNIT, part.id);
    assert.equal(isEnlarged(part.id), false, part.id);
  }
});

test('nothing is enlarged past the point of being a lie (catches a ribosome drawn bigger than a virus)', () => {
  // A part may be enlarged so it can be seen, but the drawn sizes must keep the real order
  // inside each decade of size, or the picture teaches the wrong thing.
  const pairs = [['nucleus', 'mitochondrion'], ['mitochondrion', 'lysosome'], ['lysosome', 'virion'], ['virion', 'ribosome'], ['ribosome', 'mhc']];
  for (const [big, small] of pairs) {
    assert.ok(sceneSize(big) > sceneSize(small), `drawn: ${big} ${sceneSize(big)} is not bigger than ${small} ${sceneSize(small)}`);
  }
  for (const part of PARTS) assert.ok(part.show <= 40, `${part.id} is enlarged ${part.show}×`);
});

test('every entry is complete and uses the site palette (catches a card that opens half empty)', () => {
  const ids = new Set();
  for (const part of PARTS) {
    assert.ok(!ids.has(part.id), `duplicate id ${part.id}`);
    ids.add(part.id);
    for (const field of ['name', 'sizeText', 'count', 'does', 'virus']) {
      assert.equal(typeof part[field], 'string', `${part.id}.${field}`);
      assert.ok(part[field].length > 0, `${part.id}.${field} is empty`);
    }
    assert.ok(part.does.length <= 110, `${part.id}.does is ${part.does.length} chars`);
    assert.ok(part.virus.length <= 110, `${part.id}.virus is ${part.virus.length} chars`);
    assert.ok(ACCENTS.has(part.accent), `${part.id} uses the accent ${part.accent}`);
    assert.ok(part.size > 0 && part.show > 0, part.id);
  }
});

test('the scene and the catalogue name the same parts (catches a tap that opens nothing, or a card for nothing on screen)', () => {
  const found = new Set();
  for (const file of SCENE_FILES) {
    const source = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
    for (const match of source.matchAll(/pickVolume\([^\n]*?,\s*'([A-Za-z]+)'\s*\)/g)) found.add(match[1]);
  }
  assert.ok(found.size > 0, 'no pick volumes found: the regex or the scene changed');
  for (const id of found) assert.ok(BY_ID.has(id), `the scene can pick "${id}", which has no catalogue entry`);
  for (const part of PARTS) assert.ok(found.has(part.id), `"${part.id}" has a card but nothing on screen to tap`);
});

test('every part of the cell sits in exactly one layer of the exploded view (catches an organelle left behind, or lifted twice)', () => {
  const outside = new Set(['virion', 'tcell', 'macrophage', 'neighbour']); // not parts of this cell
  const seen = new Map();
  for (const layer of LAYERS) {
    for (const id of layer.parts) {
      assert.ok(BY_ID.has(id), `layer ${layer.id} carries "${id}", which has no catalogue entry`);
      assert.ok(!seen.has(id), `"${id}" is in both ${seen.get(id)} and ${layer.id}`);
      seen.set(id, layer.id);
    }
  }
  for (const part of PARTS) {
    if (outside.has(part.id)) assert.ok(!seen.has(part.id), `${part.id} is not part of the cell but sits in ${seen.get(part.id)}`);
    else assert.ok(seen.has(part.id), `${part.id} is in no layer`);
  }
});

test('the layer labels are short enough to stand side by side with the stack (catches a caption that overlaps the cell on a phone)', () => {
  assert.deepEqual(LAYERS.map((l) => l.id), ['membrane', 'skeleton', 'factory', 'power', 'nucleus'], 'the plan orders the stack membrane on top, nucleus at the bottom');
  for (const layer of LAYERS) {
    assert.ok(layer.name.length <= 14, `${layer.id} name is ${layer.name.length} chars`);
    assert.ok(layer.caption.length <= 26, `${layer.id} caption is ${layer.caption.length} chars`);
  }
});
