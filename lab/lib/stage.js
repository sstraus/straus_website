/**
 * Stage: the WebGPU scaffolding every bench shares.
 *
 * - three.js WebGPURenderer (falls back to WebGL 2 where WebGPU is missing),
 *   a perspective camera with orbit controls and soft lighting.
 * - A fixed-step simulation clock (play / pause / time scale), decoupled from
 *   the frame rate so physics results do not depend on the display.
 * - Inset views: extra scene + camera pairs drawn into a corner of the same
 *   canvas. They share the renderer, so they can draw GPU buffers (compute
 *   results) that live on the same device as the main scene.
 * - Camera moves (flyTo) for guided tours, and GPU timing for the compute HUD.
 */
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { palette } from './theme.js';

const MAX_STEPS_PER_FRAME = 2000;

/**
 * `fitWidth` (world units): on narrow screens the camera moves back along its
 * view direction until a region this wide around the target is visible.
 */
export async function createStage(container, { cameraPosition = [0, 2, 6], target = [0, 0, 0], fitWidth = 0, fixedDt = 1 / 600 } = {}) {
  const renderer = new THREE.WebGPURenderer({ antialias: true, trackTimestamp: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(palette.background);
  await renderer.init();
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
  camera.position.set(...cameraPosition);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...target);
  controls.enableDamping = true;
  controls.update();

  addLights(scene);

  const stepHandlers = [];
  const frameHandlers = [];
  const views = [];
  const timer = new THREE.Timer();
  let accumulator = 0;
  let flight = null;

  const stage = {
    renderer,
    scene,
    camera,
    controls,
    backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2',
    running: true,
    timeScale: 1,
    time: 0,
    fixedDt,
    /** Frame statistics for the HUD: frames per second and fixed steps in the last frame. */
    stats: { fps: 0, steps: 0 },

    /** fn(dt, time) runs once per fixed simulation step (CPU physics). */
    onStep(fn) {
      stepHandlers.push(fn);
    },

    /**
     * fn(time, steps) runs once per rendered frame after the simulation steps.
     * `steps` is how many fixed steps this frame advanced, so GPU simulations
     * can advance by the same amount in a single compute dispatch.
     */
    onFrame(fn) {
      frameHandlers.push(fn);
    },

    /**
     * Adds an inset view. `rect(width, height)` returns {x, y, w, h} in CSS
     * pixels measured from the TOP-left corner of the canvas (WebGPU
     * convention), or null to hide it. The inset scene must draw its own
     * backdrop: WebGPU clears whole attachments and ignores the scissor.
     */
    addView(viewScene, viewCamera, rect) {
      const view = { scene: viewScene, camera: viewCamera, rect, visible: true };
      views.push(view);
      return view;
    },

    resetTime() {
      stage.time = 0;
      accumulator = 0;
    },

    /**
     * Moves the camera smoothly to `position`, looking at `target`. On narrow
     * screens the end position moves back until `width` world units are visible.
     */
    flyTo({ position, target: to, width = fitWidth, seconds = 1.2 }) {
      const end = fitted(new THREE.Vector3(...position), new THREE.Vector3(...to), width);
      flight = {
        fromPosition: camera.position.clone(),
        fromTarget: controls.target.clone(),
        toPosition: end,
        toTarget: new THREE.Vector3(...to),
        seconds,
        t: 0,
      };
    },

    /** Compiles the pipelines of every scene before the first frame, so nothing stalls later. */
    async compile() {
      await renderer.compileAsync(scene, camera);
      for (const view of views) await renderer.compileAsync(view.scene, view.camera);
    },

    /** GPU time (ms) spent in compute passes since the last call, or null if not measurable. */
    async gpuComputeTime() {
      if (!renderer.backend.isWebGPUBackend) return null;
      const ms = await renderer.resolveTimestampsAsync(THREE.TimestampQuery.COMPUTE);
      return typeof ms === 'number' ? ms : null;
    },
  };

  function fitted(position, lookAt, width) {
    if (!(width > 0)) return position;
    const halfFov = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    const offset = position.clone().sub(lookAt);
    offset.setLength(Math.max(offset.length(), width / 2 / Math.tan(halfFov)));
    return lookAt.clone().add(offset);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.position.copy(fitted(camera.position, controls.target, fitWidth));
  }
  new ResizeObserver(resize).observe(container);
  resize();

  function frame(timestamp) {
    timer.update(timestamp);
    const raw = timer.getDelta();
    const elapsed = Math.min(raw, 0.1);
    if (raw > 0) stage.stats.fps += (1 / raw - stage.stats.fps) * 0.05;
    let steps = 0;
    if (stage.running) {
      accumulator += elapsed * stage.timeScale;
      while (accumulator >= fixedDt && steps < MAX_STEPS_PER_FRAME) {
        stage.time += fixedDt;
        for (const fn of stepHandlers) fn(fixedDt, stage.time);
        accumulator -= fixedDt;
        steps++;
      }
    }
    stage.stats.steps = steps;
    for (const fn of frameHandlers) fn(stage.time, steps);

    if (flight) {
      flight.t = Math.min(1, flight.t + elapsed / flight.seconds);
      const k = flight.t < 0.5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2;
      camera.position.lerpVectors(flight.fromPosition, flight.toPosition, k);
      controls.target.lerpVectors(flight.fromTarget, flight.toTarget, k);
      if (flight.t === 1) flight = null;
    }
    controls.update();
    render();
  }

  function render() {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.autoClear = true;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
    renderer.render(scene, camera);

    renderer.autoClear = false;
    for (const view of views) {
      const r = view.visible && view.rect(w, h);
      if (!r) continue;
      renderer.clearDepth();
      renderer.setScissorTest(true);
      renderer.setScissor(r.x, r.y, r.w, r.h);
      renderer.setViewport(r.x, r.y, r.w, r.h);
      view.camera.aspect = r.w / r.h;
      view.camera.updateProjectionMatrix();
      renderer.render(view.scene, view.camera);
    }
    renderer.setScissorTest(false);
  }

  renderer.setAnimationLoop(frame);
  return stage;
}

export function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xdde6f0, 0x1a1f26, 1.4));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(4, 6, 5);
  scene.add(key);
}

/** A dark inside-out sphere that serves as the opaque background of an inset view. */
export function createBackdrop(radius = 40) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(radius, 16, 8),
    new THREE.MeshBasicMaterial({ color: palette.backdrop, side: THREE.BackSide }),
  );
}
