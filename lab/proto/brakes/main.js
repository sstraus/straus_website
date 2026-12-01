import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createState, stepBraking } from './physics.js';
import { createBrakeAssembly } from './model.js';
import { createPipeline } from './post.js';

const $ = (id) => document.getElementById(id);
const presets = {
  gentle: { speed: 50, pressure: 35, grade: 0 },
  motorway: { speed: 130, pressure: 65, grade: 0 },
  mountain: { speed: 70, pressure: 24, grade: 0.06 },
  emergency: { speed: 100, pressure: 100, grade: 0 },
};
const notes = {
  'Friction wheel': 'The same 1,500 kg vehicle starts both trials at the same speed. Its kinetic energy scales with speed squared.',
  'Regenerative wheel': 'The driven wheel turns the motor rotor. The control system requests negative motor torque.',
  'Ventilated disc': 'Two rotor faces are separated by cooling vanes. Air passes through them as the wheel turns.',
  'Caliper and hydraulic piston': 'Hydraulic pressure moves the piston and clamps the pads onto the rotating disc.',
  'Brake pads': 'The pads convert mechanical work into heat where they rub the disc.',
  'Motor and generator': 'The spinning rotor crosses the stator magnetic field and generates electric power.',
  Inverter: 'Power electronics control the motor current and deliver DC power to the battery.',
  'Battery modules': 'Chemical storage receives part of the recovered energy. Acceptance limits the maximum input power.',
};
const wh = (joules) => Math.round(joules / 3600);
const clamp = THREE.MathUtils.clamp;

async function start() {
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: location.search.includes('webgl') });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('stage').appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe7ecec);
  scene.fog = new THREE.Fog(0xe7ecec, 13, 28);
  const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 50);
  camera.position.set(0, 1.15, 11.8);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, -0.38, 0);
  controls.enableDamping = true;
  controls.minDistance = 3.8;
  controls.maxDistance = 20;
  controls.maxPolarAngle = Math.PI * 0.73;
  controls.update();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xa8b9b5, 2.8));
  const key = new THREE.DirectionalLight(0xffffff, 4.5);
  key.position.set(-3, 7, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -8;
  key.shadow.camera.right = 8;
  key.shadow.camera.top = 7;
  key.shadow.camera.bottom = -7;
  key.shadow.bias = -0.0001;
  scene.add(key);
  const rimLight = new THREE.PointLight(0x67d6db, 90, 10);
  rimLight.position.set(4, 2, -2);
  scene.add(rimLight);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0xd9e4e2, roughness: 0.83 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.05;
  floor.receiveShadow = true;
  scene.add(floor);
  const grid = new THREE.GridHelper(20, 20, 0xaebfc0, 0xc9d7d6);
  grid.position.y = -3.035;
  grid.material.transparent = true;
  grid.material.opacity = 0.22;
  scene.add(grid);
  const left = createBrakeAssembly(scene, -2.2, false);
  const right = createBrakeAssembly(scene, 1.35, true);
  const heatLight = new THREE.PointLight(0xff5930, 0, 3.5);
  heatLight.position.set(-1.5, 0.4, 0.7);
  scene.add(heatLight);
  const heatWaves = Array.from({ length: 3 }, (_, i) => {
    const material = new THREE.MeshBasicMaterial({ color: 0xffa55e, transparent: true, opacity: 0,
      depthWrite: false, side: THREE.DoubleSide });
    const wave = new THREE.Mesh(new THREE.TorusGeometry(0.92 + i * 0.12, 0.006, 6, 72), material);
    wave.position.set(-2.2, 0.2, 0.85 + i * 0.07);
    scene.add(wave);
    return wave;
  });

  const streakMaterial = new THREE.MeshBasicMaterial({ color: 0x49c5c7, transparent: true, opacity: 0.8 });
  const streaks = Array.from({ length: 20 }, (_, i) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.025 + i % 3 * 0.008, 8, 8), streakMaterial.clone());
    scene.add(dot);
    return dot;
  });
  const sparks = Array.from({ length: 16 }, (_, i) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.011 + i % 4 * 0.006, 6, 6),
      new THREE.MeshBasicMaterial({ color: i % 3 ? 0xff8c37 : 0xffdb92, transparent: true, opacity: 0 }));
    scene.add(dot);
    return dot;
  });

  await renderer.init();
  const post = createPipeline(renderer, scene, camera);
  const state = { sim: createState(50), initial: createState(50), held: false, exploded: false, explodeAmount: 0, grade: 0, time: 0 };
  let flight = null;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const allParts = [...left.parts.values(), ...right.parts.values()];
  let downPoint = null;

  function reset() {
    const preset = presets[$('preset').value];
    state.sim = createState(preset.speed);
    state.initial = createState(preset.speed);
    state.grade = preset.grade;
    state.held = false;
    $('brake').classList.remove('held');
    $('pressure').value = preset.pressure;
    $('pressure-value').textContent = `${preset.pressure}%`;
    updateUI();
  }
  function updateUI() {
    const s = state.sim;
    $('speed').textContent = Math.round(s.speedMps * 3.6);
    $('temperature').textContent = Math.round(s.discTempC);
    $('recovered').textContent = wh(s.recoveredJ);
    const total = state.initial.kineticJ + s.gravityJ;
    $('energy-total').textContent = `${wh(total)} Wh available`;
    const denominator = Math.max(total, 1);
    $('heat-bar').style.width = `${s.regenHeatJ / denominator * 100}%`;
    $('charge-bar').style.width = `${s.recoveredJ / denominator * 100}%`;
    $('loss-bar').style.width = `${s.lossesJ / denominator * 100}%`;
    $('heat-wh').textContent = `${wh(s.regenHeatJ)} Wh`;
    $('charge-wh').textContent = `${wh(s.recoveredJ)} Wh`;
    $('loss-wh').textContent = `${wh(s.lossesJ)} Wh`;
    $('live').textContent = s.speedMps < 0.15
      ? `Stopped. The disc-only brake released ${wh(s.discHeatJ)} Wh as heat; regeneration stored ${wh(s.recoveredJ)} Wh.`
      : state.held
        ? `${Math.round(s.regenPowerW / 1000)} kW at the generator · ${Math.round(s.frictionPowerW / 1000)} kW still reaches the regen-side discs.`
        : 'Press and hold the pedal to follow the energy.';
  }
  function hold(value) {
    state.held = value;
    $('brake').classList.toggle('held', value);
    updateUI();
  }
  function flyTo(object) {
    const center = new THREE.Vector3();
    object.getWorldPosition(center);
    flight = {
      from: camera.position.clone(), targetFrom: controls.target.clone(),
      to: center.clone().add(new THREE.Vector3(0.75, 0.5, 3.1)), targetTo: center, t: 0,
    };
  }
  function selectPart(name, group) {
    $('card-title').textContent = name;
    $('card-body').textContent = notes[name];
    const s = state.sim;
    const rows = name === 'Ventilated disc'
      ? [['Disc-only face', `${Math.round(s.discTempC)} °C`], ['Regen-side face', `${Math.round(s.regenDiscTempC)} °C`]]
      : name === 'Motor and generator' || name === 'Inverter'
        ? [['Generated power', `${Math.round(s.regenPowerW / 1000)} kW`], ['Energy returned', `${wh(s.recoveredJ)} Wh`]]
        : [['Speed', `${Math.round(s.speedMps * 3.6)} km/h`], ['Energy returned', `${wh(s.recoveredJ)} Wh`]];
    $('card-numbers').replaceChildren(...rows.map(([key, value]) => {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = key;
      dd.textContent = value;
      row.append(dt, dd);
      return row;
    }));
    $('card').hidden = false;
    $('essay').hidden = true;
    flyTo(group);
  }
  function hitAt(clientX, clientY) {
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.set((clientX - bounds.left) / bounds.width * 2 - 1, -(clientY - bounds.top) / bounds.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(allParts, true)[0];
    let object = hit?.object;
    while (object && !object.userData.part) object = object.parent;
    return object;
  }
  renderer.domElement.addEventListener('pointermove', (event) => {
    const object = hitAt(event.clientX, event.clientY);
    const tip = $('tooltip');
    if (!object) { tip.hidden = true; return; }
    const s = state.sim;
    let live = `${Math.round(s.speedMps * 3.6)} km/h`;
    if (object.userData.part === 'Ventilated disc') {
      const center = new THREE.Vector3();
      object.getWorldPosition(center);
      live = `${Math.round(center.x < 0 ? s.discTempC : s.regenDiscTempC)} °C`;
    }
    if (object.userData.part === 'Motor and generator') live = `${Math.round(s.regenPowerW / 1000)} kW`;
    if (object.userData.part === 'Battery modules') live = `${wh(s.recoveredJ)} Wh stored`;
    tip.textContent = `${object.userData.part} · ${live}`;
    tip.style.left = `${event.clientX + 16}px`;
    tip.style.top = `${event.clientY + 16}px`;
    tip.hidden = false;
  });
  renderer.domElement.addEventListener('pointerleave', () => { $('tooltip').hidden = true; });
  renderer.domElement.addEventListener('pointerdown', (event) => { downPoint = [event.clientX, event.clientY]; });
  renderer.domElement.addEventListener('pointerup', (event) => {
    if (!downPoint || Math.hypot(event.clientX - downPoint[0], event.clientY - downPoint[1]) > 5) return;
    const object = hitAt(event.clientX, event.clientY);
    if (object) selectPart(object.userData.part, object);
  });
  $('preset').addEventListener('change', reset);
  $('pressure').addEventListener('input', () => { $('pressure-value').textContent = `${$('pressure').value}%`; });
  $('brake').addEventListener('pointerdown', (event) => { event.preventDefault(); $('brake').setPointerCapture(event.pointerId); hold(true); });
  $('brake').addEventListener('pointerup', () => hold(false));
  $('brake').addEventListener('pointercancel', () => hold(false));
  $('reset').addEventListener('click', reset);
  $('explode').addEventListener('click', () => { state.exploded = !state.exploded; $('explode').textContent = state.exploded ? '◎ Assemble parts' : '◎ Explode parts'; });
  $('about').addEventListener('click', () => { $('essay').hidden = false; $('card').hidden = true; });
  $('essay-close').addEventListener('click', () => { $('essay').hidden = true; });
  $('card-close').addEventListener('click', () => { $('card').hidden = true; });
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && event.target.tagName !== 'BUTTON' && event.target.tagName !== 'SELECT') { event.preventDefault(); hold(true); }
    if (event.code === 'Escape') { $('essay').hidden = true; $('card').hidden = true; }
  });
  window.addEventListener('keyup', (event) => { if (event.code === 'Space') hold(false); });
  window.addEventListener('blur', () => hold(false));
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < 700 ? 62 : 37;
    camera.position.z = w < 700 ? Math.max(camera.position.z, 12.5) : camera.position.z;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();
  reset();
  await renderer.compileAsync(scene, camera);
  post.render();
  $('loader').classList.add('done');
  let previous = performance.now();
  function frame(now) {
    const dt = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    state.time += dt;
    if (state.held && state.sim.speedMps > 0) {
      state.sim = stepBraking(state.sim, { pressure: Number($('pressure').value) / 100, dt, grade: state.grade });
      updateUI();
    }
    const speed = state.sim.speedMps;
    const rotation = speed * dt / 0.42;
    left.wheel.rotation.z -= rotation;
    right.wheel.rotation.z -= rotation;
    left.disc.rotation.z -= rotation;
    right.disc.rotation.z -= rotation;
    if (right.motor) right.motor.userData.rotor.rotation.z -= rotation * 2.4;
    const brakePower = state.held ? Number($('pressure').value) / 100 * 8 * 1500 * speed : 0;
    const glow = clamp((state.sim.discTempC - 60) / 400 + brakePower / 300000, 0, 1);
    left.discMaterial.emissiveIntensity = glow * 2.4;
    right.discMaterial.emissiveIntensity = clamp((state.sim.regenDiscTempC - 70) / 420, 0, 1) * 2.4;
    heatLight.intensity = glow * 15;
    heatWaves.forEach((wave, i) => {
      wave.scale.setScalar(1 + 0.04 * Math.sin(state.time * 5 + i * 2));
      wave.position.y = 0.2 + 0.025 * Math.sin(state.time * 6 + i * 1.7);
      wave.material.opacity = glow * (0.13 - i * 0.025);
    });
    const active = state.held && speed > 0 && state.sim.regenPowerW > 500;
    streaks.forEach((dot, i) => {
      const t = (state.time * (0.7 + state.sim.regenPowerW / 150000) + i / streaks.length) % 1;
      const a = t < 0.5 ? t * 2 : (t - 0.5) * 2;
      dot.position.set(t < 0.5 ? 2.25 + a * 0.76 : 3.01 - a * 1.6,
        t < 0.5 ? 0.25 - a * 0.8 : -0.55 - a * 1.04,
        0.12 + Math.sin(i * 2.5) * 0.10);
      dot.material.opacity = active ? 0.3 + 0.6 * Math.sin(Math.PI * t) : 0;
    });
    sparks.forEach((dot, i) => {
      const t = (state.time * 3 + i * 0.217) % 1;
      dot.position.set(-1.52 + t * (0.3 + i % 4 * 0.07), 0.35 - t * 0.4 + Math.sin(i * 7) * 0.05, 0.9 + t * 0.5);
      dot.material.opacity = state.held && Number($('pressure').value) > 75 && speed > 8 ? (1 - t) * 0.95 : 0;
    });
    state.explodeAmount += ((state.exploded ? 1 : 0) - state.explodeAmount) * Math.min(1, dt * 4);
    for (const assembly of [left, right]) for (const item of assembly.exploded) {
      const base = item.base || new THREE.Vector3();
      item.object.position.copy(base).addScaledVector(new THREE.Vector3(...item.axis), state.explodeAmount);
    }
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / 0.9);
      const smooth = flight.t * flight.t * (3 - 2 * flight.t);
      camera.position.lerpVectors(flight.from, flight.to, smooth);
      controls.target.lerpVectors(flight.targetFrom, flight.targetTo, smooth);
      if (flight.t === 1) flight = null;
    }
    controls.update();
    post.focus.value = camera.position.distanceTo(controls.target);
    post.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start().catch((error) => {
  $('loader').textContent = `The 3D scene could not start: ${error.message}`;
  console.error(error);
});
