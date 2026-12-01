/**
 * Gizmos: visual helpers that make invisible physical quantities visible.
 * Vector arrows, fading motion trails and text labels that face the camera.
 */
import * as THREE from 'three/webgpu';
import { palette } from './theme.js';

/** An arrow for a physical vector. update(origin, vector) takes world-space arrays. */
export function createArrow(color, { scale = 1, headLength = 0.12, headWidth = 0.07 } = {}) {
  const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1, color, headLength, headWidth);
  const dir = new THREE.Vector3();

  arrow.update = (origin, vector) => {
    dir.set(...vector);
    const length = dir.length() * scale;
    arrow.visible = arrow.userData.enabled !== false && length > 1e-6;
    if (!arrow.visible) return;
    arrow.position.set(...origin);
    arrow.setDirection(dir.normalize());
    arrow.setLength(length, Math.min(headLength, length * 0.4), Math.min(headWidth, length * 0.25));
  };
  return arrow;
}

/** A polyline that keeps the last `maxPoints` positions and fades its tail. */
export function createTrail(color, maxPoints = 400) {
  const positions = new Float32Array(maxPoints * 3);
  const colorsAttr = new Float32Array(maxPoints * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colorsAttr, 3));
  geometry.setDrawRange(0, 0);

  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true }));
  line.frustumCulled = false;
  const base = new THREE.Color(color);
  const background = new THREE.Color(palette.background);
  const c = new THREE.Color();
  let count = 0;

  line.push = (point) => {
    if (count === maxPoints) {
      positions.copyWithin(0, 3);
      count--;
    }
    positions.set(point, count * 3);
    count++;
    for (let i = 0; i < count; i++) {
      c.copy(background).lerp(base, (i + 1) / count);
      colorsAttr.set([c.r, c.g, c.b], i * 3);
    }
    geometry.setDrawRange(0, count);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  };

  line.clear = () => {
    count = 0;
    geometry.setDrawRange(0, 0);
  };
  return line;
}

/** A camera-facing text label drawn on a canvas texture. `height` is in world units. */
export function createLabel(text, { color = palette.text, height = 0.16 } = {}) {
  const font = '500 48px "JetBrains Mono", monospace';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width) + 16;
  canvas.height = 64;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 8, 32);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false }));
  sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
  return sprite;
}

/** Principal body axes x, y, z as coloured segments; add it as a child of the body. */
export function createBodyAxes(length = 0.55) {
  const axes = new THREE.Group();
  palette.bodyAxes.forEach((color, i) => {
    const end = new THREE.Vector3();
    end.setComponent(i, length);
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), end]);
    axes.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true })));
  });
  return axes;
}
