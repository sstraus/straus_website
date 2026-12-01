import * as THREE from 'three/webgpu';
import { color, mix, screenUV } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createPipeline } from './post.js';
import { createMotion, response, NATURAL_FREQUENCY, VISUAL_SCALE } from './physics.js';

const $ = id => document.getElementById(id);
const TOWER_HEIGHT = 7.2;
const FLOORS = 24;
const PRESETS = {
  Breeze: { frequency: 0.13, strength: 25, kind: 'wind' },
  Typhoon: { frequency: 0.235, strength: 85, kind: 'wind' },
  Earthquake: { frequency: 0.245, strength: 68, kind: 'earthquake' },
  Resonance: { frequency: NATURAL_FREQUENCY, strength: 60, kind: 'wind' },
};
const clamp = THREE.MathUtils.clamp;
const glass = new THREE.MeshPhysicalNodeMaterial({ color: 0x5c9caf, metalness: 0.28, roughness: 0.16, transmission: 0.35, transparent: true, opacity: 0.74, side: THREE.DoubleSide });
const paleGlass = new THREE.MeshPhysicalNodeMaterial({ color: 0xb9dbe1, metalness: 0.16, roughness: 0.21, transmission: 0.35, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
const steel = new THREE.MeshStandardNodeMaterial({ color: 0x69818a, metalness: 0.8, roughness: 0.23 });
const darkSteel = new THREE.MeshStandardNodeMaterial({ color: 0x294e5d, metalness: 0.66, roughness: 0.32 });
const copper = new THREE.MeshStandardNodeMaterial({ color: 0xb98b6e, metalness: 0.8, roughness: 0.24 });
const groundMat = new THREE.MeshStandardNodeMaterial({ color: 0xb4cbd0, roughness: 0.84 });

function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(x, y, z);
  item.castShadow = true;
  item.receiveShadow = true;
  parent.add(item);
  return item;
}
function bar(parent, length, material, radius = 0.018) {
  return mesh(new THREE.CylinderGeometry(radius, radius, length, 7), material, parent);
}
function lineBetween(object, a, b) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  object.position.copy(va).add(vb).multiplyScalar(0.5);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  object.scale.y = va.distanceTo(vb);
}

function makeTower(scene, x, hasDamper) {
  const root = new THREE.Group();
  root.position.x = x;
  scene.add(root);
  const floors = [];
  const height = TOWER_HEIGHT / FLOORS;
  const exterior = [];
  for (let i = 0; i < FLOORS; i++) {
    const group = new THREE.Group();
    group.position.y = (i + 0.5) * height;
    root.add(group);
    const isCutaway = hasDamper && i >= FLOORS - 4;
    if (!isCutaway) {
      const pane = mesh(new THREE.BoxGeometry(1.24, height * 0.94, 1.05), i % 5 === 0 ? paleGlass : glass, group);
      exterior.push(pane);
      for (const side of [-1, 1]) mesh(new THREE.BoxGeometry(0.025, height, 1.075), darkSteel, group, side * 0.625);
    } else {
      for (const side of [-1, 1]) for (const depth of [-1, 1]) {
        mesh(new THREE.BoxGeometry(0.026, height, 0.026), steel, group, side * 0.61, 0, depth * 0.53);
      }
    }
    mesh(new THREE.BoxGeometry(1.32, 0.028, 1.12), steel, group, 0, -height / 2);
    if (i % 4 === 0) mesh(new THREE.BoxGeometry(1.35, 0.033, 1.14), darkSteel, group, 0, height / 2);
    floors.push(group);
  }
  const crown = new THREE.Group();
  root.add(crown);
  mesh(new THREE.BoxGeometry(1.42, 0.12, 1.22), steel, crown, 0, TOWER_HEIGHT + 0.08);
  mesh(new THREE.BoxGeometry(0.53, 0.23, 0.54), paleGlass, crown, 0, TOWER_HEIGHT + 0.25);
  mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.65, 8), darkSteel, crown, 0, TOWER_HEIGHT + 0.65);
  const roofMarker = mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicNodeMaterial({ color: hasDamper ? 0x078da1 : 0xe4785a }), crown, 0, TOWER_HEIGHT + 0.14, 0.63);
  roofMarker.userData.tower = hasDamper ? 'damped' : 'rigid';
  roofMarker.userData.hotspot = true;
  const damper = hasDamper ? new THREE.Group() : null;
  let sphere;
  if (damper) {
    crown.add(damper);
    damper.position.y = TOWER_HEIGHT - 0.53;
    sphere = mesh(new THREE.SphereGeometry(0.43, 40, 28), copper, damper);
    sphere.userData.hotspot = true;
    sphere.userData.tower = 'damper';
    for (const side of [-1, 1]) for (const depth of [-1, 1]) {
      const cable = bar(damper, 1, steel, 0.009);
      lineBetween(cable, [side * 0.2, 0.28, depth * 0.2], [side * 0.39, 0.98, depth * 0.39]);
    }
    for (const side of [-1, 1]) {
      const hydraulic = bar(damper, 1, darkSteel, 0.035);
      lineBetween(hydraulic, [side * 0.3, -0.25, 0], [side * 0.58, -0.56, 0]);
      const rod = bar(damper, 1, copper, 0.012);
      lineBetween(rod, [side * 0.39, -0.35, 0], [side * 0.58, -0.56, 0]);
    }
  }
  const trail = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 100 }, () => new THREE.Vector3(x, TOWER_HEIGHT + .3, .12))), new THREE.LineBasicMaterial({ color: hasDamper ? 0x078da1 : 0xe4785a, transparent: true, opacity: 0.6 }));
  scene.add(trail);
  const history = [];
  function update(xRoof, xMass, time, xray) {
    floors.forEach((floor, i) => { const fraction = (i + .5) / FLOORS; floor.position.x = xRoof * VISUAL_SCALE * fraction ** 2; });
    crown.position.x = xRoof * VISUAL_SCALE;
    if (damper) damper.position.x = clamp((xMass - xRoof) * VISUAL_SCALE, -0.85, 0.85);
    exterior.forEach(pane => { pane.material = xray ? paleGlass : glass; pane.visible = !xray || (Math.floor(pane.parent.position.y / height) % 5 === 0); });
    if (history.length === 0 || time - history.at(-1).t > .045) {
      history.push({ t: time, x: x + xRoof * VISUAL_SCALE });
      if (history.length > 100) history.shift();
      const points = history.map((point, i) => new THREE.Vector3(point.x, TOWER_HEIGHT + .38 + i * .004, .06));
      trail.geometry.dispose();
      trail.geometry = new THREE.BufferGeometry().setFromPoints(points);
    }
  }
  return { root, crown, damper, sphere, roofMarker, update };
}

function addCity(scene) {
  mesh(new THREE.PlaneGeometry(200, 200), groundMat, scene).rotation.x = -Math.PI / 2;
  const podium = mesh(new THREE.BoxGeometry(12.5, .18, 5), new THREE.MeshStandardNodeMaterial({ color: 0xdee9e9, roughness: .63 }), scene, 0, .05, 0);
  podium.receiveShadow = true;
  const lineMat = new THREE.MeshBasicNodeMaterial({ color: 0x7da5ad });
  for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) {
    if (Math.abs(i) <= 1 && Math.abs(j) <= 1) continue;
    const h = .25 + ((i * i + j * 3 + 17) % 5) * .12;
    mesh(new THREE.BoxGeometry(.35, h, .4), paleGlass, scene, i * 2.2, h / 2, j * 1.8 - 3);
  }
  for (const x of [-3.8, 3.8]) {
    mesh(new THREE.RingGeometry(.9, .91, 80), lineMat, scene, x, .147, 0).rotation.x = -Math.PI / 2;
    mesh(new THREE.RingGeometry(1.12, 1.125, 80), lineMat, scene, x, .148, 0).rotation.x = -Math.PI / 2;
  }
  const cloudMat = new THREE.MeshBasicNodeMaterial({ color: 0xffffff, transparent: true, opacity: .44, depthWrite: false });
  const clouds = [];
  for (let i = 0; i < 12; i++) {
    const cloud = new THREE.Group();
    cloud.position.set(-15 + i * 2.8, 6.6 + (i % 4) * .85, -9 - (i % 3) * 2);
    for (let n = 0; n < 4; n++) mesh(new THREE.SphereGeometry(.5 + .11 * n, 12, 8), cloudMat, cloud, n * .4, n % 2 * .11, 0).scale.y = .35;
    scene.add(cloud); clouds.push(cloud);
  }
  return clouds;
}

function drawPlot(canvas, samples) {
  const rect = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio, 2);
  const w = Math.max(1, Math.floor(rect.width * ratio)), h = Math.max(1, Math.floor(rect.height * ratio));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, w, h);
  context.strokeStyle = '#bed3d8'; context.lineWidth = 1; context.beginPath(); context.moveTo(0, h / 2); context.lineTo(w, h / 2); context.stroke();
  const peak = Math.max(.035, ...samples.flatMap(s => [Math.abs(s[0]), Math.abs(s[1])]));
  for (const [index, shade] of [[0, '#ea7959'], [1, '#008da3']]) {
    context.strokeStyle = shade; context.lineWidth = 2 * ratio; context.beginPath();
    samples.forEach((sample, i) => { const x = i / Math.max(1, samples.length - 1) * w, y = h / 2 - sample[index] / peak * h * .4; if (i) context.lineTo(x, y); else context.moveTo(x, y); });
    context.stroke();
  }
}

async function start() {
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: new URLSearchParams(location.search).has('webgl') });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.4;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('stage').appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.backgroundNode = mix(color(0xe2f1f6), color(0x91bdca), screenUV.y);
  scene.fog = new THREE.FogExp2(0xd4eaf0, .017);
  const camera = new THREE.PerspectiveCamera(35, 1, .1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 3; controls.maxDistance = 35;
  controls.maxPolarAngle = Math.PI * .48;
  controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
  controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
  const overview = { position: new THREE.Vector3(10, 7.8, 23), target: new THREE.Vector3(0, 3.7, 0) };
  camera.position.copy(overview.position); controls.target.copy(overview.target); controls.update();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x85aab3, 2.8));
  const sun = new THREE.DirectionalLight(0xffffff, 3.2);
  sun.position.set(-5, 12, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -15; sun.shadow.camera.right = 15; sun.shadow.camera.top = 15; sun.shadow.camera.bottom = -15;
  scene.add(sun);
  const clouds = addCity(scene);
  const rigidTower = makeTower(scene, -3.8, false);
  const dampedTower = makeTower(scene, 3.8, true);
  await renderer.init();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .03).texture;
  scene.environmentIntensity = .45;
  const post = createPipeline(renderer, scene, camera);
  post.focus.value = 19;
  post.bloom.strength.value = .18;
  const rigid = createMotion({ damper: false }), damped = createMotion({ damper: true });
  const state = { ...PRESETS.Resonance, xray: false, drag: 0, t: 0 };
  let previous = 0, accumulator = 0, cameraFlight = null, plotClock = 0;
  const samples = [];
  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  const targets = [rigidTower.roofMarker, dampedTower.roofMarker, dampedTower.sphere];
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < 650 ? 48 : 35;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  function fly(position, target) { cameraFlight = { from: camera.position.clone(), fromTarget: controls.target.clone(), to: position, target, progress: 0 }; }
  function pointAt(event) {
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(targets)[0];
  }
  function updateMeasurements() {
    const acceleration = .0006 + state.strength / 100 * .006;
    const options = { forcing: state.kind, acceleration };
    const reference = response(state.frequency, { ...options, damper: false });
    const controlled = response(state.frequency, { ...options, damper: true });
    const reduction = clamp((1 - controlled.roof / reference.roof) * 100, -999, 100);
    $('rigid-value').textContent = `${(reference.roof * 100).toFixed(1)} cm`;
    $('damped-value').textContent = `${(controlled.roof * 100).toFixed(1)} cm`;
    $('reduction-value').textContent = `${Math.round(reduction)}%`;
    $('live').textContent = reduction > 0 ? `At ${state.frequency.toFixed(2)} Hz, the hidden mass cuts the roof's steady-state sway by ${Math.round(reduction)}%.` : `At ${state.frequency.toFixed(2)} Hz, this tuning does not reduce the steady-state sway.`;
    $('frequency-output').textContent = `${state.frequency.toFixed(2)} Hz`;
    $('strength-output').textContent = `${state.strength}%`;
    $('mode-tag').textContent = state.kind === 'wind' ? 'WIND' : 'GROUND MOTION';
  }
  function choosePreset(name) {
    Object.assign(state, PRESETS[name]);
    $('strength').value = state.strength; $('frequency').value = state.frequency;
    document.querySelectorAll('[data-preset]').forEach(b => b.classList.toggle('active', b.dataset.preset === name));
    rigid.state = [0, 0, 0, 0]; damped.state = [0, 0, 0, 0];
    samples.length = 0; updateMeasurements();
  }
  document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => choosePreset(b.dataset.preset)));
  $('strength').addEventListener('input', e => { state.strength = Number(e.target.value); document.querySelectorAll('[data-preset]').forEach(b => b.classList.remove('active')); updateMeasurements(); });
  $('frequency').addEventListener('input', e => { state.frequency = Number(e.target.value); document.querySelectorAll('[data-preset]').forEach(b => b.classList.remove('active')); updateMeasurements(); });
  $('xray').addEventListener('click', () => { state.xray = !state.xray; $('xray').classList.toggle('on', state.xray); $('xray span').textContent = state.xray ? 'ON' : 'OFF'; });
  const openEssay = () => { $('essay').hidden = false; };
  $('about').addEventListener('click', openEssay);
  $('essay-close').addEventListener('click', () => { $('essay').hidden = true; });
  $('spec-close').addEventListener('click', () => { $('spec').hidden = true; fly(overview.position.clone(), overview.target.clone()); });
  $('back-camera').addEventListener('click', () => { $('spec').hidden = true; fly(overview.position.clone(), overview.target.clone()); });
  addEventListener('keydown', e => { if (e.key === '?') openEssay(); if (e.key === 'Escape') { $('essay').hidden = true; $('spec').hidden = true; } });
  let dragging = false, lastX = 0, moved = false;
  renderer.domElement.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    dragging = true; moved = false; lastX = e.clientX;
    controls.enabled = false;
    renderer.domElement.setPointerCapture(e.pointerId);
  });
  renderer.domElement.addEventListener('pointermove', e => {
    const hit = pointAt(e);
    renderer.domElement.style.cursor = hit ? 'pointer' : dragging ? 'ew-resize' : 'grab';
    const tooltip = $('tooltip');
    if (hit && !dragging) {
      const id = hit.object.userData.tower;
      const values = id === 'rigid' ? rigid.state : damped.state;
      const roof = values[0];
      const acceleration = Math.abs((id === 'rigid' ? rigid : damped).parameters.k * roof) / 9.81 * 1000;
      tooltip.innerHTML = `<strong>${id === 'damper' ? 'TUNED MASS DAMPER' : id.toUpperCase() + ' ROOF'}</strong><br>Roof drift ${Math.abs(roof * 100).toFixed(1)} cm<br>Acceleration ${acceleration.toFixed(2)} milli-g${id === 'damper' ? `<br>Damper stroke ${Math.abs((values[2] - roof) * 100).toFixed(1)} cm` : ''}<br>Click to inspect the damper`;
      tooltip.style.left = `${Math.min(e.clientX + 18, innerWidth - 210)}px`;
      tooltip.style.top = `${Math.min(e.clientY + 18, innerHeight - 130)}px`;
      tooltip.hidden = false;
    } else tooltip.hidden = true;
    if (dragging) { const dx = e.clientX - lastX; if (Math.abs(dx) > 1) moved = true; state.drag = clamp(state.drag + dx * .00014, -.025, .025); lastX = e.clientX; }
  });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!dragging) return;
    dragging = false; controls.enabled = true;
    if (!moved && pointAt(e)?.object.userData.hotspot) {
      $('spec').hidden = false; state.xray = true; $('xray').classList.add('on'); $('xray span').textContent = 'ON';
      fly(new THREE.Vector3(5.3, 7.6, 4.5), new THREE.Vector3(3.8, 6.45, 0));
    }
  });
  renderer.domElement.addEventListener('pointercancel', () => { dragging = false; controls.enabled = true; });
  updateMeasurements();
  $('loading').style.opacity = 0;
  setTimeout(() => { $('loading').hidden = true; }, 850);
  function frame(ms) {
    const dt = Math.min((ms - (previous || ms)) / 1000, .05); previous = ms;
    accumulator += dt;
    const step = 1 / 240;
    while (accumulator >= step) {
      state.t += step;
      const strength = .0006 + state.strength / 100 * .006;
      const drive = Math.sin(2 * Math.PI * state.frequency * state.t) * strength;
      const shake = state.drag;
      const wind = state.kind === 'wind' ? drive : 0;
      const ground = state.kind === 'earthquake' ? drive + shake : shake;
      rigid.step(step, wind, ground);
      damped.step(step, wind, ground);
      state.drag *= Math.exp(-step * 8);
      accumulator -= step;
    }
    rigidTower.update(rigid.state[0], 0, state.t, false);
    dampedTower.update(damped.state[0], damped.state[2], state.t, state.xray);
    $('stroke-value').textContent = `${(Math.abs(damped.state[2] - damped.state[0]) * 100).toFixed(1)} cm`;
    clouds.forEach((cloud, i) => { cloud.position.x += dt * (.05 + i * .003); if (cloud.position.x > 17) cloud.position.x = -17; });
    plotClock += dt;
    if (plotClock > 1 / 25) { plotClock = 0; samples.push([rigid.state[0] * 100, damped.state[0] * 100]); if (samples.length > 150) samples.shift(); drawPlot($('plot'), samples); }
    if (cameraFlight) {
      cameraFlight.progress = Math.min(1, cameraFlight.progress + dt / 1.15);
      const k = cameraFlight.progress ** 2 * (3 - 2 * cameraFlight.progress);
      camera.position.lerpVectors(cameraFlight.from, cameraFlight.to, k);
      controls.target.lerpVectors(cameraFlight.fromTarget, cameraFlight.target, k);
      if (cameraFlight.progress >= 1) cameraFlight = null;
    }
    controls.update();
    post.render();
  }
  renderer.setAnimationLoop(frame);
}
start().catch(error => { $('loading').textContent = `SCENE COULD NOT START: ${error.message}`; console.error(error); });
