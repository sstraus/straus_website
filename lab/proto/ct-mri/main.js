import * as THREE from 'three/webgpu';
import { color, mix, screenUV } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCT, createMRI } from './model.js';
import { createPipeline } from './post.js';
import { makePhantom, radon, reconstruct, encodeKSpace, addKSpaceLine, larmorMHz, relaxation } from './physics.js';

const $ = (id) => document.getElementById(id);
const CT_N = 48, CT_VIEWS = 96, MRI_N = 24;
const angles = Array.from({ length: CT_VIEWS }, (_, i) => i * Math.PI * 2 / CT_VIEWS);
const phantom = makePhantom(CT_N);
const projections = radon(phantom, CT_N, angles);
const mriTissue = makePhantom(MRI_N).map((v) => v > 0.85 ? 0.09 : v < 0.25 ? (v ? 0.95 : 0) : 0.72);
const encoded = encodeKSpace(mriTissue, MRI_N);
const kOrder = [0];
for (let i = 1; i <= MRI_N / 2; i++) {
  kOrder.push(i);
  if (i !== MRI_N - i) kOrder.push(MRI_N - i);
}

function paint(canvas, pixels, width, height, palette = 'scan', max = 1) {
  const ctx = canvas.getContext('2d');
  const data = ctx.createImageData(width, height);
  for (let i = 0; i < pixels.length; i++) {
    const v = Math.max(0, Math.min(1, pixels[i] / max));
    const j = i * 4;
    if (palette === 'signal') {
      data.data[j] = 9 + 108 * v;
      data.data[j + 1] = 35 + 180 * v;
      data.data[j + 2] = 51 + 194 * v;
    } else {
      data.data[j] = 10 + 237 * v;
      data.data[j + 1] = 28 + 224 * v;
      data.data[j + 2] = 39 + 211 * v;
    }
    data.data[j + 3] = 255;
  }
  const scratch = document.createElement('canvas');
  scratch.width = width; scratch.height = height;
  scratch.getContext('2d').putImageData(data, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(scratch, 0, 0, canvas.width, canvas.height);
}

async function start() {
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: location.search.includes('webgl') });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.32;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('stage').append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.backgroundNode = mix(color(0xe9f3f5), color(0xbdd9df), screenUV.y);
  scene.fog = new THREE.FogExp2(0xd4e7e9, 0.018);
  scene.add(new THREE.HemisphereLight(0xf8fdff, 0xabc8ce, 2.3));
  const key = new THREE.DirectionalLight(0xffffff, 3.1);
  key.position.set(-3, 9, 7); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -7; key.shadow.camera.right = 7;
  key.shadow.camera.top = 7; key.shadow.camera.bottom = -7;
  scene.add(key);
  const rim = new THREE.PointLight(0x72d4e9, 75, 11);
  rim.position.set(3, 4, -3); scene.add(rim);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0xd7e7e8, roughness: 0.84 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.15; floor.receiveShadow = true; scene.add(floor);
  const grid = new THREE.GridHelper(12, 24, 0x9fc6ca, 0xbed5d6);
  grid.position.y = -0.14; grid.material.transparent = true; grid.material.opacity = 0.27; scene.add(grid);
  const ct = createCT(), mri = createMRI();
  scene.add(ct.root, mri.root); mri.root.visible = false;
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 100);
  camera.position.set(5, 3.5, 9.5);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.55, 0.2); controls.enableDamping = true;
  controls.minDistance = 3.3; controls.maxDistance = 17;
  controls.maxPolarAngle = Math.PI * 0.49;
  const post = createPipeline(renderer, scene, camera);
  await renderer.init();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.24;
  $('backend').textContent = `${renderer.backend.isWebGPUBackend ? 'WEBGPU' : 'WEBGL 2'} / LIVE INSTRUMENT`;
  const state = { mode: 'ct', count: 24, playing: false, exploded: false, field: 1.5, preset: 'bone', pulse: 0, time: 0 };
  let flight = null, lastTick = 0, lastPaint = -1;
  const dataCanvas = $('data-canvas'), imageCanvas = $('image-canvas'), slider = $('amount');
  const mriImage = new Float32Array(MRI_N * MRI_N);
  let mriBuilt = 0;
  const kDisplay = new Float32Array(MRI_N * MRI_N);
  const spins = new THREE.Group(); scene.add(spins);
  const spinMat = new THREE.MeshStandardMaterial({ color: 0x69dce7, emissive: 0x0ca4b2, emissiveIntensity: 1.2, metalness: 0.15 });
  for (let i = 0; i < 18; i++) {
    const arrow = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.19, 8), spinMat);
    shaft.position.y = 0.095;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.095, 8), spinMat);
    tip.position.y = 0.23;
    arrow.add(shaft, tip);
    const row = Math.floor(i / 6), col = i % 6;
    arrow.position.set((col - 2.5) * 0.15, 1.6 + (row - 1) * 0.16, -1.64);
    spins.add(arrow);
  }
  spins.visible = false;
  const pulseRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.012, 8, 72), new THREE.MeshBasicMaterial({ color: 0x8a73d9, transparent: true, opacity: 0.65 }));
  pulseRing.position.set(0, 1.68, -1.35); pulseRing.visible = false; scene.add(pulseRing);

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = window.innerWidth < 680 ? 48 : 34;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  function flyTo(target, position, duration = 0.8) {
    flight = { start: camera.position.clone(), targetStart: controls.target.clone(), end: position, target, t: 0, duration };
  }
  function resetCamera() { flyTo(new THREE.Vector3(0, 1.55, 0.2), new THREE.Vector3(5, 3.5, 9.5)); }
  function renderData() {
    if (state.count === lastPaint && !state.exploded) return;
    lastPaint = state.count;
    const mriMode = state.mode === 'mri', count = state.count;
    if (!mriMode) {
      const rowSize = projections[0].length;
      const sino = new Float32Array(CT_VIEWS * rowSize);
      for (let a = 0; a < count; a++) sino.set(projections[a], a * rowSize);
      paint(dataCanvas, sino, rowSize, CT_VIEWS, 'signal', 1.5);
      const image = reconstruct(projections.slice(0, count), angles.slice(0, count), CT_N);
      // The window is an image display choice, not a change to reconstruction.
      const windowed = image.map((v) => state.preset === 'bone' ? Math.max(0, (v - 0.15) * 1.1) : Math.max(0, (v - 0.12) * 1.8));
      paint(imageCanvas, windowed, CT_N, CT_N, 'scan', 0.9);
    } else {
      while (mriBuilt < count) {
        const ky = kOrder[mriBuilt];
        addKSpaceLine(mriImage, encoded, MRI_N, ky);
        for (let kx = 0; kx < MRI_N; kx++) {
          const index = ky * MRI_N + kx;
          const displayY = (ky + MRI_N / 2) % MRI_N, displayX = (kx + MRI_N / 2) % MRI_N;
          kDisplay[displayY * MRI_N + displayX] = Math.log1p(Math.hypot(encoded.real[index], encoded.imag[index]) * 60) / 3;
        }
        mriBuilt++;
      }
      if (count < mriBuilt) {
        mriImage.fill(0); kDisplay.fill(0); mriBuilt = 0; lastPaint = -1;
        return renderData();
      }
      paint(dataCanvas, kDisplay, MRI_N, MRI_N, 'signal', 1);
      const image = mriImage.map((v) => Math.max(0, v));
      paint(imageCanvas, image, MRI_N, MRI_N, 'scan', 0.95);
    }
    $('scan-index').textContent = `${String(count).padStart(3, '0')} / ${String(mriMode ? MRI_N : CT_VIEWS).padStart(3, '0')}`;
    $('progress').style.width = `${count / (mriMode ? MRI_N : CT_VIEWS) * 100}%`;
  }
  function refresh() {
    const mriMode = state.mode === 'mri';
    $('mode-ct').classList.toggle('active', !mriMode);
    $('mode-mri').classList.toggle('active', mriMode);
    $('mode-ct').setAttribute('aria-pressed', String(!mriMode));
    $('mode-mri').setAttribute('aria-pressed', String(mriMode));
    ct.root.visible = !mriMode; mri.root.visible = mriMode; spins.visible = mriMode;
    slider.max = mriMode ? MRI_N : CT_VIEWS;
    slider.value = state.count;
    slider.style.setProperty('--fill', `${(state.count - 1) / (Number(slider.max) - 1) * 100}%`);
    slider.setAttribute('aria-label', mriMode ? 'Number of MRI k-space lines' : 'Number of CT projection angles');
    $('amount-label').textContent = mriMode ? 'K-SPACE LINES' : 'NUMBER OF ANGLES';
    $('amount-value').textContent = `${state.count} / ${slider.max}`;
    $('metric-a-label').textContent = mriMode ? 'FIELD STRENGTH' : 'TUBE ANGLE';
    $('metric-b-label').textContent = mriMode ? 'LARMOR FREQUENCY' : 'VIEWS';
    $('metric-c-label').textContent = mriMode ? 'T₂ SIGNAL' : 'DOSE MODEL';
    $('metric-a').textContent = mriMode ? `${state.field.toFixed(1)} T` : `${Math.round((state.count - 1) * 360 / CT_VIEWS)}°`;
    $('metric-b').textContent = mriMode ? `${larmorMHz(state.field).toFixed(2)} MHz` : `${state.count} / ${CT_VIEWS}`;
    $('metric-c').textContent = mriMode ? `${Math.round(relaxation(state.time % 2, 0.8, 0.75).transverse * 100)}%` : `${(state.count * 0.01).toFixed(2)} mSv*`;
    $('scan-label').textContent = mriMode ? 'THE FREQUENCY MAP' : 'THE RECONSTRUCTION';
    $('data-caption').innerHTML = mriMode ? '01 / ENCODED SIGNAL <span>k-space</span>' : '01 / RAW SHADOWS <span>sinogram</span>';
    $('image-caption').innerHTML = mriMode ? '02 / BUILT IMAGE <span>inverse Fourier transform</span>' : '02 / BUILT IMAGE <span>filtered back projection</span>';
    $('panel-note').textContent = mriMode ? 'Each acquired frequency row adds information to the image.' : 'Drag the source or use the slider to collect more views.';
    $('live').textContent = mriMode
      ? `The RF pulse tips hydrogen spins; they precess at ${larmorMHz(state.field).toFixed(2)} MHz and send a fading signal back.`
      : `The X-ray tube has gathered ${state.count} shadows; bone dims the beam most, and the slice sharpens with each view.`;
    document.querySelectorAll('.presets button').forEach((button) => {
      button.classList.toggle('selected', button.dataset.preset === state.preset);
      button.textContent = mriMode ? ({ bone: '1.5 T', soft: '3 T', detail: 'Full signal' })[button.dataset.preset] : ({ bone: 'Bone', soft: 'Soft tissue', detail: 'High detail' })[button.dataset.preset];
    });
    renderData();
  }
  function setCount(count) {
    state.count = Math.max(1, Math.min(state.mode === 'mri' ? MRI_N : CT_VIEWS, Math.round(count)));
    ct.moving.rotation.z = (state.count - 1) * Math.PI * 2 / CT_VIEWS;
    refresh();
  }
  function setMode(mode) {
    if (mode === state.mode) return;
    state.mode = mode; state.playing = false; state.count = mode === 'ct' ? 24 : 1;
    state.preset = 'bone'; state.field = 1.5;
    (mode === 'ct' ? ct.bed : mri.bed).position.z = 2.4;
    state.exploded = false; mriImage.fill(0); kDisplay.fill(0); mriBuilt = 0; lastPaint = -1;
    ct.root.position.x = 0; mri.root.position.x = 0;
    mri.layers.forEach((layer) => layer.position.z = 0);
    $('animate').querySelector('span').textContent = 'Run the scan';
    $('explode').querySelector('span').textContent = 'Explode view';
    $('part-card').hidden = true;
    refresh(); resetCamera();
  }
  $('mode-ct').addEventListener('click', () => setMode('ct'));
  $('mode-mri').addEventListener('click', () => setMode('mri'));
  slider.addEventListener('input', () => { state.playing = false; setCount(Number(slider.value)); });
  $('animate').addEventListener('click', () => {
    if (state.count >= Number(slider.max)) setCount(1);
    state.playing = !state.playing;
    $('animate').querySelector('span').textContent = state.playing ? 'Pause scan' : 'Run the scan';
    if (state.mode === 'mri') state.pulse = 1;
  });
  $('explode').addEventListener('click', () => {
    state.exploded = !state.exploded;
    $('explode').querySelector('span').textContent = state.exploded ? 'Assemble view' : 'Explode view';
  });
  $('reset-camera').addEventListener('click', resetCamera);
  document.querySelectorAll('.presets button').forEach((button) => button.addEventListener('click', () => {
    state.preset = button.dataset.preset;
    if (state.mode === 'mri') state.field = button.dataset.preset === 'bone' ? 1.5 : 3;
    if (button.dataset.preset === 'detail') setCount(Number(slider.max));
    lastPaint = -1; refresh();
  }));
  $('about').addEventListener('click', () => $('essay').hidden = false);
  $('essay-close').addEventListener('click', () => $('essay').hidden = true);
  $('part-close').addEventListener('click', () => $('part-card').hidden = true);
  window.addEventListener('keydown', (event) => { if (event.key === 'Escape') { $('essay').hidden = true; $('part-card').hidden = true; } });

  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  let dragTube = false, pointerStart = null;
  function intersect(event) {
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const root = state.mode === 'ct' ? ct.root : mri.root;
    return raycaster.intersectObject(root, true).find((hit) => hit.object.userData.name);
  }
  renderer.domElement.addEventListener('pointerdown', (event) => {
    const hit = intersect(event);
    pointerStart = { x: event.clientX, y: event.clientY, downX: event.clientX, downY: event.clientY, hit };
    if (state.mode === 'ct' && hit?.object.userData.name === 'X-ray tube') {
      dragTube = true; controls.enabled = false; renderer.domElement.setPointerCapture(event.pointerId);
    }
  });
  renderer.domElement.addEventListener('pointermove', (event) => {
    if (dragTube && pointerStart) {
      const next = state.count + (event.clientX - pointerStart.x) / 4;
      if (Math.abs(event.clientX - pointerStart.x) >= 4) {
        setCount(next); pointerStart.x = event.clientX; state.playing = false;
      }
    }
    const hit = intersect(event), tooltip = $('tooltip');
    tooltip.hidden = !hit;
    if (hit) {
      const name = hit.object.userData.name;
      tooltip.textContent = `${name} · ${state.mode === 'ct' ? `${Math.round((state.count - 1) * 360 / CT_VIEWS)}° · ${(state.count * .01).toFixed(2)} mSv*` : `${state.field.toFixed(1)} T · ${larmorMHz(state.field).toFixed(2)} MHz`}`;
      tooltip.style.left = `${Math.min(window.innerWidth - 250, event.clientX + 12)}px`;
      tooltip.style.top = `${event.clientY + 14}px`;
    }
    renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
  });
  renderer.domElement.addEventListener('pointerup', (event) => {
    controls.enabled = true;
    if (pointerStart && Math.hypot(event.clientX - pointerStart.downX, event.clientY - pointerStart.downY) < 5 && pointerStart.hit) {
      const object = pointerStart.hit.object;
      $('part-title').textContent = object.userData.name;
      $('part-detail').textContent = object.userData.detail;
      $('part-card').hidden = false;
      const target = object.getWorldPosition(new THREE.Vector3());
      flyTo(target, target.clone().add(new THREE.Vector3(1.9, 1.1, 3.3)), 0.7);
    }
    dragTube = false; pointerStart = null;
  });
  renderer.domElement.addEventListener('pointerleave', () => $('tooltip').hidden = true);

  refresh();
  await renderer.compileAsync(scene, camera);
  post.render();
  $('loader').classList.add('done');
  function frame(now) {
    const dt = Math.min(0.06, (now - (lastTick || now)) / 1000); lastTick = now;
    state.time += dt;
    if (state.playing) {
      state.pulse += dt;
      const rate = state.mode === 'ct' ? 22 : 6;
      if (!state.nextStep) state.nextStep = 1 / rate;
      state.nextStep -= dt;
      if (state.nextStep <= 0) {
        state.nextStep += 1 / rate;
        if (state.count < Number(slider.max)) setCount(state.count + 1);
        else { state.playing = false; $('animate').querySelector('span').textContent = 'Run the scan'; }
      }
    }
    if (state.mode === 'mri') {
      const decay = relaxation(state.pulse % 2, 0.8, 0.75).transverse;
      spinMat.emissiveIntensity = state.playing ? 0.35 + decay * 2.4 : 0.65;
      spins.children.forEach((spin, i) => {
        spin.rotation.z = 0.15 * Math.sin(state.time * 4 + i * 0.6) + (state.playing ? 0.8 * decay : 0);
        spin.rotation.y += dt * (state.field === 3 ? 7 : 4);
      });
      pulseRing.visible = state.playing;
      pulseRing.scale.setScalar(1 + (state.pulse % 1.4) * 0.55);
      pulseRing.material.opacity = Math.max(0, 0.8 - state.pulse % 1.4 * 0.5);
      $('metric-c').textContent = `${Math.round(decay * 100)}%`;
    } else pulseRing.visible = false;
    const split = state.exploded ? 1 : 0;
    mri.layers.forEach((layer, i) => { layer.position.z += (((i - 1.5) * 0.65 * split) - layer.position.z) * Math.min(1, dt * 5); });
    ct.moving.position.z += (0.34 * split - ct.moving.position.z) * Math.min(1, dt * 5);
    ct.bed.position.z += ((state.exploded ? 0.8 : 0.06) - ct.bed.position.z) * Math.min(1, dt * 5);
    mri.bed.position.z += ((state.exploded ? 1.1 : -0.06) - mri.bed.position.z) * Math.min(1, dt * 5);
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.duration);
      const k = flight.t * flight.t * (3 - 2 * flight.t);
      camera.position.lerpVectors(flight.start, flight.end, k);
      controls.target.lerpVectors(flight.targetStart, flight.target, k);
      if (flight.t === 1) flight = null;
    }
    controls.update();
    post.focus.value = camera.position.distanceTo(controls.target);
    post.render();
  }
  renderer.setAnimationLoop(frame);
}
start().catch((error) => { $('loader').textContent = `Could not start: ${error.message}`; throw error; });
