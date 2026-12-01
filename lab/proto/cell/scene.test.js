// Headless smoke build of the 3D scene (lab/proto/README.md, "Headless smoke build"): it builds the
// whole scene graph in node against the three r186 package and checks that nothing is NaN, that the
// parts are where they belong and that the scene stays inside its vertex budget. It compiles no
// shader: only the parent's browser check can do that.
//
// The package lives outside the repository, so the test skips itself when it is not there:
//   mkdir -p /tmp/tp && cd /tmp/tp && npm pack three@0.186.0 && tar xzf three-0.186.0.tgz
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const THREE_PACKAGE = '/tmp/tp/package';
const available = existsSync(`${THREE_PACKAGE}/build/three.webgpu.js`);

// Bare specifiers ('three/webgpu', 'three/tsl', 'three/addons/...') come from the page's import map,
// which node knows nothing about. The same map, as a resolve hook.
if (available) {
  registerHooks({
    resolve(specifier, context, next) {
      const url = (path) => ({ url: `file://${THREE_PACKAGE}/${path}`, shortCircuit: true });
      if (specifier === 'three' || specifier === 'three/webgpu') return url('build/three.webgpu.js');
      if (specifier === 'three/tsl') return url('build/three.tsl.js');
      if (specifier.startsWith('three/addons/')) return url(`examples/jsm/${specifier.slice(13)}`);
      return next(specifier, context);
    },
  });
}

// main.js runs `await start()` at the top level, and start() draws the first frames itself. Every
// top-level const and let below that await is still in its temporal dead zone while those frames
// run, so reaching one from the frame loop throws "Cannot access X before initialization" and the
// page never starts. Hoisted function declarations are safe; bindings are not.
test('main.js declares nothing below its top-level await (catches a dead-zone crash on load)', () => {
  const source = readFileSync(new URL('./main.js', import.meta.url), 'utf8');
  const await_ = source.indexOf('await start()');
  assert.ok(await_ > 0, 'main.js no longer starts with a top-level await: update this check');
  const below = source.slice(await_).split('\n').filter((line) => /^(const|let|var) /.test(line));
  assert.deepEqual(below, [], 'these are in the temporal dead zone while the first frames render');
});

/** Builds the scene once and hands back everything the checks need. */
async function buildScene() {
  const THREE = await import('three/webgpu');
  const { createMaterials } = await import('./materials.js');
  const shape = await import('./shape.js');
  const { buildCell } = await import('./cell-model.js');
  const { CELL } = shape;
  const { buildTissue, buildStudio, addLights, BLOCK } = await import('./tissue.js');
  const { buildActors } = await import('./actors.js');
  const life = await import('./life.js');
  const anatomy = await import('./anatomy.js');
  const ui = await import('./ui.js');
  const { createStack } = await import('./explode.js');
  const planes = shape.cutPlanes();
  const m = createMaterials(null, planes); // no renderer here, so no reflection map: the geometry is the point
  const cell = buildCell(m, planes);
  const tissue = buildTissue(m);
  const actors = buildActors(m);
  const studio = buildStudio(m);
  const stack = createStack(cell.layers);
  const scene = new THREE.Scene();
  scene.add(studio.group, tissue.group, cell.root, actors.group, stack.lines);
  addLights(scene);
  return { THREE, scene, cell, tissue, actors, studio, stack, CELL, BLOCK, life, state: life.state, anatomy, ui, shape };
}

const scene = available ? await buildScene() : null;
const options = { skip: available ? false : 'three r186 package not unpacked in /tmp/tp' };

test('the scene builds with no NaN anywhere (catches a typo in a size that makes a part vanish)', options, () => {
  const bad = [];
  scene.scene.traverse((o) => {
    if (!o.position.toArray().every(Number.isFinite) || !o.scale.toArray().every(Number.isFinite)) bad.push(`${o.name || o.type} transform`);
    const position = o.geometry?.attributes?.position;
    if (!position) return;
    for (let i = 0; i < position.array.length; i++) {
      if (!Number.isFinite(position.array[i])) { bad.push(`${o.name || o.type} vertex ${i}`); break; }
    }
  });
  assert.deepEqual(bad, []);
});

test('every part of the cell stays inside the cell (catches an organelle placed outside its own membrane)', options, () => {
  const { THREE, cell, CELL } = scene;
  cell.root.updateMatrixWorld(true);
  const outside = [];
  for (const group of [cell.nucleus.group, cell.factory.group, cell.power.group, cell.waste.group, cell.skeleton.group]) {
    const box = new THREE.Box3().setFromObject(group);
    // The pick volumes are deliberately a little larger than what they cover, hence the margin.
    const margin = 1.25;
    if (box.min.y < -CELL.hy * margin || box.max.y > CELL.hy * margin
      || Math.abs(box.min.x) > CELL.rx * 1.6 || Math.abs(box.max.x) > CELL.rx * 1.6) {
      outside.push(`${group.name}: ${JSON.stringify(box.min.toArray().map((n) => n.toFixed(3)))} → ${JSON.stringify(box.max.toArray().map((n) => n.toFixed(3)))}`);
    }
  }
  assert.deepEqual(outside, []);
});

test('the neighbours stand on the same sheet and reach the same surface (catches a cell floating over the tissue)', options, () => {
  const { tissue, CELL } = scene;
  for (const cell of tissue.cells) {
    const apex = cell.home.y + cell.hy;
    const base = cell.home.y - cell.hy;
    assert.ok(Math.abs(apex - CELL.hy) < 1e-9, `neighbour ${cell.index} apex at ${apex}, the hero cell at ${CELL.hy}`);
    assert.ok(base >= scene.BLOCK.base - 1e-9, `neighbour ${cell.index} hangs ${(scene.BLOCK.base - base).toFixed(3)} below the basement membrane`);
  }
});

test('nothing stands between the camera and the opened side of the cell (catches a neighbour in front)', options, () => {
  const { tissue, CELL } = scene;
  for (const cell of tissue.cells) {
    // The wedge is cut out towards +x and +z, and every chapter camera looks in from there.
    assert.ok(cell.home.z < -CELL.rz * 0.2, `neighbour ${cell.index} stands in front of the hero cell at z = ${cell.home.z}`);
  }
});

test('every mode drives the scene without throwing (catches a state field the renderer misreads)', options, () => {
  const { cell, tissue, actors, life } = scene;
  for (const mode of ['cell', 'divide', 'virus']) {
    for (let i = 0; i <= 60; i++) {
      for (const necrosis of [false, true]) {
        const s = life.modeState(mode, i / 60, { necrosis });
        cell.update(s, 1 / 60, mode === 'cell' ? i / 60 : 0);
        tissue.update(s, 1 / 60);
        actors.update(s, 1 / 60);
      }
    }
  }
  // After the whole run, nothing has drifted into a NaN.
  const bad = [];
  cell.root.traverse((o) => {
    if (!o.position.toArray().every(Number.isFinite)) bad.push(o.name || o.type);
  });
  assert.deepEqual(bad, []);
});

test('the scene builds few materials (catches one shader per part, which is what makes the load long)', options, () => {
  const materials = new Map();
  scene.scene.traverse((o) => {
    if (!o.material || o.layers.mask === 2) return;
    for (const material of [].concat(o.material)) {
      const key = material.uuid;
      if (!materials.has(key)) materials.set(key, material.name || material.type);
    }
  });
  const names = [...materials.values()].sort();
  console.log(`materials: ${names.length}`);
  // Every material is one node build at load time, and node builds are most of the compile steps.
  assert.ok(names.length <= 46, `${names.length} materials: ${names.join(', ')}`);
});

test('the scene fits its vertex budget and reports it (catches a subdivision left at debug level)', options, () => {
  const counts = new Map();
  let vertices = 0;
  let drawn = 0;
  scene.scene.traverse((o) => {
    const position = o.geometry?.attributes?.position;
    if (!position || o.layers.mask === 2) return; // layer 1 = pick volumes, never drawn
    const n = position.count * (o.isInstancedMesh ? o.instanceMatrix.count : 1);
    vertices += n;
    drawn += 1;
    const owner = named(o);
    counts.set(owner, (counts.get(owner) ?? 0) + n);
  });
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  const report = { vertices, objects: drawn, heaviest: Object.fromEntries(rows) };
  // The parent reads this from the test output, and the RESULT quotes it.
  console.log(`scene: ${vertices.toLocaleString('en')} vertices in ${drawn} drawn objects`);
  console.table(rows.map(([name, n]) => ({ part: name, vertices: n })));
  writeFileSync(join(mkdtempSync(join(tmpdir(), 'cell-')), 'scene.json'), JSON.stringify(report, null, 2));
  assert.ok(vertices < 1.2e6, `${vertices} vertices is past the budget for a phone`);
});

test('the surface decorations point out of the cell (catches an inverted normal that buries them)', options, () => {
  const { THREE } = scene;
  const { surfaceNormal, surfacePoint } = scene.shape;
  for (const v of [[0, 1, 0], [1, 0, 0], [0.4, 0.8, 0.4], [-0.6, 0.2, -0.7], [0, -1, 0], [0.9, -0.3, 0.2]]) {
    const n = new THREE.Vector3(...v).normalize();
    const normal = surfaceNormal(n);
    assert.ok(normal.dot(n) > 0.5, `at ${v} the surface normal ${normal.toArray()} points the wrong way`);
    // A microvillus standing on the surface must end up outside it, not inside.
    const tip = surfacePoint(n).addScaledVector(normal, 0.05);
    assert.ok(tip.length() > surfacePoint(n).length(), `at ${v} a microvillus grows inwards`);
  }
});

test('every part in the scene has a card that can be filled in (catches a row that reads "undefined")', options, () => {
  const { PARTS } = scene.anatomy;
  for (const t of [0.1, 0.3, 0.55, 0.75, 0.95, 1]) {
    const live = { s: scene.state(t, { necrosis: t > 0.9 }) };
    for (const part of PARTS) {
      const info = scene.ui.partInfo(part.id, live);
      assert.equal(typeof info.title, 'string');
      assert.ok(info.rows.length >= 3, `${part.id} has ${info.rows.length} rows`);
      for (const [key, value] of info.rows) {
        assert.ok(key && typeof key === 'string', `${part.id}: empty row label`);
        assert.ok(value && typeof value === 'string' && !value.includes('undefined') && !value.includes('NaN'), `${part.id} · ${key} = ${value}`);
      }
    }
  }
});

test('going back to the one cell after Virus attack undoes the infection (catches the sorting bubble left parked at the nucleus)', options, () => {
  const { cell, life } = scene;
  cell.update(life.modeState('cell', 0), 1 / 60);
  const home = cell.waste.endosome.position.clone();
  cell.update(life.modeState('virus', 0.25), 1 / 60);
  assert.ok(cell.waste.endosome.position.distanceTo(home) > 1e-3, 'the fixture never moves the bubble: the check is empty');
  cell.update(life.modeState('cell', 0), 1 / 60);
  assert.ok(cell.waste.endosome.position.distanceTo(home) < 1e-12, 'the bubble stayed where the virus left it');
});

/** What a layer draws, measured from the scene itself: no pick volumes, no GPU-shaped shells. */
function drawnBox(THREE, objects) {
  const box = new THREE.Box3();
  for (const root of objects) {
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      if (!o.geometry || o.layers.mask === 2 || o.name.startsWith('membrane-')) return;
      if (o.getWorldScale(new THREE.Vector3()).x < 0.01) return; // hidden: shrunk away, not drawn
      if (o.isInstancedMesh) o.computeBoundingBox();
      else o.geometry.computeBoundingBox();
      box.union((o.isInstancedMesh ? o.boundingBox : o.geometry.boundingBox).clone().applyMatrix4(o.matrixWorld));
    });
  }
  return box;
}

test('taken apart, the layers stack on one vertical axis with equal gaps and come home when closed (catches a layer that drifts sideways, overlaps its neighbour or never quite closes)', options, () => {
  const { THREE, cell, stack, anatomy, life } = scene;
  assert.deepEqual(cell.layers.map((l) => l.id), anatomy.LAYERS.map((l) => l.id));
  // The exploded view lives in Cell mode: the working cell, with its cargo in flight hidden.
  for (let i = 0; i < 90; i++) cell.update(life.modeState('cell', 0), 1 / 30, 1);
  const homes = cell.layers.map((l) => l.objects.map(({ object }) => object.position.clone()));
  stack.set(1);
  const boxes = cell.layers.map((layer, i) => {
    layer.objects.forEach(({ object }, k) => {
      const moved = object.position.clone().sub(homes[i][k]);
      assert.ok(Math.abs(moved.x) < 1e-12 && Math.abs(moved.z) < 1e-12, `${layer.id} moved sideways by ${moved.x}, ${moved.z}`);
      assert.ok(moved.y >= 0, `${layer.id} moved down by ${moved.y}`);
    });
    return drawnBox(THREE, layer.objects.map((o) => o.object));
  });
  const gaps = boxes.slice(0, -1).map((box, i) => box.min.y - boxes[i + 1].max.y);
  for (const gap of gaps) {
    assert.ok(gap > 0, `two layers overlap: gaps ${gaps.map((g) => g.toFixed(4))}`);
    assert.ok(Math.abs(gap - gaps[0]) < 1e-6, `the gaps are not equal: ${gaps.map((g) => g.toFixed(4))}`);
  }
  // The membrane is lifted clear of everything: its lowest point is above the top of the skeleton.
  assert.ok(boxes[0].min.y > boxes[1].max.y);
  const positions = stack.lines.geometry.attributes.position.array;
  assert.ok([...positions].every(Number.isFinite), 'a drawing line has a NaN end');
  stack.set(0);
  cell.layers.forEach((layer, i) => layer.objects.forEach(({ object }, k) => {
    assert.ok(object.position.distanceTo(homes[i][k]) < 1e-12, `${layer.id} did not come home`);
  }));
});

test('the one cell stands on its stand, and the tissue goes away without a trace (catches a floating cell, a flickering floor, or neighbours left in Cell mode)', options, () => {
  const { THREE, studio, tissue, CELL, BLOCK } = scene;
  studio.group.updateMatrixWorld(true);
  const disc = new THREE.Box3().setFromObject(studio.stand.getObjectByName('basement disc'));
  assert.ok(disc.max.y < BLOCK.base, 'the stand is coplanar with the sheet of the block: the two floors would flicker');
  assert.ok(BLOCK.base - disc.max.y < CELL.hy * 0.02, `the cell floats ${(BLOCK.base - disc.max.y).toFixed(4)} above its stand`);
  assert.ok(disc.max.x > CELL.rx && disc.max.z > CELL.rz, 'the cell is wider than the disc it stands on');
  tissue.setPresence(0);
  for (const part of [tissue.bodies, tissue.cilia]) {
    assert.equal(part.material.opacity, 0, `${part.name} is still visible in Cell mode`);
    assert.equal(part.material.transparent, true, `${part.name} cannot fade without a new shader`);
  }
  // The nuclei and the seals shrink inside their fading bodies instead.
  const m4 = new THREE.Matrix4();
  const size = new THREE.Vector3();
  for (const part of [tissue.nuclei, tissue.belts]) {
    part.getMatrixAt(3, m4);
    size.setFromMatrixScale(m4);
    assert.ok(size.x < 0.01, `${part.name} of a neighbour is still full size in Cell mode`);
  }
  assert.equal(tissue.bodies.castShadow, false, 'invisible neighbours still cast shadows on the cell');
  assert.ok(tissue.group.scale.x < 0.001, 'the hidden tissue can still be tapped');
  tissue.setPresence(1);
  assert.equal(tissue.bodies.material.opacity, 1);
  assert.equal(tissue.group.scale.x, 1);
});

function named(object) {
  for (let o = object; o; o = o.parent) if (o.name) return o.name;
  return object.type;
}
