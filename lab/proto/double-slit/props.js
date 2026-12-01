/**
 * The moving props of the story: chrome marbles, the ghosts of their bands on
 * the screen, the tag over the middle stripe and the counting display.
 *
 * Everything is created once and stays in the scene, so the warm-up frames
 * compile every pipeline. Props hide with zero scale or zero opacity, never
 * with `visible = false`.
 */
import * as THREE from 'three/webgpu';
import { color, uniform, uv, smoothstep, min, max, vec4, mrt, texture } from 'three/tsl';
import { STAGING } from './physics.js';
import { SCREEN, GUN, U_MAX, FRINGE, SPREAD, MARBLE_RADIUS } from './layout.js';

const MARBLE_FLIGHT = 0.8; // seconds from where a marble appears to the screen
const MARBLE_GAP = 0.055; // seconds between two marbles
const APPEAR_Z = 5.2; // marbles come into sight here, in front of every view's camera
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const noGlow = () => mrt({ emissive: vec4(0, 0, 0, 1) });

/**
 * Chrome marbles on straight paths from the gun, through a slit, onto the
 * screen, where they stick. `landings` come from layout.marbleLandings().
 */
export function createMarbles(material, count) {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(MARBLE_RADIUS, 32, 20), material, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const marbles = [];
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const q = new THREE.Quaternion();

  const end = ({ x, y }) => new THREE.Vector3(x, y, MARBLE_RADIUS);
  function hideAll() {
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, HIDDEN);
    mesh.instanceMatrix.needsUpdate = true;
  }

  return {
    mesh,
    /** Warm-up pose: every marble on the screen, so the pipeline compiles with them visible. */
    showOnScreen(landings) {
      landings.forEach((landing, i) => mesh.setMatrixAt(i, m.makeTranslation(end(landing))));
      mesh.instanceMatrix.needsUpdate = true;
    },
    hide() {
      marbles.length = 0;
      hideAll();
    },
    fire(now, landings) {
      marbles.length = 0;
      const gun = new THREE.Vector3(0, SCREEN.y, GUN.z);
      landings.forEach((landing, i) => {
        const stop = end(landing);
        const start = gun.clone().lerp(stop, (GUN.z - APPEAR_Z) / (GUN.z - stop.z));
        marbles.push({ start, stop, launch: now + i * MARBLE_GAP });
      });
      hideAll();
    },
    /** Moves the marbles; returns how many have landed (they land in launch order). */
    update(now) {
      let landed = 0;
      marbles.forEach((marble, i) => {
        const t = (now - marble.launch) / MARBLE_FLIGHT;
        if (t < 0) return;
        if (t >= 1) landed++;
        p.lerpVectors(marble.start, marble.stop, Math.min(t, 1));
        const grow = THREE.MathUtils.smoothstep(t, 0, 0.12); // no pop-in out of thin air
        mesh.setMatrixAt(i, m.compose(p, q, s.setScalar(grow)));
      });
      mesh.instanceMatrix.needsUpdate = true;
      return landed;
    },
    get count() {
      return marbles.length;
    },
  };
}

/** Orange outlines of the two marble bands, drawn on the screen (screen-local frame). */
export function createGhostBands() {
  const strength = uniform(0);
  const width = 2 * (STAGING.offset / STAGING.ratio) * FRINGE;
  const height = 2 * SPREAD;
  // Distance to the nearest edge, in scene units: a thin line and a faint fill keep the dots readable.
  const edge = min(min(uv().x, uv().x.oneMinus()).mul(width), min(uv().y, uv().y.oneMinus()).mul(height));
  const line = smoothstep(0.013, 0.004, edge);
  const tint = color(0xffa657).mul(max(line, 0.07).mul(strength));
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  material.colorNode = tint;
  material.mrtNode = noGlow();
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const band = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    band.position.set(side * STAGING.offset * FRINGE, 0, 0.003);
    band.renderOrder = 1;
    group.add(band);
  }
  return { group, strength };
}

/** The tag above the screen, its stem pointing down at the middle stripe (screen-local frame). */
export function createTag() {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 170;
  const g = canvas.getContext('2d');
  g.fillStyle = 'rgba(7, 12, 18, 0.9)';
  g.beginPath();
  g.roundRect(6, 6, 988, 158, 40);
  g.fill();
  g.strokeStyle = '#3fb950';
  g.lineWidth = 6;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#7ee787';
  g.font = '700 60px "JetBrains Mono", monospace';
  g.fillText('where marbles never land', 500, 88);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const opacity = uniform(0);
  const face = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const sample = texture(map);
  face.colorNode = sample.rgb;
  face.opacityNode = sample.a.mul(opacity);
  face.mrtNode = noGlow();
  const stem = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  stem.colorNode = color(0x3fb950);
  stem.opacityNode = opacity;
  stem.mrtNode = noGlow();

  const group = new THREE.Group();
  const plateY = SCREEN.halfHeight + 0.5;
  const tipY = SCREEN.halfHeight - 0.04;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.238), face);
  plate.position.set(0, plateY, 0.12);
  const shaftTop = plateY - 0.12;
  const shaftBottom = tipY + 0.07;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, shaftTop - shaftBottom, 8), stem);
  shaft.position.set(0, (shaftTop + shaftBottom) / 2, 0.12);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 16).rotateX(Math.PI), stem);
  tip.position.set(0, tipY + 0.035, 0.12);
  for (const part of [plate, shaft, tip]) part.renderOrder = 5;
  group.add(plate, shaft, tip);
  return { group, opacity };
}

/**
 * The display under the screen: one column per histogram bin, lined up with
 * the screen above it, and the two reference curves, "marbles" and "wave".
 */
export function createDisplay(target) {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = Math.round((1536 * target.geometry.parameters.height) / target.geometry.parameters.width);
  const g = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new THREE.MeshBasicNodeMaterial();
  material.colorNode = texture(map).rgb;
  material.mrtNode = noGlow();
  target.material = material;

  const { width, height } = canvas;
  const pad = { top: 44, bottom: 14 };

  function curve(values, scale, stroke, dash) {
    const step = width / values.length;
    g.strokeStyle = stroke;
    g.lineWidth = 5;
    g.setLineDash(dash);
    g.beginPath();
    values.forEach((v, i) => {
      const x = (i + 0.5) * step;
      const y = height - pad.bottom - v * scale;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.stroke();
    g.setLineDash([]);
  }

  function label(text, x, y, fill) {
    g.font = '500 30px "JetBrains Mono", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
    g.fillStyle = fill;
    g.fillText(text, x, y);
  }

  return {
    /**
     * `counts`: dots per bin (or null), `bar`: their colour, `wave` and
     * `marbles`: expected share of the dots per bin (each sums to 1).
     */
    draw({ counts, bar, wave, marbles }) {
      g.fillStyle = '#060a0e';
      g.fillRect(0, 0, width, height);
      g.strokeStyle = 'rgba(88, 166, 255, 0.08)';
      g.lineWidth = 2;
      for (let i = 1; i < 10; i++) {
        const x = (i / 10) * width;
        g.beginPath();
        g.moveTo(x, pad.top - 20);
        g.lineTo(x, height - pad.bottom);
        g.stroke();
      }

      const total = counts ? counts.reduce((a, b) => a + b, 0) : 0;
      const scaleOf = (values) => Math.max(...values) * Math.max(total, 1);
      const top = Math.max(scaleOf(wave), scaleOf(marbles), counts ? Math.max(...counts) : 0) * 1.08;
      const plot = height - pad.top - pad.bottom;
      const scale = plot / top;
      if (counts) {
        const step = width / counts.length;
        g.fillStyle = bar;
        counts.forEach((c, i) => {
          const h = c * scale;
          if (h > 0) g.fillRect(i * step + 1, height - pad.bottom - h, step - 2, h);
        });
      }
      const amount = Math.max(total, 1);
      curve(marbles.map((p) => p * amount), scale, '#ffa657', [14, 10]);
      curve(wave.map((p) => p * amount), scale, '#58a6ff', []);
      label('wave', width / 2, pad.top - 6, '#79c0ff');
      label('marbles', width * (0.5 - STAGING.offset / (2 * U_MAX)), pad.top - 6, '#ffa657');
      map.needsUpdate = true;
    },
  };
}
