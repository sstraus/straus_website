/**
 * Phase sphere of a free rigid body, drawn as an inset view.
 *
 * In the body frame the angular momentum L must stay on the sphere |L| = const
 * and on the energy ellipsoid 2E = Lx²/Ix + Ly²/Iy + Lz²/Iz. Their intersections
 * (polhodes) are precomputed once with the CPU integrator; `onProgress(fraction)`
 * is awaited between curves, so a boot screen can show the work and repaint. Closed loops around
 * the largest and smallest axes mean stable rotation; the separatrix through
 * ±(intermediate axis) is drawn in red.
 *
 * Markers show where individual bodies are; GPU ensemble clouds can be added to
 * `scene` as well (use bodyAngularMomentumDirection()).
 */
import * as THREE from 'three/webgpu';
import { createRigidBody, stepRigidBody } from './rigid-body.js';
import { createBackdrop } from './stage.js';
import { createLabel, createTrail } from './gizmos.js';
import { palette } from './theme.js';

export async function createPhaseSphere({ inertia, markers = [], title = 'L in the body frame', polhodes = 32, onProgress }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(2.3, 1.5, 2.7).setLength(5.2);
  camera.lookAt(0, 0, 0);

  scene.add(createBackdrop());
  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(0.99, 48, 32),
    new THREE.MeshBasicMaterial({ color: palette.gridMinor, transparent: true, opacity: 0.6, depthWrite: false }),
  ));

  const [ix, iy, iz] = inertia;
  const polhodeMaterial = new THREE.LineBasicMaterial({ color: 0x484f58 });
  for (let k = 0; k < polhodes; k++) {
    const theta = ((k + 0.5) / polhodes) * 2 * Math.PI;
    const L0 = [Math.cos(theta), 0, Math.sin(theta)];
    const energy = L0[0] ** 2 / ix + L0[2] ** 2 / iz;
    if (Math.abs(energy - 1 / iy) < 0.004) continue; // the separatrix is drawn exactly below
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(tracePolhode(inertia, L0)), polhodeMaterial));
    if (k % 4 === 3) await onProgress?.((k + 1) / polhodes);
  }

  // Separatrix (E = |L|²/2Iy): Lx²(1/Iy − 1/Ix) = Lz²(1/Iz − 1/Iy), two great circles through ±y.
  const slope = Math.sqrt((1 / iz - 1 / iy) / (1 / iy - 1 / ix));
  const separatrixMaterial = new THREE.LineBasicMaterial({ color: palette.unstable });
  for (const sign of [-1, 1]) {
    const d = new THREE.Vector3(sign * slope, 0, 1).normalize();
    const points = [];
    for (let i = 0; i <= 128; i++) {
      const t = (i / 128) * 2 * Math.PI;
      points.push(d.clone().multiplyScalar(Math.cos(t)).add(new THREE.Vector3(0, Math.sin(t), 0)));
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), separatrixMaterial));
  }

  palette.bodyAxes.forEach((color, i) => {
    const tip = new THREE.Vector3().setComponent(i, 1.25);
    const geometry = new THREE.BufferGeometry().setFromPoints([tip.clone().negate(), tip]);
    scene.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.6 })));
    const label = createLabel('xyz'[i], { color, height: 0.2 });
    label.position.copy(tip).multiplyScalar(1.12);
    scene.add(label);
  });

  const heading = createLabel(title, { height: 0.16, color: palette.textDim });
  heading.position.set(0, 1.6, 0);
  scene.add(heading);

  const items = markers.map(({ color }) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshBasicMaterial({ color }));
    const trail = createTrail(color, 300);
    scene.add(dot, trail);
    return { dot, trail };
  });

  return {
    scene,
    camera,
    /** Moves marker i to the direction of body-frame angular momentum L. */
    setMarker(i, L) {
      const n = Math.hypot(...L);
      const p = L.map((c) => c / n);
      items[i].dot.position.set(...p);
      items[i].trail.push(p);
    },
    clearTrails() {
      for (const item of items) item.trail.clear();
    },
  };
}

/** Integrates body-frame L from unit L0 until the closed polhode returns to its start. */
function tracePolhode(inertia, L0) {
  const body = createRigidBody({ inertia, omega: L0.map((l, i) => l / inertia[i]) });
  const start = new THREE.Vector3(...L0);
  const points = [start];
  for (let i = 0; i < 12000; i++) {
    stepRigidBody(body, 0.02);
    const p = new THREE.Vector3(...body.L);
    points.push(p);
    if (i > 50 && p.distanceTo(start) < 0.01) break;
  }
  return points;
}
