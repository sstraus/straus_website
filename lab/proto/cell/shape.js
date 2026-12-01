// The shape of a cell, shared by the hero cell, the cell that divides into it and the neighbours in
// the tissue. The surface is one unit sphere displaced in the vertex stage, so the same mesh can be
// a round dividing cell, a columnar working cell, a blebbing dying cell or a swollen bursting one.
// The same shape runs on the CPU (surfacePoint), so everything that sits on the surface — microvilli,
// sugar chains, display holders, the point where the virus docks — lands exactly on it.
// Frame: the cell centre is the origin, y is up, the apex (the side facing the air) is +y.
import * as THREE from 'three/webgpu';
import { float, vec3, uniform, mix, abs, sign, smoothstep, sin, time, mx_fractal_noise_float } from 'three/tsl';
import { UNIT, sceneSize } from './anatomy.js';
import { mesh, superShape, superPointCPU, displacedSphere } from './materials.js';

export const TAU = Math.PI * 2;
/** Scene length of a size given in micrometres. */
export const µ = (x) => x * UNIT;

// The working shape of the cell: a rounded column 10 µm wide and 14 µm tall, the shape a club cell
// takes in the lining of a small airway.
export const CELL = {
  rx: µ(5), rz: µ(4.4), hy: µ(7), e: 3.2,
  sphere: µ(5), // the same cell rounded up for division, at about the same volume (500 µm³)
  apex: µ(7),
  nucleus: { centre: new THREE.Vector3(µ(-0.5), µ(-2.1), µ(0.3)), radius: sceneSize('nucleus') / 2 },
  golgi: new THREE.Vector3(µ(1.9), µ(0.9), µ(-0.6)),
  centrosome: new THREE.Vector3(µ(0.5), µ(1.7), µ(0.9)),
};

/** A point on the working surface of the cell, in the cell's own frame. */
export function surfacePoint(direction) {
  return superPointCPU(direction.clone().normalize(), CELL.rx, CELL.hy, CELL.rz, CELL.e);
}

/** The two clipping planes of the cutaway wedge: the quarter towards +x and +z is removed. */
export function cutPlanes() {
  return [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1), new THREE.Plane(new THREE.Vector3(0, 0, -1), 1)];
}

/**
 * The displaced surface of a cell. `u` holds the uniforms that drive it:
 *   round   0 = the working column, 1 = the rounded dividing cell
 *   furrow  0..1, the cleavage furrow closing across x = 0
 *   gap     how far the two halves move apart while the furrow closes
 *   bleb    0..1, the bubbling surface of a cell taking itself apart
 *   swell   0..1, the swelling of a cell that bursts instead
 *   shrink  0..1, the shrinking of a tidy death
 *   offset  how far this shell sits inside the outer one (the thickness of the sheet)
 */
export function cellUniforms(extra = {}) {
  return {
    round: uniform(0), furrow: uniform(0), gap: uniform(0), bleb: uniform(0),
    swell: uniform(0), shrink: uniform(0), ...extra,
  };
}

export function cellShape(u, offset) {
  return (n) => {
    const column = superShape(n, float(CELL.rx), float(CELL.hy), float(CELL.rz), float(CELL.e));
    const round = n.mul(float(CELL.sphere));
    const base = mix(column, round, u.round).toVar();
    // The cleavage furrow: a ring of actin and myosin closing across x = 0, while the two halves
    // move apart. The waist is a smooth band, so the neck stays round.
    const waist = smoothstep(float(µ(2.6)), float(0), abs(base.x));
    const pinch = float(1).sub(u.furrow.mul(0.95).mul(waist));
    const shifted = vec3(base.x.add(sign(base.x).mul(u.gap).mul(u.furrow)), base.y.mul(pinch), base.z.mul(pinch));
    // Blebs: the surface bubbles when the skeleton under it lets go.
    const bumps = mx_fractal_noise_float(n.mul(3.6).add(vec3(0, time.mul(0.35), 0)), 3, 2, 0.6);
    const blebbed = shifted.mul(float(1).add(bumps.mul(0.3).mul(u.bleb)));
    // Swelling (a cell that bursts) and shrinking (a cell that packs itself away).
    const sized = blebbed.mul(float(1).add(u.swell.mul(0.3)).sub(u.shrink.mul(0.42)));
    // A slow breath, so a living cell is never a still object.
    const breath = sin(time.mul(0.55).add(n.y.mul(3.2))).mul(0.005).add(1);
    return sized.mul(breath).sub(n.mul(float(offset)));
  };
}

/** A membrane shell: the displaced sphere with its own copy of the membrane material. */
export function shell(material, u, offset, { segments = 96, rings = 72, cast = true } = {}) {
  const skin = material.clone();
  skin.name = `${material.name}-${offset > 0 ? 'inner' : 'outer'}`;
  const { positionNode, normalNode } = displacedSphere(cellShape(u, offset));
  skin.positionNode = positionNode;
  skin.normalNode = normalNode;
  const m = mesh(new THREE.SphereGeometry(1, segments, rings), skin, { cast, receive: false });
  m.name = offset > 0 ? 'membrane-inner' : 'membrane-outer';
  return m;
}

/** A random direction on the unit sphere, from a seeded generator. */
export function randomDirection(rand) {
  const z = rand() * 2 - 1;
  const a = rand() * TAU;
  const r = Math.sqrt(1 - z * z);
  return new THREE.Vector3(r * Math.cos(a), z, r * Math.sin(a));
}

/** The outward normal of the working surface, by two samples of the shape. */
export function surfaceNormal(n) {
  const eps = 0.02;
  const helper = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const t1 = new THREE.Vector3().crossVectors(helper, n).normalize();
  const t2 = new THREE.Vector3().crossVectors(n, t1);
  const p0 = surfacePoint(n);
  const p1 = surfacePoint(n.clone().addScaledVector(t1, eps)).sub(p0);
  const p2 = surfacePoint(n.clone().addScaledVector(t2, eps)).sub(p0);
  // t1 × t2 = n, so this cross product points out of the cell.
  return new THREE.Vector3().crossVectors(p1, p2).normalize();
}
