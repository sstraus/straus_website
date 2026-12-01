// The exploded view: the cell comes apart in five layers on one vertical axis, like a product
// exploded view. The layout is pure and tested (stack.js); this module moves the layers and draws
// the technical-drawing lines: a fine outline of the cell's footprint round each layer, a leader
// down the common axis to where the layer came from, and a short leader out to its label.
// The lines are UI: one colour, no light, and they never bloom.
import * as THREE from 'three/webgpu';
import { color, vec4, uniform } from 'three/tsl';
import { stackLifts, liftAt, stackSpan } from './stack.js';
import { superPointCPU, noGlow } from './materials.js';
import { CELL, µ } from './shape.js';

const RING = 1.12; // the outline stands just off the widest part of the cell
const RING_SEGMENTS = 72;
const LABEL_REACH = µ(2.4); // how far the label leader runs out past the outline

/**
 * `layers` come from the cell model, top to bottom: { id, name, caption, objects: [{ object, home }],
 * span: { bottom, top } }. `set(amount)` puts every layer at a slider position 0..1, `aim(camera)`
 * turns the label leaders to the side of the screen and returns where each label goes.
 */
export function createStack(layers, gap = µ(3)) {
  const spans = layers.map((l) => l.span);
  const lifts = stackLifts(spans, gap);
  const outline = footprint();
  const reach = outline.reduce((r, p) => Math.max(r, Math.hypot(p.x, p.z)), 0);

  const perLayer = RING_SEGMENTS * 2 + 2 + 2; // the ring, the axis leader, the label leader
  const positions = new Float32Array(layers.length * perLayer * 3);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const opacity = uniform(0);
  const material = new THREE.LineBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.name = 'stack lines';
  material.colorNode = vec4(color(0x79c0ff), opacity.mul(0.7));
  material.mrtNode = noGlow(); // a drawing line is UI: it must not bloom
  const lines = new THREE.LineSegments(geometry, material);
  lines.name = 'stack lines';
  lines.frustumCulled = false;
  lines.renderOrder = 6;

  let amount = 0;
  const centres = layers.map(() => new THREE.Vector3());
  const anchors = layers.map(() => new THREE.Vector3());
  const side = new THREE.Vector3();
  const edge = new THREE.Vector3();

  function write(i, k, x, y, z) {
    positions[(i * perLayer + k) * 3] = x;
    positions[(i * perLayer + k) * 3 + 1] = y;
    positions[(i * perLayer + k) * 3 + 2] = z;
  }

  const stack = {
    lines,
    layers,
    lifts,
    get amount() { return amount; },
    /** Moves every layer straight up to the slider position and redraws the rings and the axis. */
    set(value) {
      const now = liftAt(lifts, value);
      amount = Math.min(1, Math.max(0, value));
      layers.forEach((layer, i) => {
        for (const { object, home } of layer.objects) object.position.set(home.x, home.y + now[i], home.z);
        const mid = (layer.span.bottom + layer.span.top) / 2;
        const y = mid + now[i];
        centres[i].set(0, y, 0);
        for (let s = 0; s < RING_SEGMENTS; s++) {
          const a = outline[s];
          const b = outline[(s + 1) % RING_SEGMENTS];
          write(i, s * 2, a.x, y, a.z);
          write(i, s * 2 + 1, b.x, y, b.z);
        }
        write(i, RING_SEGMENTS * 2, 0, y, 0);
        write(i, RING_SEGMENTS * 2 + 1, 0, mid, 0);
      });
      geometry.attributes.position.needsUpdate = true;
      // Faded, never hidden: an object with visible = false is skipped by the loader's compile.
      opacity.value = THREE.MathUtils.smoothstep(amount, 0.04, 0.4);
    },
    /**
     * The label leaders run out to the right of the stack as the camera sees it, so the labels line
     * up in one column on one side. Returns the anchors in world space, top to bottom.
     */
    aim(camera) {
      side.setFromMatrixColumn(camera.matrixWorld, 0).setY(0);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
      side.normalize();
      const out = superPointCPU(side.clone(), CELL.rx, CELL.hy, CELL.rz, CELL.e).setY(0).length() * RING;
      layers.forEach((layer, i) => {
        edge.copy(centres[i]).addScaledVector(side, out);
        anchors[i].copy(centres[i]).addScaledVector(side, out + LABEL_REACH);
        write(i, RING_SEGMENTS * 2 + 2, edge.x, edge.y, edge.z);
        write(i, RING_SEGMENTS * 2 + 3, anchors[i].x, anchors[i].y, anchors[i].z);
      });
      geometry.attributes.position.needsUpdate = true;
      return anchors;
    },
    /** The box the camera must frame at a slider position: the whole stack and its outlines. */
    box(value, target = new THREE.Box3()) {
      const { bottom, top } = stackSpan(spans, lifts, value);
      const r = reach + LABEL_REACH * THREE.MathUtils.clamp(value, 0, 1);
      return target.set(new THREE.Vector3(-r, bottom, -r), new THREE.Vector3(r, top, r));
    },
  };
  stack.set(0);
  return stack;
}

/** The outline of the cell at its widest, a little outside it, as a closed loop of points. */
function footprint() {
  const points = [];
  for (let s = 0; s < RING_SEGMENTS; s++) {
    const a = (s / RING_SEGMENTS) * Math.PI * 2;
    const p = superPointCPU(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), CELL.rx, CELL.hy, CELL.rz, CELL.e);
    points.push(new THREE.Vector3(p.x * RING, 0, p.z * RING));
  }
  return points;
}
