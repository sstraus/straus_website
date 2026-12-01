// The cell that dies for you: one human airway cell, alone on its stand, that you can take apart
// layer by layer. Main gesture: the "Take apart" slider. Two simulations bring the rest of its
// life back, with the neighbours: Divide (the division it was born from) and Virus attack
// (influenza, the alarm, the killer T cell and the death that saves the tissue).
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loader, precompile, warmUp, nextFrame } from '../../lib/intro.js';
import { UNIT, BY_ID } from './anatomy.js';
import { state as lifeState, chapterAt, chapterStart, modeScrub, CHAPTERS } from './life.js';
import { createMaterials, highlightMaterial, ACCENT } from './materials.js';
import { buildCell } from './cell-model.js';
import { cutPlanes } from './shape.js';
import { buildTissue, buildStudio, addLights, setupEnvironment, BLOCK, PLINTH, STAND } from './tissue.js';
import { buildActors } from './actors.js';
import { createStack } from './explode.js';
import { createPipeline } from './post.js';
import { bindGestures } from './interact.js';
import { bindControls, createTooltip, createCard, createChips, createLayerLabels, partInfo, chapterNote } from './ui.js';
import { sentence as storySentence, MODE_LINES, apartSentence } from './story.js';

const µ = (x) => x * UNIT;
const SIM_SECONDS = { divide: 20, virus: 58 }; // one run of each simulation, at play speed
const BEAT_SECONDS = 5;
const NOTE_SECONDS = 3.4; // how long a mode or a chapter holds its own introduction line
const CUT_OFF = µ(9); // the clipping planes parked outside the cell: nothing is cut
const TISSUE_SECONDS = 1.6; // the neighbours fading in or out
const TISSUE_HOLD = 0.8; // at load, how long the tissue is shown before the camera goes to the one cell
const APART_SECONDS = 0.35; // the stack follows the slider this closely
const EASE = (t) => t * t * (3 - 2 * t);

// The one cell: looked at from the side the wedge opens towards when it is closed, and from above
// at an axonometric angle when it is taken apart. The camera slides between the two with the slider.
const CLOSED_DIR = new THREE.Vector3(0.78, 0.42, 1).normalize();
const APART_DIR = new THREE.Vector3(1, 0.78, 1).normalize();
const CELL_FILL = { closed: 0.76, apart: 0.92 }; // how much of the free band the box may fill: the closed cell takes about 60%

// The simulation cameras: a direction to look from, and the box that must fill the free band.
// The hero cell stands at the front edge of the block and its wedge is cut out towards +x and +z,
// so every direction here looks into the opening.
const VIEWS = {
  tissue: { dir: [0.34, 0.5, 1], box: boxAt(0, µ(-1), -µ(8), µ(34), µ(20), µ(30)) }, // the load
  birth: { dir: [0.28, 0.32, 1], box: boxAt(0, -µ(2), 0, µ(16), µ(12.5), µ(12)), phone: { dir: [0.4, 0.3, 1] } },
  infection: { dir: [0.72, 0.52, 1], box: boxAt(0, µ(2.4), 0, µ(13), µ(17), µ(13)) },
  defence: { dir: [0.34, 0.62, 1], box: boxAt(0, µ(-1), -µ(8), µ(34), µ(20), µ(30)) },
  death: { dir: [0.58, 0.4, 1], box: boxAt(0, µ(4.5), 0, µ(15), µ(19), µ(15)) },
  // The last beat of the death chapter: the parcels and the cleaner that comes for them.
  parcels: { dir: [0.5, 0.45, 1], box: boxAt(µ(3), µ(-1), µ(2), µ(26), µ(20), µ(24)) },
  // The one cell. Its box comes from the stack at the slider position (see viewFor).
  cell: { dir: CLOSED_DIR.toArray(), box: null },
};
// In Virus attack the cutaway opens where it helps; in Divide the outside is the story. In Cell mode
// it is the user's choice.
const CUT_BY_CHAPTER = { birth: false, life: false, infection: true, defence: true, death: true };

function boxAt(x, y, z, w, h, d) {
  return new THREE.Box3(new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2), new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2));
}

// Where the orbit target may go when the user pans: over the block of tissue, and up the stack.
const TARGET_BOX = new THREE.Box3(
  new THREE.Vector3(-BLOCK.x, PLINTH.top, -BLOCK.back),
  new THREE.Vector3(BLOCK.x, µ(64), BLOCK.front),
);

// The foot of the one cell's stand: the cell's framing always includes what it stands on.
const STAND_BOTTOM = BLOCK.base - STAND.drop - BLOCK.basement - STAND.tissue - STAND.plinth;

const $ = (id) => document.getElementById(id);

// `start()` runs behind a top-level await, so everything below the await is still in the temporal
// dead zone while the first frames are drawn. Anything the frame loop needs is a function
// declaration (hoisted) or a const defined above the await.
function chapterName(id) {
  return CHAPTERS.find((c) => c.id === id).title.toLowerCase();
}

// ---------- loader (lab/lib/intro.js) ----------
// Steps: the module download, 2 set-up steps, 11 compile groups, 2 warm-up frames, 6 assembly stages.
loader.expect(22);
async function loading(label) {
  loader.step(label);
  await nextFrame();
}

try {
  await start();
} catch (error) {
  loader.fail(error);
  throw error;
}

async function start() {
  await loading('Drawing the cell');
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: location.search.includes('webgl') });
  renderer.setPixelRatio(window.devicePixelRatio); // crisp, not light
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('stage').appendChild(renderer.domElement);
  await renderer.init();
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';

  await loading('Growing the tissue');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, µ(0.1), µ(400));
  const environment = setupEnvironment(renderer, scene);
  // The cutaway planes are made first: the section materials are built with them, once each, and
  // the page moves the planes to open and close the wedge.
  const planes = cutPlanes();
  planes.forEach((p) => { p.constant = CUT_OFF; });
  const m = createMaterials(environment, planes);
  const cell = buildCell(m, planes);
  const tissue = buildTissue(m);
  const actors = buildActors(m);
  const studio = buildStudio(m);
  const stack = createStack(cell.layers);
  const glow = highlightMaterial();
  const highlight = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), glow.material);
  highlight.name = 'highlight';
  highlight.renderOrder = 5;
  highlight.scale.setScalar(0.0001); // always in the scene, so picking a part never compiles a shader
  scene.add(studio.group, tissue.group, cell.root, actors.group, stack.lines, highlight);
  addLights(scene);

  // Everything that can ever appear must be drawn at least once behind the loader, or the frame it
  // first appears in stalls. Counts of 0 draw nothing, so they are opened up for the compile.
  actors.flyers.count = actors.flyers.instanceMatrix.count;
  cell.surface.viralPatch.count = cell.surface.viralPatch.userData.placed;

  const post = createPipeline(renderer, scene, camera);
  await precompile(renderer, {
    scene,
    render: () => post.render(),
    groups: [
      ['Compiling the membrane', [cell.surface.group]],
      ['Compiling the nucleus', [cell.nucleus.group]],
      ['Compiling the factory', [cell.factory.group]],
      ['Compiling the power stations', [cell.power.group]],
      ['Compiling the sorting bubbles', [cell.waste.group]],
      ['Compiling the skeleton', [cell.skeleton.group, cell.skeleton.rail]],
      ['Compiling the spindle', [cell.division.group]],
      ['Compiling the parcels', [cell.parcels.group, cell.wave]],
      ['Compiling the virus', [actors.group]],
      ['Compiling the tissue', [tissue.group]],
      ['Compiling the studio', [studio.group, stack.lines, highlight]],
    ],
  });

  // ---------- state ----------
  // `apart` is where the user put the slider in Cell mode, `clock` the simulation clock 0..1.
  const state = {
    mode: 'cell', clock: 0, playing: false, apart: 0, cut: false, cellCut: false, necrosis: false,
    chapter: 'life', view: 'tissue', beat: 0, beatTime: 0, note: null, noteTime: 0, tissue: 1,
  };
  const live = { s: lifeState(modeScrub('cell', 0)) };
  const shown = { apart: 0, tissue: 1 }; // what is on screen, easing towards the state
  let shownParcels = false; // the death chapter pulls back to the parcels once, when they appear
  let tracking = false; // the camera follows the slider until the user takes the camera
  let hold = -1; // seconds the tissue has been on show after the load, -1 once the one cell is on

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  // Free pan: right-drag or ctrl/shift + left-drag on desktop, two fingers on a phone. The target
  // stays inside a box over the tissue and up the stack, so the bench cannot be lost.
  controls.screenSpacePanning = true;
  controls.minDistance = µ(1.2);
  controls.maxDistance = µ(150);
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.addEventListener('start', () => { tracking = false; });
  const flight = createCameraFlight(camera, controls);

  // The pick volumes never change, so the list is built once.
  const allPickables = [...cell.pickables, ...actors.pickables, ...pickablesOf(tissue)];

  const tooltip = createTooltip();
  const card = createCard(live);
  const chips = createChips();
  const layerLabels = createLayerLabels(cell.layers);

  function say(line) {
    state.note = line;
    state.noteTime = 0;
    state.beat = 0;
    state.beatTime = 0;
  }

  /** A mode button: the one cell, or one of the two simulations from its start. */
  function enterMode(mode) {
    state.mode = mode;
    state.clock = 0;
    state.playing = mode !== 'cell';
    shownParcels = false;
    tracking = false;
    say(MODE_LINES[mode]);
    if (mode === 'cell') {
      state.tissue = 0;
      state.chapter = 'life';
      state.cut = state.cellCut;
      state.view = 'cell';
      flight.fly(viewFor('cell'), 2);
    } else {
      // A simulation needs the whole cell, and the neighbours it happens among.
      state.apart = 0;
      state.tissue = 1;
      enterChapter(chapterAt(modeScrub(mode, 0)).chapter.id, { note: false });
    }
    ui.sync();
  }

  // Entering a chapter of a simulation: its camera, its cutaway, its opening line.
  function enterChapter(id, { note = true } = {}) {
    state.chapter = id;
    state.view = id;
    state.cut = CUT_BY_CHAPTER[id];
    if (note) say(chapterNote(id));
    flight.fly(viewFor(id), 1.6);
    ui.sync();
  }

  /** The chapter follows the clock; the camera follows it only when it is not on a part close-up. */
  function followTimeline() {
    if (state.mode === 'cell') return;
    const here = chapterAt(modeScrub(state.mode, state.clock)).chapter.id;
    if (here === state.chapter) return;
    if (VIEWS[state.view]) enterChapter(here);
    else { state.chapter = here; ui.sync(); }
  }

  // A user who reaches for the controls while the tissue is still on show at load goes straight on.
  function endHold() {
    if (hold < 0) return;
    hold = -1;
    if (state.mode === 'cell') state.tissue = 0;
  }

  const ui = bindControls(state, {
    onMode: (mode) => { endHold(); card.close(); enterMode(mode); },
    onSlide(value) {
      endHold();
      if (state.mode === 'cell') {
        state.apart = value;
        card.close();
        // The camera takes the stack with it, so the whole cell stays in frame at every position.
        flight.stop();
        state.view = 'cell';
        tracking = true;
      } else {
        state.clock = value;
        followTimeline();
      }
      ui.sync();
    },
    onPlay(on) {
      state.playing = on;
      if (on && state.clock >= 0.999) state.clock = 0;
      ui.sync();
    },
    onCut(on) {
      state.cut = on;
      state.cellCut = on;
      ui.sync();
    },
    onNecrosis(on) {
      state.necrosis = on;
      ui.sync();
    },
    onCloseCard: () => card.close(),
  });

  // ---------- views and picking ----------
  const stackBox = new THREE.Box3();
  const cellDir = new THREE.Vector3();
  function viewFor(name) {
    const view = VIEWS[name];
    if (!view) return view;
    if (name !== 'cell') return view;
    const a = EASE(shown.apart);
    cellDir.lerpVectors(CLOSED_DIR, APART_DIR, a).normalize();
    const box = stack.box(a, stackBox).clone();
    box.min.y = Math.min(box.min.y, STAND_BOTTOM);
    return {
      dir: cellDir.toArray(),
      box,
      fill: THREE.MathUtils.lerp(CELL_FILL.closed, CELL_FILL.apart, a),
      // Taken apart, the stack moves to the left of the band to leave the right side to its labels.
      shift: (band.phone ? µ(5.5) : µ(3)) * a,
    };
  }
  function viewForVolume(volume) {
    const box = new THREE.Box3().setFromObject(volume);
    const size = box.getSize(new THREE.Vector3());
    box.expandByScalar(Math.max(µ(0.15), Math.max(size.x, size.y, size.z) * 0.35));
    // Keep looking from where the camera is: a part close-up should not swing the whole bench round.
    return { dir: camera.position.clone().sub(controls.target).normalize().toArray(), box };
  }
  const modeView = () => (state.mode === 'cell' ? 'cell' : state.chapter);

  let highlighted = null;
  function openPart(volume) {
    const part = volume.userData.part;
    if (card.current === part) return;
    card.open(part);
    tooltip.hide();
    tracking = false;
    state.view = part;
    highlighted = volume;
    glow.tint.value.copy(ACCENT[BY_ID.get(part).accent]);
    flight.fly(viewForVolume(volume));
    ui.sync();
  }
  card.onClose = () => {
    highlighted = null;
    highlight.scale.setScalar(0.0001);
    if (VIEWS[state.view]) return;
    state.view = modeView();
    flight.fly(viewFor(state.view));
  };

  let lastTouchTap = null;
  bindGestures({
    canvas: renderer.domElement,
    camera,
    pickables: () => allPickables,
    hover: (volume, e) => {
      if (!volume || card.current) { tooltip.hide(); return; }
      tooltip.show(partInfo(volume.userData.part, live, 'mouse').tip, e.clientX, e.clientY);
    },
    tap: (volume, e) => {
      if (!volume) { tooltip.hide(); lastTouchTap = null; return; }
      if (e.pointerType === 'mouse') { openPart(volume); return; }
      const part = volume.userData.part;
      const now = performance.now();
      if (lastTouchTap?.part === part && now - lastTouchTap.time < 3000) {
        openPart(volume);
        lastTouchTap = null;
      } else {
        tooltip.show(partInfo(part, live, 'touch').tip, e.clientX, e.clientY, 2800);
        lastTouchTap = { part, time: now };
      }
    },
    doubleTap: (volume) => {
      if (volume) { openPart(volume); return; }
      card.close();
      state.view = modeView();
      flight.fly(viewFor(state.view));
    },
  });

  // ---------- framing: every view fits the part of the screen the HUD leaves free ----------
  const band = { left: 0, right: 0, top: 0, bottom: 0, phone: true };
  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 42 : 34;
    document.documentElement.style.setProperty('--sheet-h', `${$('console').offsetHeight}px`);
    const sheet = $('console').getBoundingClientRect();
    band.phone = sheet.width > w * 0.6;
    if (band.phone) {
      Object.assign(band, { left: 0, right: w, top: document.querySelector('.tiles').getBoundingClientRect().bottom, bottom: sheet.top - 70 });
    } else {
      Object.assign(band, { left: document.querySelector('.hud-left').getBoundingClientRect().right + 16, right: sheet.left - 16, top: 0, bottom: h });
    }
    if (band.bottom - band.top < h * 0.25) Object.assign(band, { top: 0, bottom: h });
    if (band.right - band.left < w * 0.3) Object.assign(band, { left: 0, right: w });
    camera.setViewOffset(w, h, w / 2 - (band.left + band.right) / 2, h / 2 - (band.top + band.bottom) / 2, w, h);
    camera.updateProjectionMatrix();
  }
  // The nearest distance at which every corner of the box is inside the band (or the `fill` share
  // of it), then slid sideways by `shift` along the screen's right.
  const corner = new THREE.Vector3();
  function viewPose(view) {
    const v = band.phone && view.phone ? { ...view, ...view.phone } : view;
    const target = v.box.getCenter(new THREE.Vector3());
    const back = new THREE.Vector3(...v.dir).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
    const up = back.clone().cross(right);
    const fill = v.fill ?? 1;
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * ((band.bottom - band.top) / window.innerHeight) * fill;
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * ((band.right - band.left) / window.innerWidth) * fill;
    const { min, max } = v.box;
    let distance = 0;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).sub(target);
      const z = corner.dot(back);
      distance = Math.max(distance, z + (Math.abs(corner.dot(right)) * 1.04) / tanH, z + (Math.abs(corner.dot(up)) * 1.04) / tanV);
    }
    target.addScaledVector(right, v.shift ?? 0);
    return { position: target.clone().addScaledVector(back, distance), target };
  }
  flight.pose = viewPose;
  window.addEventListener('resize', () => {
    resize();
    if (VIEWS[state.view]) flight.fly(viewFor(state.view), 0.6);
  });
  resize();

  // ---------- warm-up: the passes and the shadow maps, while the loader is still opaque ----------
  cell.update(lifeState(chapterStart('defence') + 0.05, { necrosis: false }), 0.016);
  tissue.update(lifeState(chapterStart('defence') + 0.05), 0.5);
  actors.update(lifeState(chapterStart('death') + 0.08), 0.016);
  const shot = (name) => () => {
    flight.jump(viewFor(name));
    post.focus(camera, controls.target);
    post.render();
  };
  await warmUp(renderer, [['Warming up the lenses', shot('defence')], ['Focusing on the cell', shot('cell')]]);
  actors.flyers.count = 0;
  cell.surface.viralPatch.count = 0;
  flight.jump(viewFor('tissue'));

  // The tissue assembles over the fading drawing, holds for a moment, then the camera goes in to
  // the one cell while the neighbours fade away.
  const intro = createIntro(cell, tissue, () => { hold = 0; });
  ui.sync();
  const perf = { frames: 0, since: performance.now(), fps: 0 };
  window.__cell = { backend, perf, state, shown, live, camera, controls, cell, tissue, actors, stack };
  const clock = new THREE.Timer();
  let cutValue = 0;
  let cardRefresh = 0;
  const clamped = new THREE.Vector3();
  const labelPoint = new THREE.Vector3();
  const highlightBox = new THREE.Box3();
  const boxSize = new THREE.Vector3();

  function frame() {
    clock.update();
    const dt = Math.min(clock.getDelta(), 1 / 30);
    if (!intro.done) intro.update(dt);
    if (hold >= 0) {
      hold += dt;
      if (hold > TISSUE_HOLD) { hold = -1; enterMode('cell'); }
    }

    if (state.playing && state.mode !== 'cell') {
      state.clock += dt / SIM_SECONDS[state.mode];
      if (state.clock >= 1) {
        state.clock = 1;
        state.playing = false;
        ui.sync();
      }
    }
    followTimeline();
    const s = lifeState(modeScrub(state.mode, state.clock), { necrosis: state.necrosis });
    live.s = s;

    // The opening line stays for a few seconds, then the story takes the sentence back.
    if (state.note) {
      state.noteTime += dt;
      if (state.noteTime > NOTE_SECONDS) state.note = null;
    }
    state.beatTime += dt;
    if (state.beatTime > BEAT_SECONDS) { state.beat += 1; state.beatTime = 0; }

    // The stack follows the slider closely; a simulation closes it.
    const apartTarget = state.mode === 'cell' ? state.apart : 0;
    shown.apart = approach(shown.apart, apartTarget, dt / APART_SECONDS);
    stack.set(EASE(shown.apart));
    shown.tissue = approach(shown.tissue, state.tissue, dt / TISSUE_SECONDS);
    tissue.setPresence(EASE(shown.tissue));
    const k = Math.max(0.001, EASE(shown.tissue));
    studio.big.scale.set(k, k < 0.01 ? 0.001 : 1, k); // collapsed all the way, not left as a needle
    // With the block there, the stand draws in a little so no rim of it shows in front of the block.
    const tuck = 1 - 0.3 * EASE(shown.tissue); // the foot, 8.8 µm, must end up inside the 6.5 µm front of the block
    studio.stand.scale.set(tuck, 1, tuck);

    // The cutaway opens by sliding its two planes in from outside the cell.
    cutValue = approach(cutValue, state.cut ? 1 : 0, dt / 0.9);
    const constant = CUT_OFF * (1 - EASE(cutValue));
    planes.forEach((p) => { p.constant = constant; });

    // One beat inside the death chapter: once the parcels are there, pull back and show them.
    if (state.chapter === 'death' && !shownParcels && s.fragmented > 0.3 && VIEWS[state.view]) {
      shownParcels = true;
      state.view = 'parcels';
      state.cut = false; // there is nothing left to cut open: the cell is in pieces
      ui.sync();
      flight.fly(viewFor('parcels'));
    }

    cell.update(s, dt, shown.apart);
    tissue.update(s, dt);
    actors.update(s, dt);

    const apart = state.mode === 'cell' && shown.apart > 0.5;
    const line = state.note ?? (apart ? apartSentence(state.beat) : storySentence(s, state.beat));
    ui.render(s, { sentence: line, apart: shown.apart });

    // Closed or in a simulation: at most three pinned labels, only the ones on screen now. Taken
    // apart: one label per layer instead, in one column (the plan's one exception to the rule).
    const labels = [];
    if (shown.apart < 0.2) {
      labelPoint.set(0, µ(8.2), 0);
      const name = s.chapter === 'birth' && !s.mitosis.split ? 'One cell' : 'This cell';
      labels.push({ point: labelPoint.clone(), name, note: state.mode === 'cell' ? 'club cell, airway' : chapterName(s.chapter), dot: 'var(--blue)' });
      if (s.infected && actors.hero.scale.x > 0.05) {
        labels.push({ point: actors.hero.position.clone(), name: 'Virus particle', note: '100 nm across', dot: 'var(--purple)' });
      }
      if (actors.tcell.scale.x > 0.05) {
        labels.push({ point: actors.tcell.position.clone(), name: 'Killer T cell', note: s.tCell.docked ? 'docked' : 'on its way', dot: 'var(--red)' });
      } else if (actors.macrophage.scale.x > 0.05) {
        labels.push({ point: actors.macrophage.position.clone(), name: 'Macrophage', note: 'clearing up', dot: 'var(--green)' });
      }
    }
    chips.update(camera, band, labels);

    if (highlighted) {
      highlightBox.setFromObject(highlighted);
      highlightBox.getCenter(highlight.position);
      highlight.scale.setScalar(Math.max(highlightBox.getSize(boxSize).length() * 0.55, µ(0.1)));
    }
    cardRefresh += dt;
    if (cardRefresh > 0.25) { card.refresh(); cardRefresh = 0; }

    controls.update();
    clamped.copy(controls.target).clamp(TARGET_BOX.min, TARGET_BOX.max);
    if (!clamped.equals(controls.target)) {
      camera.position.add(clamped.sub(controls.target));
      controls.target.add(clamped);
    }
    flight.update(dt);
    // The slider carries the camera: it eases towards the framing of the stack as it is now.
    if (tracking) {
      const pose = viewPose(viewFor('cell'));
      const follow = 1 - Math.exp(-dt * 7);
      camera.position.lerp(pose.position, follow);
      controls.target.lerp(pose.target, follow);
      if (shown.apart === state.apart && camera.position.distanceTo(pose.position) < µ(0.02)) tracking = false;
    }
    camera.updateMatrixWorld();
    layerLabels.update(camera, band, stack.aim(camera), state.mode === 'cell' && !card.current ? shown.apart : 0);
    // A light depth of field only while flying or looking at one part; the bench at rest is sharp.
    post.focus(camera, controls.target, flight.active || !VIEWS[state.view] ? 1 : 0, dt);
    post.render();

    perf.frames += 1;
    const now = performance.now();
    if (now - perf.since > 1000) {
      perf.fps = Math.round((perf.frames * 1000) / (now - perf.since));
      perf.frames = 0;
      perf.since = now;
      $('perf').textContent = `${backend} · ${perf.fps} fps`;
    }
  }

  // Pause when hidden: no rendering, no simulation, no jump in dt on return.
  function run() {
    clock.reset();
    perf.since = performance.now();
    perf.frames = 0;
    frame();
    document.body.classList.add('scene-ready');
    loader.handoff();
    renderer.setAnimationLoop(frame);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) renderer.setAnimationLoop(null);
    else run();
  });
  if (!document.hidden) run();
}

/** A value moving towards its target at a fixed rate, never past it. */
function approach(value, target, step) {
  return target > value ? Math.min(target, value + step) : Math.max(target, value - step);
}

function pickablesOf(tissue) {
  const list = [];
  tissue.group.traverse((o) => { if (o.userData.part) list.push(o); });
  return list;
}

// The tissue and the cell build themselves over the fading drawing, one stage at a time.
function createIntro(cell, tissue, onDone) {
  const STEP = 0.22;
  const stages = [
    ['Laying the basement membrane', [tissue.base]],
    ['Standing up the neighbours', [tissue.bodies, tissue.nuclei, tissue.belts, tissue.cilia]],
    ['Rounding up the cell', [cell.surface.group, cell.division.group]],
    ['Filling the nucleus', [cell.nucleus.group]],
    ['Starting the factory', [cell.factory.group, cell.power.group]],
    ['Stringing the skeleton', [cell.skeleton.group, cell.waste.group]],
  ];
  for (const [label, parts] of stages) {
    for (const part of parts) if (!part) throw new Error(`the assembly stage "${label}" names a part that is not in the scene`);
  }
  const targets = stages.map(([, parts]) => parts.map((p) => p.scale.x));
  for (const [, parts] of stages) for (const part of parts) part.scale.setScalar(0.001);
  let elapsed = -0.25; // let the canvas fade in first
  let phase = -1;
  let done = false;
  return {
    get done() { return done; },
    update(dt) {
      elapsed += dt;
      if (elapsed < 0) return;
      const next = Math.min(stages.length - 1, Math.floor(elapsed / STEP));
      if (next !== phase) {
        phase = next;
        loader.step(stages[phase][0]);
      }
      for (let i = 0; i <= phase; i++) {
        const t = THREE.MathUtils.clamp((elapsed - i * STEP) / 0.3, 0, 1);
        const ease = 1 - (1 - t) ** 3;
        stages[i][1].forEach((part, k) => part.scale.setScalar(Math.max(0.001, ease * targets[i][k])));
      }
      if (elapsed >= stages.length * STEP + 0.1) {
        stages.forEach(([, parts], i) => parts.forEach((part, k) => part.scale.setScalar(targets[i][k])));
        done = true;
        loader.ready();
        onDone();
        document.body.classList.remove('loading');
      }
    },
  };
}

function createCameraFlight(camera, controls) {
  let from = null;
  let to = null;
  let t = 1;
  let seconds = 1.4;
  const flight = {
    pose: null, // set by start(): view → { position, target }
    jump(view) {
      const pose = flight.pose(view);
      camera.position.copy(pose.position);
      controls.target.copy(pose.target);
      controls.update();
    },
    fly(view, duration = 1.4) {
      from = { position: camera.position.clone(), target: controls.target.clone() };
      to = flight.pose(view);
      seconds = duration;
      t = 0;
    },
    stop() { t = 1; },
    get active() { return t < 1; },
    update(dt) {
      if (t >= 1) return;
      t = Math.min(1, t + dt / seconds);
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      camera.position.lerpVectors(from.position, to.position, e);
      controls.target.lerpVectors(from.target, to.target, e);
    },
  };
  return flight;
}
