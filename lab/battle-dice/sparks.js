/** Sparks: short glowing streaks that fly, fall and die. One instanced mesh per side. */
import * as THREE from 'three/webgpu';
import { color } from 'three/tsl';
import { SIDE_COLORS } from './palette.js';
import { glowOutput, unlit } from './post.js';

const COUNT = 160;
const FALL = 26;

export function createSparks(side) {
  const material = new THREE.MeshBasicNodeMaterial();
  material.name = 'spark';
  material.colorNode = color(SIDE_COLORS[side].light).add(0.22).mul(2.4);
  material.mrtNode = glowOutput(material.colorNode);
  const mesh = unlit(new THREE.InstancedMesh(new THREE.BoxGeometry(0.028, 0.028, 1), material, COUNT));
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
