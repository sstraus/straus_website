/**
 * The double-slit experiment as Tonomura filmed it in 1989: marbles make two
 * bands, electrons arrive one dot at a time until stripes appear, and a lamp
 * that watches the slits turns the stripes back into two bands.
 */
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildScene, LAMP, DISPLAY } from './scene.js';
import { createDetector, BINS, MAX_BATCH, ROWS } from './detector.js';
import { createPipeline } from './post.js';
import { loader, precompile, warmUp, nextFrame } from '../../lib/intro.js';
import { intensity, quantileTable, measureVisibility, marbleShadow, electronSpeedFraction, APPARATUS, STAGING } from './physics.js';
import { SCREEN, SLIT, PLATE_Z, GUN, U_MAX, marbleLandings } from './layout.js';
import { createMarbles, createGhostBands, createTag, createDisplay } from './props.js';
import { sentence, stripesClear, stripesTile, nextStep, controls, runRate, allowance, MILESTONES, LAST, HOLD } from './story.js';

const MARBLES = 60;
const FLIGHT = 0.16; // seconds from the slit glint to the dot, for the electrons seen one by one
const ONE_BY_ONE = 3; // up to this many electrons a frame, each gets its own glint (and, with the lamp, its own slit)
const GHOST = 0.55; // brightness of the marble outlines once electrons take over
const MODES = {
  both: { open: [1, 1], coherence: 1 },
  which: { open: [1, 1], coherence: 0 },
};
const pdfOf = (spec) => (u) => intensity(u, { ...STAGING, ...spec });

// Each view looks along `dir` at `target` and fits a fitW × fitH box (world units) into the free band.
const VIEWS = [
  // Almost face-on, a little from above: the screen, its display, the foil and the lamp.
  { name: 'Screen', dir: [0, 0.2, 1], target: [0, 2.12, 0.4], fitW: 3.9, fitH: 4 },
  {
    name: 'Overview', dir: [1.25, 0.7, 0.62], target: [0, 1.4, 6.8], fitW: 16, fitH: 6,
    // Phone: look down the beam from above and behind the gun, so the line runs up the band.
    portrait: { dir: [0.5, 1.05, 1.15], target: [0, 1.2, 6.6], fitW: 5.4, fitH: 11 },
  },
];

const SPEED_OF_LIGHT_SHARE = Math.round(electronSpeedFraction(APPARATUS.volts) * 100);
const count = (s) => s.hits.toLocaleString('en-US');
const PARTS = {
  gun: {
    title: 'Electron gun',
    text: 'A hot tungsten wire gives off electrons. 50,000 volts send them towards the slits.',
    tip: () => 'Electron gun · 50 kV',
    live: () => `Speed · ${SPEED_OF_LIGHT_SHARE}% of light`,
  },
  slits: {
    title: 'Two slits',
    text: 'Two narrow cuts in a metal foil. Every marble and every electron has to pass through them.',
    tip: () => 'Two slits',
    live: (s) => `Lamp · ${s.mode === 'which' ? 'watching' : 'off'}`,
  },
  lamp: {
    title: 'The lamp',
    text: 'Light that bounces off an electron at the slits shows which slit it used. Tap the lamp to switch it.',
    tip: (s) => `Lamp · ${s.mode === 'which' ? 'on' : 'off'}`,
    live: (s) => `Lamp · ${s.mode === 'which' ? 'watching' : 'off'}`,
  },
  screen: {
    title: 'Detector screen',
    text: 'A dark phosphor film. Each electron makes one flash and leaves one dot.',
    tip: (s) => `Screen · ${count(s)} dots`,
    live: (s) => `Dots · ${count(s)}`,
  },
  display: {
    title: 'Where they land',
    text: 'Each column counts the dots above it. Orange: where marbles land. Blue: what a wave would do.',
    tip: () => 'Dots counted per column',
    live: (s) => `Counted · ${count(s)}`,
  },
};

const $ = (id) => document.getElementById(id);
// ---------- Loader (lab/lib/intro.js) ----------
// Steps: the module download, 3 set-up steps, 4 compile groups, 2 warm-up frames, the cathode.
loader.expect(11);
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
  await loading('Starting the renderer');
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: location.search.includes('webgl') });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  await renderer.init();
  $('stage').appendChild(renderer.domElement);

  await loading('Machining the parts');
  // The supply display, the tag and the counting display are canvases: their font must be loaded first.
  await Promise.all(['700 60px', '500 30px'].map((font) => document.fonts.load(`${font} "JetBrains Mono"`)));
  const world = buildScene(renderer);
  const { scene, assembly } = world;

  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 120);
  const controls3d = new OrbitControls(camera, renderer.domElement);
  controls3d.enableDamping = true;
  controls3d.dampingFactor = 0.06;
  controls3d.minDistance = 1.2;
  controls3d.maxDistance = 40;
  controls3d.maxPolarAngle = Math.PI * 0.48;
  // Free pan: right-drag or ctrl/shift + left-drag on desktop, two fingers on a phone.
  controls3d.screenSpacePanning = true;
  controls3d.touches.TWO = THREE.TOUCH.DOLLY_PAN;
  controls3d.enabled = false; // the intro owns the camera

  await loading('Preparing the electrons');
  const detector = createDetector({ halfWidth: SCREEN.halfWidth, halfHeight: SCREEN.halfHeight, uMax: U_MAX });
  detector.sprites.position.z = 0.004; // just in front of the phosphor
  world.screen.add(detector.sprites);
  world.phosphor.emissiveNode = detector.glowNode; // the dots; only the flashes bloom

  const marbles = createMarbles(world.chrome, MARBLES);
  const ghost = createGhostBands();
  const tag = createTag();
  const display = createDisplay(world.display);
  scene.add(marbles.mesh);
  world.screen.add(ghost.group, tag.group);

  const post = createPipeline(renderer, scene, camera);

  // ---------- Camera ----------
  let viewIndex = 0;
  let flight = null;
  let band = 1; // share of the screen height left free for the scene
  function viewPose(view) {
    if (camera.aspect < 1 && view.portrait) view = view.portrait;
    const target = new THREE.Vector3(...view.target);
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(view.fitW / 2 / (tanV * camera.aspect), view.fitH / 2 / (tanV * band));
    const position = new THREE.Vector3(...view.dir).setLength(distance).add(target);
    return { position, target };
  }
  function flyTo(index, seconds = 1.6) {
    viewIndex = index;
    $('camera-name').textContent = VIEWS[index].name;
    flight = { from: { position: camera.position.clone(), target: controls3d.target.clone() }, to: viewPose(VIEWS[index]), t: 0, seconds };
  }
  // Phone: centre the scene in the band between the live sentence and the bottom sheet.
  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 46 : 34;
    if (w < h) {
      const top = $('sentence').getBoundingClientRect().bottom;
      const bottom = document.querySelector('.console').getBoundingClientRect().top;
      band = Math.max(0.3, (bottom - top) / h);
      camera.setViewOffset(w, h, 0, h / 2 - (top + bottom) / 2, w, h);
    } else {
      band = 1;
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
  }
  resize();
  {
    const pose = viewPose(VIEWS[1]); // the intro opens on the whole line, then flies to the screen
    camera.position.copy(pose.position);
    controls3d.target.copy(pose.target);
    controls3d.update();
  }
  window.addEventListener('resize', () => {
    resize();
    if (introDone) flyTo(viewIndex, 0.6);
  });

  // ---------- Experiment state ----------
  const state = { phase: 'ready', marblesLanded: false, mode: 'both', running: false, switched: null };
  let switchedUntil = 0;
  let fired = 0; // electrons that left the gun in this run
  let debt = 0; // fractional electrons owed by the rate
  let holdUntil = 0;
  let arrivals = []; // { time, n, row }: electrons between the slits and the screen
  let landings = [];
  let marblesLanded = 0;
  let histogram = null;
  let visibility = null;
  let activity = 0;
  let lampLevel = 0;
  const glow = [0, 0];
  const clock = new THREE.Timer();
  let now = 0;

  const story = () => ({ ...state, hits: detector.hits, visibility });

  const binProbabilities = (pdf) => {
    const p = new Float64Array(BINS);
    let total = 0;
    for (let i = 0; i < BINS; i++) {
      for (let k = 0; k < 16; k++) p[i] += pdf(-U_MAX + ((i + (k + 0.5) / 16) / BINS) * 2 * U_MAX);
      total += p[i];
    }
    return Array.from(p, (x) => x / total);
  };
  const curves = {
    wave: binProbabilities(pdfOf(MODES.both)),
    marbles: binProbabilities((u) => marbleShadow(u, STAGING)),
  };
  // The lamp's single-slit rows: slit 1 is the one at +x.
  detector.setTable(quantileTable(pdfOf({ open: [1, 0], coherence: 0 }), U_MAX), ROWS.slit1);
  detector.setTable(quantileTable(pdfOf({ open: [0, 1], coherence: 0 }), U_MAX), ROWS.slit2);

  function usePattern(mode) {
    detector.setTable(quantileTable(pdfOf(MODES[mode]), U_MAX), ROWS.pattern);
  }

  function drawDisplay() {
    let counts = null;
    if (state.phase === 'marbles') {
      counts = new Array(BINS).fill(0);
      for (const { x } of landings.slice(0, marblesLanded)) {
        counts[Math.min(BINS - 1, Math.floor(((x / SCREEN.halfWidth + 1) / 2) * BINS))]++;
      }
    } else if (state.phase === 'electrons') counts = histogram;
    display.draw({ counts, bar: state.phase === 'marbles' ? '#d4d9df' : '#3fb950', ...curves });
  }

  function clearScreen() {
    detector.reset(renderer, now);
    fired = 0;
    debt = 0;
    holdUntil = 0;
    arrivals = [];
    histogram = null;
    visibility = null;
    drawDisplay();
    updateReadouts();
  }

  function setRunning(on) {
    state.running = on;
    updateControls();
  }

  function setLamp(name) {
    state.mode = name;
    world.slitTint.value.set(name === 'which' ? 0xffc27a : 0x79c0ff);
    $('eye').setAttribute('aria-pressed', String(name === 'which'));
    $('eye-state').textContent = name === 'which' ? 'on' : 'off';
    usePattern(name);
  }

  /** The lamp switches and the run starts again from an empty screen. */
  function toggleLamp() {
    if (!controls(story()).eye) return;
    setLamp(state.mode === 'which' ? 'both' : 'which');
    state.switched = state.mode === 'which' ? 'on' : 'off';
    switchedUntil = now + 3;
    clearScreen();
    setRunning(true);
  }

  function fireMarbles() {
    state.phase = 'marbles';
    state.marblesLanded = false;
    state.switched = null;
    if (state.mode !== 'both') setLamp('both');
    setRunning(false);
    clearScreen();
    landings = marbleLandings(MARBLES);
    marblesLanded = 0;
    marbles.fire(now, landings);
    if (viewIndex !== 0) flyTo(0);
    updateControls();
  }

  function fireElectrons() {
    state.phase = 'electrons';
    marbles.hide();
    usePattern(state.mode);
    clearScreen();
    setRunning(true);
    if (viewIndex !== 0) flyTo(0);
  }

  function primary() {
    const s = story();
    if (!controls(s).fire.enabled) return;
    if (state.phase === 'ready') fireMarbles();
    else if (state.phase === 'marbles') fireElectrons();
    else if (s.hits >= LAST) {
      clearScreen();
      setRunning(true);
    } else setRunning(!state.running);
  }

  /** Sends `n` electrons through the slits now; they land FLIGHT seconds later. */
  function emit(n) {
    if (n > ONE_BY_ONE) {
      arrivals.push({ time: now + FLIGHT, n, row: ROWS.pattern });
      return;
    }
    for (let i = 0; i < n; i++) {
      if (state.mode === 'which') {
        // The lamp sees one slit light up; the electron then lands in that slit's own pattern.
        const slit = Math.random() < 0.5 ? 0 : 1;
        glow[slit] = 1;
        arrivals.push({ time: now + FLIGHT, n: 1, row: slit === 0 ? ROWS.slit1 : ROWS.slit2 });
      } else {
        glow[0] = glow[1] = 1; // nothing sees which slit: both glint
        arrivals.push({ time: now + FLIGHT, n: 1, row: ROWS.pattern });
      }
    }
  }

  // ---------- Pointing at parts: tooltip, then a card ----------
  const raycaster = new THREE.Raycaster();
  raycaster.layers.set(1);
  const pointer = new THREE.Vector2();
  const pickBox = (w, h, d, position) => {
    const hit = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
    hit.position.set(...position);
    hit.layers.set(1);
    hit.updateMatrixWorld();
    return hit;
  };
  const targets = [
    { name: 'lamp', hit: pickBox(0.36, 0.36, 0.4, LAMP.position), view: null },
    // Only the slits themselves pick the foil: the screen behind it stays tappable everywhere else.
    ...[-1, 1].map((s) => ({ name: 'slits', hit: pickBox(SLIT.width + 0.08, SLIT.height, 0.12, [(s * SLIT.separation) / 2, SCREEN.y, PLATE_Z]), view: 0 })),
    { name: 'screen', hit: pickBox(2 * SCREEN.halfWidth, 2 * SCREEN.halfHeight, 0.1, [0, SCREEN.y, 0]), view: 0 },
    { name: 'display', hit: pickBox(DISPLAY.width, DISPLAY.height, 0.1, [0, DISPLAY.y, 0]), view: 0 },
    { name: 'gun', hit: pickBox(1.3, 1.3, 3.4, [0, SCREEN.y, GUN.z + 1.0]), view: 1 },
  ];
  const tip = $('object-tip');
  const card = $('card');
  let cardPart = null;
  let pointerStart = null;
  let pointerCount = 0;
  let dragged = false;
  let pointerType = 'mouse';
  let touchedTarget = null;

  function pickObject(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(targets.map((target) => target.hit), false);
    return targets.find((target) => target.hit === hits[0]?.object);
  }
  function showTip(target, event, touch) {
    tip.hidden = false;
    tip.textContent = `${PARTS[target.name].tip(story())}${touch ? '  ›' : ''}`;
    tip.style.left = `${Math.max(8, Math.min(event.clientX + 14, window.innerWidth - 230))}px`;
    tip.style.top = `${Math.max(8, Math.min(event.clientY + (touch ? -52 : 16), window.innerHeight - 48))}px`;
  }
  function openCard(name) {
    cardPart = name;
    $('card-title').textContent = PARTS[name].title;
    $('card-text').textContent = PARTS[name].text;
    $('card-live').textContent = PARTS[name].live(story());
    card.hidden = false;
  }
  function closeCard() {
    cardPart = null;
    card.hidden = true;
  }
  function activate(target) {
    openCard(target.name);
    if (target.name === 'lamp') toggleLamp();
    else if (target.view !== viewIndex) flyTo(target.view);
  }

  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (event) => {
    if (pointerCount === 0) {
      pointerStart = { x: event.clientX, y: event.clientY };
      dragged = false;
    }
    pointerCount++;
    if (pointerCount > 1) dragged = true;
    pointerType = event.pointerType;
    if (introDone) flight = null; // a drag takes the camera back from any flight
  });
  const moved = (event) => pointerStart && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 9;
  canvas.addEventListener('pointerup', (event) => {
    if (moved(event)) dragged = true;
    pointerCount = Math.max(0, pointerCount - 1);
  });
  canvas.addEventListener('pointercancel', () => { pointerCount = 0; dragged = true; });
  canvas.addEventListener('pointermove', (event) => {
    if (moved(event)) dragged = true;
    if (event.pointerType === 'touch' || !introDone) return;
    const target = pickObject(event);
    tip.hidden = !target;
    canvas.style.cursor = target ? 'pointer' : '';
    if (target) showTip(target, event, false);
  });
  canvas.addEventListener('pointerleave', (event) => { if (event.pointerType !== 'touch') tip.hidden = true; });
  canvas.addEventListener('click', (event) => {
    if (dragged || !introDone) return;
    const target = pickObject(event);
    if (!target) {
      tip.hidden = true;
      touchedTarget = null;
      return;
    }
    if (pointerType === 'touch' && touchedTarget !== target.name) {
      touchedTarget = target.name;
      showTip(target, event, true);
      return;
    }
    touchedTarget = null;
    tip.hidden = true;
    activate(target);
  });

  // ---------- Intro: the whole line, then a flight to the screen ----------
  let introDone = false;
  let introFlight = false;
  function animateIntro() {
    if (introDone) return;
    if (!introFlight && now >= 0.5) {
      introFlight = true;
      flyTo(0, 2.2);
    }
    if (now >= 2.7) {
      introDone = true;
      controls3d.enabled = true;
      updateControls();
    }
  }

  // ---------- Frame ----------
  let fps = 60;
  let lastUi = 0;
  let lastRead = 0;
  let readyShown = false;

  function frame(timestamp) {
    clock.update(timestamp);
    const dt = Math.min(clock.getDelta(), 0.1);
    now += dt;
    if (!readyShown) {
      readyShown = true;
      loader.ready();
      document.body.classList.remove('loading');
    }
    animateIntro();
    fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;

    // The run: faster and faster, holding on each milestone (story.js, tested).
    if (state.running && now >= holdUntil && fired < LAST) {
      debt += runRate(fired) * dt;
      const n = allowance(fired, Math.min(MAX_BATCH, Math.floor(debt)));
      debt -= Math.floor(debt);
      if (n > 0) {
        emit(n);
        fired += n;
        if (MILESTONES.includes(fired)) holdUntil = now + FLIGHT + HOLD;
      }
    }
    let landed = 0;
    while (arrivals.length && arrivals[0].time <= now) {
      const { n, row } = arrivals.shift();
      detector.add(renderer, n, now, row);
      landed += n;
    }
    if (!landed) detector.add(renderer, 0, now); // the flashes still age
    activity += (landed / dt - activity) * Math.min(1, dt * 3);
    if (state.running && detector.hits >= LAST) setRunning(false);

    if (state.phase === 'marbles') {
      const count = marbles.update(now);
      if (count !== marblesLanded) {
        marblesLanded = count;
        drawDisplay();
      }
      if (!state.marblesLanded && count === landings.length) {
        state.marblesLanded = true;
        updateControls();
      }
    }
    if (state.switched && now > switchedUntil) state.switched = null;

    const s = story();
    tag.opacity.value += ((stripesClear(s) ? 1 : 0) - tag.opacity.value) * Math.min(1, dt * 3);
    ghost.strength.value += ((state.phase === 'electrons' ? GHOST : 0) - ghost.strength.value) * Math.min(1, dt * 2);

    animateApparatus(dt);
    animateCamera(dt);
    post.focusDistance.value = camera.position.distanceTo(controls3d.target);
    post.blur.value += ((flight ? 1 : 0) - post.blur.value) * Math.min(1, dt * 4); // DOF only in flight
    post.pipeline.render();

    if (now - lastUi > 0.2) {
      lastUi = now;
      updateReadouts();
    }
    if (state.phase === 'electrons' && now - lastRead > 0.25 && detector.hits > 0) {
      lastRead = now;
      detector.readHistogram(renderer).then((counts) => {
        if (!counts || state.phase !== 'electrons') return;
        histogram = counts;
        visibility = measureVisibility(counts, U_MAX, STAGING.ratio, STAGING.offset);
        drawDisplay();
      });
    }
  }

  function animateApparatus(dt) {
    // Slit glints: a quick flash per electron while they are few, a steady shimmer once they stream.
    const rate = state.running ? runRate(fired) : 0;
    const stream = THREE.MathUtils.smoothstep(Math.log10(Math.max(rate, 1)), 1, 2.5);
    for (let i = 0; i < 2; i++) {
      glow[i] *= Math.exp(-dt * 14);
      const shimmer = stream * (state.mode === 'which' ? 0.25 + 0.5 * Math.random() : 0.45);
      world.slitGlow[i].value = Math.max(glow[i] * 2.2, shimmer);
    }

    // The lamp fades on and off rather than snapping.
    lampLevel += ((state.mode === 'which' ? 1 : 0) - lampLevel) * Math.min(1, dt * 6);
    world.lampLens.emissiveIntensity = 0.05 + lampLevel * 9;
    world.lampLight.intensity = lampLevel * 10;

    world.filament.emissiveIntensity = 12 + Math.sin(now * 37) * 0.4;
    world.filamentLight.intensity = 2.5;

    const level = Math.min(1, 0.22 * Math.log10(1 + activity));
    world.screenLight.intensity = level * 1.2; // the coating itself never glows: only the hits do
  }

  // The pan stops at a box around the apparatus (floor to pump, screen to gun), so it cannot be lost.
  // The camera moves with the target, so a clamp never turns the view. The views bring the target back.
  const panBox = new THREE.Box3(new THREE.Vector3(-2.2, 0.3, -1), new THREE.Vector3(2.2, 4.2, 16));
  const panned = new THREE.Vector3();
  function animateCamera(dt) {
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.seconds);
      const k = flight.t < 0.5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2;
      camera.position.lerpVectors(flight.from.position, flight.to.position, k);
      controls3d.target.lerpVectors(flight.from.target, flight.to.target, k);
      if (flight.t === 1) flight = null;
    }
    controls3d.update();
    panned.copy(controls3d.target).clamp(panBox.min, panBox.max).sub(controls3d.target);
    if (panned.lengthSq() > 0) {
      controls3d.target.add(panned);
      camera.position.add(panned);
    }
  }

  // ---------- Readouts ----------
  const shown = {};
  const show = (id, value) => {
    if (shown[id] !== value) $(id).textContent = shown[id] = value;
  };

  function updateReadouts() {
    const s = story();
    show('m-marbles', state.phase === 'ready' ? '—' : state.marblesLanded || state.phase === 'electrons' ? '2 bands' : 'flying');
    show('m-count', detector.hits.toLocaleString('en-US'));
    show('m-vis', stripesTile(s));
    show('sentence', sentence(s));
    if (cardPart) show('card-live', PARTS[cardPart].live(s));
    const step = introDone ? nextStep(s) : null;
    for (const id of ['fire', 'eye', 'restart']) $(id).classList.toggle('next', step === id);
    window.__fps = Math.round(fps);
  }

  function updateControls() {
    const c = controls(story());
    show('fire-label', c.fire.label);
    $('fire').disabled = !introDone || !c.fire.enabled;
    $('eye').disabled = !introDone || !c.eye;
    $('restart').disabled = !introDone || !c.restart;
    updateReadouts();
  }

  // ---------- Controls ----------
  $('fire').addEventListener('click', primary);
  $('eye').addEventListener('click', toggleLamp);
  $('restart').addEventListener('click', fireMarbles);
  $('camera').addEventListener('click', () => flyTo((viewIndex + 1) % VIEWS.length));
  $('card-close').addEventListener('click', closeCard);
  const essay = $('essay');
  const toggleEssay = (open = !essay.classList.contains('open')) => {
    essay.classList.toggle('open', open);
    essay.setAttribute('aria-hidden', String(!open));
  };
  $('info').addEventListener('click', () => toggleEssay());
  $('essay-close').addEventListener('click', () => toggleEssay(false));
  // Silent desktop shortcuts: nothing on screen mentions them.
  window.addEventListener('keydown', (e) => {
    if (!introDone || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.code === 'Space' && document.activeElement?.tagName !== 'BUTTON') { primary(); e.preventDefault(); }
    else if (e.key === 'c' || e.key === 'C') flyTo((viewIndex + 1) % VIEWS.length);
    else if (e.key === '?' || e.key === 'h') toggleEssay();
    else if (e.key === 'Escape') { toggleEssay(false); closeCard(); }
  });

  // ---------- Warm-up: every object that can ever appear, compiled while the loader is opaque ----------
  usePattern('both');
  drawDisplay();
  landings = marbleLandings(MARBLES);
  marbles.showOnScreen(landings);
  tag.opacity.value = 1;
  ghost.strength.value = GHOST;
  world.lampLight.intensity = 10;
  world.slitGlow[0].value = world.slitGlow[1].value = 1;
  detector.add(renderer, 1, 0); // compiles the sampling and histogram kernels
  detector.reset(renderer, 0);
  // One labelled step per assembly, compiled through the real frame; then two full frames with every
  // object at once.
  const staged = [assembly.detector, assembly.slits, assembly.gun];
  await precompile(renderer, {
    scene,
    render: () => post.pipeline.render(),
    groups: [
      ['Coating the screen', [assembly.detector]],
      ['Cutting the two slits', [assembly.slits]],
      ['Winding the filament', [assembly.gun]],
      ['Polishing the marbles', scene.children.filter((object) => !staged.includes(object))], // marbles, floor
    ],
  });
  const shot = () => post.pipeline.render();
  await warmUp(renderer, [['Warming up the lenses', shot], ['Focusing on the screen', shot]]);

  // Back to the opening state: no marbles, no dots, lamp off.
  marbles.hide();
  landings = [];
  tag.opacity.value = 0;
  ghost.strength.value = 0;
  world.slitGlow[0].value = world.slitGlow[1].value = 0;
  animateApparatus(0);
  drawDisplay();
  post.pipeline.render();
  document.body.classList.add('scene-ready');
  loader.handoff();
  loader.step('Heating the cathode');
  updateControls();

  clock.connect(document);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) renderer.setAnimationLoop(null);
    else {
      clock.reset();
      renderer.setAnimationLoop(frame);
    }
  });
  if (!document.hidden) renderer.setAnimationLoop(frame);
}
