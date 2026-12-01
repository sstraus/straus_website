/**
 * GPU ensemble of torque-free rigid bodies, integrated in a WebGPU compute shader.
 *
 * Every body has the same inertia and nominal launch; each one receives its own
 * random launch error. The CPU integrator in ../rigid-body.js is the tested
 * reference: this shader runs the same equations and the same RK4 scheme, in
 * float32, for tens of thousands of bodies at once. Use it to show how a whole
 * cloud of nearly identical throws evolves (sensitivity to initial conditions).
 *
 * Rendering: createEnsembleCloud() draws one sprite per body at a position the
 * caller derives from the body state, e.g. a body-fixed point in world space or
 * the direction of L in the body frame.
 */
import * as THREE from 'three/webgpu';
import {
  Fn, instancedArray, instanceIndex, uniform, vec3, vec4, float, cross, dot, normalize, hash, Loop,
} from 'three/tsl';

/** Rotates vector v by unit quaternion q = (x, y, z, w). */
export const rotateByQuaternion = Fn(([q, v]) => {
  const t = cross(q.xyz, v).mul(2);
  return v.add(t.mul(q.w)).add(cross(q.xyz, t));
});

export function createRigidBodyEnsemble({ count, inertia, seed = 0 }) {
  const L = instancedArray(count, 'vec3'); // angular momentum, body frame
  const Q = instancedArray(count, 'vec4'); // orientation, body -> world

  const I = uniform(new THREE.Vector3(...inertia));
  const omega0 = uniform(new THREE.Vector3());
  const q0 = uniform(new THREE.Vector4(0, 0, 0, 1));
  const spread = uniform(0);
  const dt = uniform(0);
  const substeps = uniform(1, 'int');

  // Euler's equations and quaternion kinematics, as in ../rigid-body.js.
  const dL = Fn(([l]) => cross(l, l.div(I)));
  const dQ = Fn(([l, q]) => {
    const w = l.div(I);
    return vec4(w.mul(q.w).add(cross(q.xyz, w)), dot(q.xyz, w).negate()).mul(0.5);
  });

  const initNode = Fn(() => {
    const base = instanceIndex.mul(3).add(seed * 3 * count);
    const r = vec3(hash(base), hash(base.add(1)), hash(base.add(2))).mul(2).sub(1);
    const omega = omega0.add(r.mul(spread.mul(omega0.length())));
    L.element(instanceIndex).assign(omega.mul(I));
    Q.element(instanceIndex).assign(q0);
  })().compute(count);

  const stepNode = Fn(() => {
    const l = L.element(instanceIndex).toVar();
    const q = Q.element(instanceIndex).toVar();
    const half = dt.mul(0.5);

    Loop(substeps, () => {
      const k1l = dL(l).toVar();
      const k1q = dQ(l, q).toVar();
      const k2l = dL(l.add(k1l.mul(half))).toVar();
      const k2q = dQ(l.add(k1l.mul(half)), q.add(k1q.mul(half))).toVar();
      const k3l = dL(l.add(k2l.mul(half))).toVar();
      const k3q = dQ(l.add(k2l.mul(half)), q.add(k2q.mul(half))).toVar();
      const k4l = dL(l.add(k3l.mul(dt))).toVar();
      const k4q = dQ(l.add(k3l.mul(dt)), q.add(k3q.mul(dt))).toVar();

      const sixth = dt.div(6);
      l.addAssign(k1l.add(k2l.mul(2)).add(k3l.mul(2)).add(k4l).mul(sixth));
      q.assign(normalize(q.add(k1q.add(k2q.mul(2)).add(k3q.mul(2)).add(k4q).mul(sixth))));
    });

    L.element(instanceIndex).assign(l);
    Q.element(instanceIndex).assign(q);
  })().compute(count);

  return {
    count,
    L,
    Q,

    /**
     * Resets every body: nominal angular velocity `omega` (body frame, rad/s),
     * orientation quaternion, and a uniform random error of up to
     * ±spread·|omega| on each angular velocity component.
     */
    launch(renderer, { omega, orientation, spread: error }) {
      omega0.value.set(...omega);
      q0.value.set(...orientation);
      spread.value = error;
      renderer.compute(initNode);
    },

    /** Advances all bodies by `steps` fixed steps of `stepDt` in one dispatch. */
    advance(renderer, stepDt, steps) {
      if (steps <= 0) return;
      dt.value = stepDt;
      substeps.value = steps;
      renderer.compute(stepNode);
    },
  };
}

/**
 * One sprite per body. `position(l, q)` maps the body state (TSL nodes
 * for body-frame L and orientation q) to a local position of the cloud object.
 */
export function createEnsembleCloud(ensemble, { color, size = 0.02, opacity = 0.5, position }) {
  // Normal blending: additive blending saturates thousands of overlapping dots to white.
  const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  material.positionNode = position(ensemble.L.toAttribute(), ensemble.Q.toAttribute());
  material.colorNode = vec4(new THREE.Color(color), float(opacity));
  material.scaleNode = float(size);

  const cloud = new THREE.Sprite(material);
  cloud.count = ensemble.count;
  cloud.frustumCulled = false;
  return cloud;
}

/** Position helper: a body-fixed point, expressed in world orientation. */
export const bodyPoint = (point) => (l, q) => rotateByQuaternion(q, vec3(...point));

/** Position helper: direction of the angular momentum in the body frame (unit sphere). */
export const bodyAngularMomentumDirection = () => (l) => normalize(l);
