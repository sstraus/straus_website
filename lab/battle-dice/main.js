/**
 * Battle dice: two players, one tray. Red dice attack, blue dice defend, each side throws its own.
 */
import * as THREE from 'three/webgpu';
import { color, mix, screenUV } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loader, precompile, warmUp, nextFrame } from '../lib/intro.js';
import { SIDES, MAX_DICE, createRound, rollDice } from './rules.js';
import { TRAY, simulateThrow } from './throw.js';
import { createDice } from './die-model.js';
import { createTable, OUTER } from './table.js';
import { createSparks } from './sparks.js';
import { createChoreography } from './choreography.js';
import { createPipeline } from './post.js';
import { createUi } from './ui.js';
import { createSound, loudness } from './sound.js';

const $ = (id) => document.getElementById(id);
const PAN_BOX = new THREE.Box3(new THREE.Vector3(-7, -0.5, -7), new THREE.Vector3(7, 3, 7));
// Elevation of the camera in degrees: the table view, then straight down to read the dice.
const VIEWS = { wide: [60, 86], tall: [64, 86] };

loader.expect(9);
async function loading(label) {
  loader.step(label);
  await nextFrame();
}

async function start() {
  await loading('Starting the GPU');
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: location.search.includes('webgl') });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('stage').appendChild(renderer.domElement);
  await renderer.init();

  await loading('Setting the table');
  const scene = new THREE.Scene();
  scene.backgroundNode = mix(color(0x141d2c), color(0x05070b), screenUV.y.pow(0.7));
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;

  const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 160);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.minDistance = 5;
  controls.maxDistance = 70;
  controls.screenSpacePanning = true;
  controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;

  const table = createTable();
  scene.add(table.floor, table.frame, table.trim, table.rig);
  const dice = createDice(scene.environment, MAX_DICE);
  const diceGroup = new THREE.Group();
  for (const side of SIDES) diceGroup.add(...dice[side].map((d) => d.group));
  scene.add(diceGroup);
  const sparks = { attack: createSparks('attack'), defence: createSparks('defence') };
  const effects = new THREE.Group();
  effects.add(sparks.attack.mesh, sparks.defence.mesh);
  scene.add(effects);
  const post = createPipeline(renderer, scene, camera);

  // ---- the round ----
  const round = createRound();
  const sound = createSound();
  const pan = (x, z) => (tall ? z / 6 : x / 11);
  const events = {
    landed(side) {
      const battle = round.settle(side);
      if (battle) {
        ui.startDuel(battle);
        show.fight(battle);
      }
      ui.render();
    },
    contact: ({ kind, speed, x, z }) => sound.play(kind, loudness(speed), pan(x, z)),
    sound: (kind, level, x, z) => sound.play(kind, level, pan(x, z)),
    hit(blow) {
      sound.play('blow', 0.9, pan(0, blow.z));
      ui.hit(blow);
    },
    over() {
      round.finishDuel();
      ui.render();
    },
  };
  const show = createChoreography({ dice, waves: table.waves, sparks, events });
  const ui = createUi({ round, onThrow: throwSide, onCount: setCount, onView: () => { view = 1 - view; flyHome(); }, sound });

  function newRound() {
    round.next();
    show.gather();
    ui.clear();
  }
  function setCount(side, count) {
    if (!round.canSetCount(side)) return;
    if (round.phase === 'over') newRound();
    round.counts[side] = count;
    show.setCount(side, count);
    ui.render();
  }
  function throwSide(side) {
    sound.unlock();
    if (!round.canThrow(side)) return;
    sound.play('grab', 1, pan(side === 'attack' ? -5 : 5, 0));
    if (round.phase === 'over') newRound();
    const values = rollDice(round.counts[side]);
    round.throwDice(side, values);
    show.launch(side, simulateThrow(side === 'attack' ? -1 : 1, values.length), values);
    ui.render();
  }
  // ---- framing: fit the tray in the part of the screen that the panels leave free ----
  const free = { left: 0, right: 0, top: 0, bottom: 0 };
  let tall = false; // the attack sits at the bottom of a portrait screen, on the left of a wide one
  let view = 0;
  let flight = null;

  function measure() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    tall = w < h;
    table.rig.rotation.y = tall ? -Math.PI / 2 : 0;
    const box = (id) => $(id).getBoundingClientRect();
    if (tall) Object.assign(free, { left: 0, right: w, top: box('defence').bottom, bottom: box('live').top });
    else Object.assign(free, { left: box('attack').right, right: box('defence').left, top: h * 0.03, bottom: box('live').top });
    camera.setViewOffset(w, h, w / 2 - (free.left + free.right) / 2, h / 2 - (free.top + free.bottom) / 2, w, h);
  }

  /** Camera pose that fits the tray in the free area, found by projecting its corners. */
  function homePose() {
    const elevation = THREE.MathUtils.degToRad(VIEWS[tall ? 'tall' : 'wide'][view]);
    const flat = tall ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const back = flat.clone().multiplyScalar(Math.cos(elevation)).setY(Math.sin(elevation));
    const target = new THREE.Vector3();
    const eye = new THREE.PerspectiveCamera(camera.fov, camera.aspect, 0.5, 200);
    const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [-0.35, TRAY.rim].map((y) => new THREE.Vector3(x * OUTER.x, y, z * OUTER.z))));
    const roomX = ((free.right - free.left) / window.innerWidth) * 0.95;
    const roomY = ((free.bottom - free.top) / window.innerHeight) * 0.95;
    let distance = 30;
    for (let i = 0; i < 14; i++) {
      eye.position.copy(target).addScaledVector(back, distance);
      eye.lookAt(target);
      eye.updateMatrixWorld();
      const box = new THREE.Box3().setFromPoints(corners.map((c) => c.clone().project(eye)));
      const size = box.getSize(new THREE.Vector3());
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      target.addScaledVector(flat, (-(box.min.y + box.max.y) / 2) * distance * tan / Math.sin(elevation));
      distance *= Math.max(size.x / 2 / roomX, size.y / 2 / roomY);
    }
    return { target, position: target.clone().addScaledVector(back, distance) };
  }
  function jumpHome() {
    const pose = homePose();
    camera.position.copy(pose.position);
    controls.target.copy(pose.target);
    controls.update();
  }
  function flyHome(seconds = 0.9) {
    const to = homePose();
    flight = { t: 0, seconds, from: camera.position.clone(), fromTarget: controls.target.clone(), to };
  }
  const correction = new THREE.Vector3();
  function keepInPanBox() {
    correction.copy(controls.target).clamp(PAN_BOX.min, PAN_BOX.max).sub(controls.target);
    controls.target.add(correction);
    camera.position.add(correction);
  }
  window.addEventListener('resize', () => {
    measure();
    flight = null;
    jumpHome();
  });
  // The panels change size when the web fonts arrive: frame again, without waiting for them.
  document.fonts.ready.then(() => { measure(); jumpHome(); });
  controls.addEventListener('start', () => { flight = null; });

  // A tap on one half of the tray throws the dice of that side. A drag orbits.
  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let press = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    press = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, at: e.timeStamp } : null;
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!press || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8 || e.timeStamp - press.at > 400) return;
    raycaster.setFromCamera(new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2), camera);
    const hit = raycaster.ray.intersectPlane(ground, new THREE.Vector3());
    if (hit && Math.abs(hit.x) < OUTER.x && Math.abs(hit.z) < OUTER.z) throwSide(hit.x < 0 ? 'attack' : 'defence');
  });

  // The first touch anywhere opens the audio, so the first throw is already heard.
  window.addEventListener('pointerup', () => sound.unlock(), { once: true });

  // ---- warm-up behind the loader ----
  ui.render();
  measure();
  jumpHome();
  show.update(0);
  for (const side of SIDES) {
    simulateThrow(side === 'attack' ? -1 : 1, MAX_DICE); // the first throw must not wait for the JIT
    sparks[side].update(0);
  }
  const render = () => post.render();
  // Small frames while the shaders compile: the same pipelines, a fraction of the pixels.
  renderer.setPixelRatio(window.devicePixelRatio / 4);
  await precompile(renderer, {
    scene, render,
    groups: [
      ['Stretching the felt', [table.floor]],
      ['Oiling the walnut', [table.frame]],
      ['Polishing the brass', [table.trim]],
      ['Casting the dice', [diceGroup]],
      ['Striking the sparks', [effects]],
    ],
  });
  renderer.setPixelRatio(window.devicePixelRatio);
  await warmUp(renderer, [['Turning on the lamps', render]]);

  // ---- frame loop ----
  const timer = new THREE.Timer();
  let seconds = 0;
  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    seconds += dt;
    show.update(dt);
    table.waves.update(dt);
    for (const side of SIDES) {
      sparks[side].update(dt);
      // The strip of a side that still has to throw breathes.
      const waiting = round.phase === 'throwing' && round.status(side) === 'ready';
      const goal = waiting ? 1.25 + Math.sin(seconds * 3.2) * 0.45 : 0.6;
      table.strips[side].value += (goal - table.strips[side].value) * (1 - Math.exp(-dt * 6));
    }
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.seconds);
      const k = flight.t * flight.t * (3 - 2 * flight.t);
      camera.position.lerpVectors(flight.from, flight.to.position, k);
      controls.target.lerpVectors(flight.fromTarget, flight.to.target, k);
      if (flight.t === 1) flight = null;
    }
    controls.update();
    keepInPanBox();
    post.render();
  }

  // Pause when hidden, with no dt jump on return.
  let loaded = false;
  function run() {
    timer.reset();
    frame();
    document.body.classList.add('scene-ready');
    if (!loaded) {
      loaded = true;
      loader.ready();
    }
    renderer.setAnimationLoop(frame);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      renderer.setAnimationLoop(null);
    } else {
      sound.wake();
      run();
    }
  });
  if (!document.hidden) run();
}

start().catch((error) => {
  loader.fail(new Error(`${loader.label}: ${error?.message ?? error}`));
  console.error('[battle-dice]', error);
});
