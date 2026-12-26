/** Sparks: short glowing streaks that fly, fall and die. One instanced mesh per side. */
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { SIDE_COLORS } from './palette.js';
import { glowOutput } from './post.js';

const COUNT = 160;
const FALL = 26;

/** One material for both sides (one shader to build): the colour comes from the mesh. */
let shared = null;
function sparkMaterial() {
  if (shared) return shared;
  shared = new THREE.MeshBasicNodeMaterial();
  shared.name = 'spark';
  const tint = uniform(new THREE.Color()).onObjectUpdate(({ object }) => object.userData.tint);
  shared.colorNode = tint.add(0.22).mul(2.4);
  shared.mrtNode = glowOutput(shared.colorNode);
  return shared;
}

export function createSparks(side) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.028, 0.028, 1), sparkMaterial(), COUNT);
  mesh.userData.tint = new THREE.Color(SIDE_COLORS[side].light);
  mesh.frustumCulled = false;
  const sparks = Array.from({ length: COUNT }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 1, life: 1 }));
  const helper = new THREE.Object3D();
  const ahead = new THREE.Vector3();
  let next = 0;
  let alive = true; // the first update writes every matrix

  return {
    mesh,
    burst(x, y, z, count, speed) {
      for (let i = 0; i < count; i++) {
        const spark = sparks[next];
        next = (next + 1) % COUNT;
        const angle = Math.random() * Math.PI * 2;
        const flat = speed * (0.35 + Math.random() * 0.65);
        spark.p.set(x, y, z);
        spark.v.set(Math.cos(angle) * flat, speed * (0.3 + Math.random() * 0.9), Math.sin(angle) * flat);
        spark.age = 0;
        spark.life = 0.3 + Math.random() * 0.5;
      }
      alive = true;
    },
    update(dt) {
      if (!alive) return;
      alive = false;
      sparks.forEach((s, i) => {
        s.age += dt;
        const left = Math.max(0, 1 - s.age / s.life);
        if (left > 0) {
          alive = true;
          s.v.y -= FALL * dt;
          s.p.addScaledVector(s.v, dt);
          if (s.p.y < 0.03) { s.p.y = 0.03; s.v.y *= -0.4; }
        }
        helper.position.copy(s.p);
        helper.lookAt(ahead.copy(s.p).add(s.v));
        helper.scale.set(left, left, left * Math.min(0.6, 0.03 * s.v.length()));
        helper.updateMatrix();
        mesh.setMatrixAt(i, helper.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
