/**
 * The phosphor detector, entirely on the GPU.
 *
 * - A ring buffer of 262,144 hits (x, y, arrival time, u) lives in GPU memory.
 * - Each frame a compute pass samples the new hits from |ψ|²: a hash of the
 *   hit number gives a uniform random number, a quantile table (the inverse
 *   CDF built and tested in physics.js) turns it into a fringe order u.
 *   The table has three rows: the pattern, slit 1 alone and slit 2 alone. While
 *   the lamp watches, a single electron seen at one slit is drawn from that
 *   slit's row, so its dot lands behind the slit that flashed.
 * - A second compute pass adds the same hits to a 128-bin histogram. It
 *   recomputes each sample from the hit number, so no pass reads another
 *   thread's output: that keeps it valid on the WebGL 2 fallback as well.
 * - Each new hit also leaves one dot in a density map over the screen (a
 *   render target, dots added with additive blending). The phosphor shows the
 *   map through the tone curve of phosphor.js, so the dots pile up into
 *   stripes without saturating into a uniform field.
 * - A fresh hit also flashes: an instanced sprite that decays in a fraction of
 *   a second, the only part that blooms.
 */
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, instancedArray, instanceIndex, uniform, uint, int, float, vec2, vec3, vec4, ivec2, hash,
  textureLoad, texture, uv, mix, exp, max, min, floor, length, smoothstep, select, mrt, positionLocal,
} from 'three/tsl';
import { MAP_WIDTH, TONE_K, FLASH_DECAY, dotSize, flashSize } from './phosphor.js';

export const CAPACITY = 1 << 18;
export const MAX_BATCH = 4096;
export const BINS = 128;
const TABLE_WIDTH = 128;
const TABLE_SIZE = 8192;
export const ROWS = { pattern: 0, slit1: 1, slit2: 2 };

/**
 * `geometry`: { halfWidth, halfHeight of the phosphor, uMax }. The screen lies in
 * the local xy plane and faces +z; fringe order u maps linearly to x = u·halfWidth/uMax.
 */
export function createDetector(geometry) {
  const ring = instancedArray(new Float32Array(CAPACITY * 4).fill(-1e6), 'vec4');
  const histogram = instancedArray(BINS, 'float');

  const rowHeight = TABLE_SIZE / TABLE_WIDTH;
  const table = new THREE.DataTexture(new Float32Array(TABLE_SIZE * 3), TABLE_WIDTH, rowHeight * 3, THREE.RedFormat, THREE.FloatType);
  table.needsUpdate = true;

  const head = uniform(0, 'uint'); // ring slot of the first new hit
  const total = uniform(0, 'uint'); // hits since reset: the id of the first new hit
  const count = uniform(0, 'uint'); // new hits this frame
  const seed = uniform(0, 'uint'); // changes on reset so every run differs
  const now = uniform(0);
  const epoch = uniform(0); // hits that arrived before the last reset are hidden
  const size = uniform(dotSize(0)); // of the dots this batch leaves (phosphor.js)
  const flashWidth = uniform(flashSize(0));
  const row = uniform(0, 'int'); // quantile table in use, one of ROWS

  const random = (id, k) => hash(id.mul(4).add(k).add(seed));

  // Inverse-CDF lookup: the GPU twin of sampleTable() in physics.js.
  const sampleU = Fn(([id]) => {
    const x = random(id, 0).mul(TABLE_SIZE - 1);
    const i = min(int(floor(x)), int(TABLE_SIZE - 2));
    const t = x.sub(float(i));
    const texel = (j) => textureLoad(table, ivec2(j.mod(TABLE_WIDTH), j.div(TABLE_WIDTH).add(row.mul(rowHeight)))).r;
    return mix(texel(i), texel(i.add(1)), t);
  });

  const { halfWidth, halfHeight, uMax } = geometry;

  // Where hit number `id` lands: fringe order u, and x, y on the phosphor.
  const landing = (id) => {
    const u = sampleU(id);
    // Vertical spread: even over the height of the slits' shadow, the beam profile.
    // Not diffraction: the slits are long, so they barely spread the beam vertically.
    const y = random(id, 1).mul(2).sub(1).mul(halfHeight * 0.92);
    return { u, x: u.mul(halfWidth / uMax), y };
  };

  const sampleKernel = Fn(() => {
    const slot = ring.element(instanceIndex);
    const value = slot.toVar();
    const k = instanceIndex.add(CAPACITY).sub(head).bitAnd(CAPACITY - 1);
    If(k.lessThan(count), () => {
      const { u, x, y } = landing(total.add(k));
      value.assign(vec4(x, y, now, u));
    });
    slot.assign(value);
  })().compute(CAPACITY);

  // This batch's hits, in slots 0..count-1, for the dots of the density map (w = 0: no dot).
  const batch = instancedArray(MAX_BATCH, 'vec4');
  const batchKernel = Fn(() => {
    const { x, y } = landing(total.add(instanceIndex));
    batch.element(instanceIndex).assign(select(instanceIndex.lessThan(count), vec4(x, y, 0, 1), vec4(0)));
  })().compute(MAX_BATCH);

  const histogramKernel = Fn(() => {
    const bin = instanceIndex;
    const hits = float(0).toVar();
    Loop({ start: uint(0), end: count, type: 'uint', condition: '<' }, ({ i }) => {
      const u = sampleU(total.add(i));
      const b = uint(max(float(0), min(float(BINS - 1), floor(u.add(uMax).div(2 * uMax).mul(BINS)))));
      If(b.equal(bin), () => {
        hits.addAssign(1);
      });
    });
    const cell = histogram.element(bin);
    cell.assign(cell.add(hits));
  })().compute(BINS);

  const clearKernel = Fn(() => {
    histogram.element(instanceIndex).assign(0);
  })().compute(BINS);

  // The dot profile of phosphor.js: smoothstep(1, 0, r)², r in dot radii.
  const spot = smoothstep(1, 0, length(uv().sub(0.5)).mul(2));
  const falloff = spot.mul(spot);

  // Density map: the screen seen face-on by an orthographic camera, one soft dot per hit.
  const mapHeight = Math.round((MAP_WIDTH * halfHeight) / halfWidth);
  const density = new THREE.RenderTarget(MAP_WIDTH, mapHeight, { type: THREE.HalfFloatType, depthBuffer: false });
  const dot = batch.toAttribute();
  const dotMaterial = new THREE.SpriteNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  dotMaterial.positionNode = vec3(dot.x, dot.y, 0);
  dotMaterial.scaleNode = dot.w.mul(size);
  dotMaterial.colorNode = vec4(vec3(falloff), 1);
  const dots = new THREE.Sprite(dotMaterial);
  dots.frustumCulled = false;
  const mapScene = new THREE.Scene();
  mapScene.add(dots);
  const mapCamera = new THREE.OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 0.1, 2);
  mapCamera.position.z = 1;
  function drawInto(renderer, draw) {
    const target = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(density);
    draw();
    renderer.setRenderTarget(target);
    renderer.autoClear = autoClear;
  }

  // The phosphor's own light, for its material in the screen's local frame: the tone curve of phosphor.js.
  const mapUV = positionLocal.xy.div(vec2(2 * halfWidth, 2 * halfHeight)).add(0.5);
  const glow = float(1).sub(exp(texture(density.texture, mapUV).r.mul(-TONE_K)));
  const glowNode = vec3(0.3, 1.0, 0.45).mul(glow).mul(1.6);

  // Flashes: one sprite per ring slot, placed on the phosphor (local frame: x across, y up).
  const hit = ring.toAttribute();
  const age = now.sub(hit.z);
  const alive = hit.z.greaterThanEqual(epoch);
  const flash = exp(age.mul(-FLASH_DECAY));
  const fresh = vec3(0.55, 1.0, 0.65).mul(flash.mul(5)).mul(falloff);

  const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  material.positionNode = vec3(hit.x, hit.y, 0);
  material.scaleNode = select(alive.and(flash.greaterThan(0.02)), flashWidth, float(0)); // a spent flash draws nothing
  material.colorNode = vec4(fresh, 1);
  material.mrtNode = mrt({ emissive: vec4(fresh, 1) });

  const sprites = new THREE.Sprite(material);
  sprites.count = 1;
  sprites.frustumCulled = false;

  let slotHead = 0;
  let hits = 0;
  let pending = null;
  let generation = 0;

  return {
    sprites,
    /** Emissive light of the phosphor, for its material (the screen's local frame). */
    glowNode,
    get hits() { return hits; },

    /** Rebuilds one row of the quantile table (a Float32Array of 8192 entries). */
    setTable(values, index = ROWS.pattern) {
      table.image.data.set(values, index * TABLE_SIZE);
      table.needsUpdate = true;
    },

    /** Records `n` new hits at time `time` (seconds), drawn from the table row `from`. */
    add(renderer, n, time, from = ROWS.pattern) {
      now.value = time;
      if (n <= 0) return;
      n = Math.min(n, MAX_BATCH);
      row.value = from;
      head.value = slotHead;
      total.value = hits;
      count.value = n;
      size.value = dotSize(hits + 1);
      renderer.compute(sampleKernel);
      renderer.compute(histogramKernel);
      renderer.compute(batchKernel);
      dots.count = n;
      drawInto(renderer, () => renderer.render(mapScene, mapCamera));
      slotHead = (slotHead + n) % CAPACITY;
      hits += n;
      sprites.count = Math.min(hits, CAPACITY); // draw only the slots in use
      flashWidth.value = flashSize(hits);
    },

    /** Clears the screen and the histogram. */
    reset(renderer, time) {
      epoch.value = time + 1e-3;
      seed.value = (Math.random() * 2 ** 32) >>> 0;
      slotHead = 0;
      hits = 0;
      sprites.count = 1; // one hidden sprite keeps the pipeline in use
      flashWidth.value = flashSize(0);
      generation++;
      renderer.compute(clearKernel);
      drawInto(renderer, () => renderer.clear());
    },

    /**
     * Reads the histogram back from the GPU. Resolves null if a read is already
     * in flight or a reset happened while it was.
     */
    async readHistogram(renderer) {
      if (pending) return null;
      const started = generation;
      pending = renderer.getArrayBufferAsync(histogram.value);
      try {
        const counts = new Float32Array(await pending);
        return started === generation ? counts : null;
      } finally {
        pending = null;
      }
    },
  };
}
