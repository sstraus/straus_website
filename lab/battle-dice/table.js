/**
 * The set: a walnut dice tray with two felt halves on a dark table. The felt carries printed
 * contour lines, like a staff map. Waves from the dice light those lines as they pass.
 */
import * as THREE from 'three/webgpu';
import {
  Fn, color, float, vec2, vec3, uniform, uniformArray, mix, smoothstep, fwidth, abs, max, min, exp, fract, length,
  positionWorld, step, mx_noise_float, select,
} from 'three/tsl';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TRAY } from './throw.js';
import { SIDE_COLORS } from './palette.js';
import { glowOutput } from './post.js';

const FRAME_WIDTH = 0.85;
export const OUTER = { x: TRAY.outer + FRAME_WIDTH, z: TRAY.halfWidth + FRAME_WIDTH };
const DIVIDER_HEIGHT = TRAY.divider;
const MAX_WAVES = 8;
const WAVE_SPEED = 7.5;
const WAVE_LIFE = 1.6;

function roundedRect(Type, x0, z0, x1, z1, r) {
  const s = new Type();
  s.moveTo(x0 + r, z0);
  s.lineTo(x1 - r, z0).absarc(x1 - r, z0 + r, r, -Math.PI / 2, 0);
  s.lineTo(x1, z1 - r).absarc(x1 - r, z1 - r, r, 0, Math.PI / 2);
  s.lineTo(x0 + r, z1).absarc(x0 + r, z1 - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x0, z0 + r).absarc(x0 + r, z0 + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
const centred = (Type, x, z, r) => roundedRect(Type, -x, -z, x, z, r);

/** Extrudes a shape drawn on the ground from y0 up to y1. */
function raise(shape, y0, y1, bevel) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: y1 - y0 - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel,
    bevelThickness: bevel, bevelSegments: 5, curveSegments: 20,
  });
  return geometry.rotateX(-Math.PI / 2).translate(0, y0 + bevel, 0);
}

/** Walnut. The grain follows each rail and meets in a mitre at the corners. */
function walnut() {
  const material = new THREE.MeshPhysicalNodeMaterial({ clearcoat: 0.22, clearcoatRoughness: 0.4, specularIntensity: 0.5 });
  material.name = 'walnut';
  const p = positionWorld;
  // Along z: the two short rails, and the divider in the middle of the tray.
  const divider = step(abs(p.x), 0.5).mul(step(abs(p.z), TRAY.halfWidth));
  const shortRail = max(step(abs(p.z).sub(TRAY.halfWidth), abs(p.x).sub(TRAY.outer)), divider);
  const run = mix(p.x, p.z, shortRail);
  const cross = mix(p.z, p.x, shortRail);
  const q = vec3(run.mul(0.22), cross.mul(1.9), p.y.mul(1.9)).add(vec3(0, shortRail.mul(17), 0));
  const flow = mx_noise_float(q).mul(0.5).add(0.5);
  const rings = fract(flow.mul(6.5)).sub(0.5).abs().mul(2);
  const pores = mx_noise_float(vec3(run.mul(2.2), cross.mul(34), p.y.mul(34))).mul(0.5).add(0.5);
  const wood = mix(color(0x2b150a), color(0x7a4522), rings.mul(0.55).add(flow.mul(0.4)));
  material.colorNode = wood.mul(pores.mul(0.5).add(0.62));
  material.roughnessNode = mix(float(0.5), float(0.36), rings).add(pores.mul(0.1));
  return material;
}

function brass() {
  const material = new THREE.MeshStandardNodeMaterial({ metalness: 0.9 });
  material.name = 'brass';
  const brush = mx_noise_float(positionWorld.mul(vec3(3, 7, 3))).mul(0.5).add(0.5);
  material.colorNode = mix(color(0xa87a34), color(0xe3bd70), brush);
  material.roughnessNode = brush.mul(0.18).add(0.24);
  return material;
}

/** Waves travelling over the felt: [x, z, age, strength] and a colour for each. */
function createWaves() {
  const state = Array.from({ length: MAX_WAVES }, () => new THREE.Vector4(0, 0, WAVE_LIFE, 0));
  const colors = Array.from({ length: MAX_WAVES }, () => new THREE.Color(0, 0, 0));
  const stateNode = uniformArray(state);
  const colorNode = uniformArray(colors);
  let next = 0;
  return {
    add(x, z, strength, side) {
      state[next].set(x, z, 0, strength);
      colors[next].setHex(SIDE_COLORS[side].light);
      next = (next + 1) % MAX_WAVES;
    },
    update(dt) {
      for (const wave of state) {
        wave.z = Math.min(wave.z + dt, WAVE_LIFE);
        if (wave.z === WAVE_LIFE) wave.w = 0;
      }
    },
    /** Light of all waves at the ground point `at` (vec2 node). */
    light: Fn(([at]) => {
      const sum = vec3(0).toVar();
      for (let i = 0; i < MAX_WAVES; i++) {
        const wave = stateNode.element(i);
        const off = length(at.sub(wave.xy)).sub(wave.z.mul(WAVE_SPEED));
        // Sharp in front, a longer tail behind.
        const ring = exp(off.mul(off).mul(select(off.greaterThan(0), float(-9), float(-1.6))));
        sum.addAssign(colorNode.element(i).rgb.mul(ring).mul(wave.w).mul(exp(wave.z.mul(-2.6))));
      }
      return sum;
    }),
  };
}

function feltMaterial(waves, strips) {
  const material = new THREE.MeshPhysicalNodeMaterial({ sheen: 0.35, sheenRoughness: 0.6 });
  material.name = 'felt';
  material.sheenColor.set(0x8fa3c0);
  const at = positionWorld.xz;
  const defence = step(0, at.x);
  const fibre = mx_noise_float(vec3(at.mul(38), 1)).mul(0.5).add(0.5);
  const weave = mx_noise_float(vec3(at.mul(vec2(9, 13)), 4)).mul(0.5).add(0.5);

  // The land under the battle: eleven contour lines, every fifth one stronger.
  const land = mx_noise_float(vec3(at.mul(0.24), 7.3)).add(mx_noise_float(vec3(at.mul(0.62), 2.1)).mul(0.32)).mul(11);
  const contour = (h, width) => {
    const w = fwidth(h);
    const d = abs(fract(h.add(0.5)).sub(0.5));
    return smoothstep(w.mul(width + 0.8), w.mul(width), d).mul(smoothstep(0.7, 0.2, w));
  };
  const lines = max(contour(land, 0.55).mul(0.5), contour(land.div(5), 0.28)).toVar();

  const cloth = mix(color(0x191417), color(0x11161f), defence).mul(fibre.mul(0.6).add(weave.mul(0.25)).add(0.6));
  material.colorNode = mix(cloth, mix(color(0x75504a), color(0x4d6384), defence), lines.mul(0.42));
  material.roughnessNode = fibre.mul(0.1).add(0.88);

  // The light strip at the foot of the walls washes over the felt.
  const x = abs(at.x);
  const wall = min(min(x.sub(TRAY.inner), float(TRAY.outer).sub(x)), float(TRAY.halfWidth).sub(abs(at.y)));
  const wash = exp(wall.mul(-2.4)).mul(0.3).add(exp(wall.mul(-0.7)).mul(0.045));
  const side = mix(
    color(SIDE_COLORS.attack.light).mul(strips.attack),
    color(SIDE_COLORS.defence.light).mul(strips.defence), defence,
  );
  const wave = waves.light(at);
  material.emissiveNode = side.mul(wash).mul(fibre.mul(0.5).add(0.5)).add(wave.mul(lines.mul(2.6).add(fibre.mul(0.12)).add(0.03)));
  return material;
}

/** One material for both strips (one shader to build): colour and power come from the mesh. */
let stripShared = null;
function stripMaterial() {
  if (stripShared) return stripShared;
  stripShared = new THREE.MeshBasicNodeMaterial();
  stripShared.name = 'light strip';
  const tint = uniform(new THREE.Color()).onObjectUpdate(({ object }) => object.userData.tint);
  const power = uniform(1).onObjectUpdate(({ object }) => object.userData.power.value);
  stripShared.colorNode = tint.mul(power);
  stripShared.mrtNode = glowOutput(stripShared.colorNode);
  return stripShared;
}

function strip(side, power) {
  const sign = side === 'attack' ? -1 : 1;
  const inset = 0.05;
  const x0 = Math.min(sign * (TRAY.inner + inset), sign * (TRAY.outer - inset));
  const x1 = Math.max(sign * (TRAY.inner + inset), sign * (TRAY.outer - inset));
  const z = TRAY.halfWidth - inset;
  const outline = roundedRect(THREE.Path, x0, -z, x1, z, 0.2).getSpacedPoints(240).slice(0, -1);
  const curve = new THREE.CatmullRomCurve3(outline.map((p) => new THREE.Vector3(p.x, 0.07, p.y)), true);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 480, 0.035, 8, true), stripMaterial());
  mesh.userData = { tint: new THREE.Color(SIDE_COLORS[side].light), power };
  return mesh;
}

/** A slotted brass screw head: the slot is cut into the profile, so it needs no second material. */
function screw(material) {
  const head = new THREE.Mesh(new THREE.LatheGeometry([[0.2, 0], [0.18, 0.04], [0.12, 0.056], [0, 0.06]].map((p) => new THREE.Vector2(...p)), 32), material);
  const cut = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.045), material);
  cut.position.y = 0.05;
  cut.scale.y = 0.2;
  const group = new THREE.Group();
  group.add(head, cut);
  return group;
}

function lights(rig) {
  rig.add(new THREE.HemisphereLight(0x3a4f74, 0x07090d, 0.7));
  const spot = (hex, power, angle, position) => {
    const light = new THREE.SpotLight(hex, power, 70, angle, 0.7, 2);
    light.position.set(...position);
    rig.add(light, light.target);
    return light;
  };
  const key = spot(0xffe6c8, 1900, 0.52, [-5, 19, -5]);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 6;
  key.shadow.camera.far = 36;
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  spot(0xd6e4ff, 480, 0.6, [10, 12, -13]); // cool rim from the other side
  spot(0xbcd4ff, 420, 0.7, [4, 13, 17]); // soft fill from behind the camera
}

/** Builds the set. `rig` holds the lights: turn it with the camera, so both layouts look the same. */
export function createTable() {
  const waves = createWaves();
  const strips = { attack: uniform(1), defence: uniform(1) };
  const floor = new THREE.Group();
  const frame = new THREE.Group();
  const trim = new THREE.Group();
  const rig = new THREE.Group();

  const felt = new THREE.Mesh(new THREE.PlaneGeometry(2 * TRAY.outer + 0.2, 2 * TRAY.halfWidth + 0.2).rotateX(-Math.PI / 2), feltMaterial(waves, strips));
  felt.receiveShadow = true;
  floor.add(felt);

  const slate = new THREE.MeshStandardNodeMaterial({ transparent: true });
  slate.name = 'table';
  const grain = mx_noise_float(positionWorld.mul(vec3(1.4, 1, 7))).mul(0.5).add(0.5);
  slate.colorNode = mix(color(0x0b0f16), color(0x161d29), grain);
  slate.roughnessNode = grain.mul(0.2).add(0.5);
  slate.opacityNode = smoothstep(24, 9, length(positionWorld.xz));
  const table = new THREE.Mesh(new THREE.CircleGeometry(25, 96).rotateX(-Math.PI / 2), slate);
  table.position.y = -0.35;
  table.receiveShadow = true;
  floor.add(table);

  const rail = centred(THREE.Shape, OUTER.x, OUTER.z, 0.7);
  rail.holes.push(centred(THREE.Path, TRAY.outer, TRAY.halfWidth, 0.2));
  const divider = new RoundedBoxGeometry(2 * TRAY.inner, DIVIDER_HEIGHT + 0.2, 2 * TRAY.halfWidth + 0.1, 5, 0.09);
  const wood = walnut();
  for (const mesh of [
    new THREE.Mesh(raise(rail, -0.35, TRAY.rim, 0.13), wood),
    new THREE.Mesh(divider.translate(0, DIVIDER_HEIGHT / 2 - 0.1, 0), wood),
  ]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    frame.add(mesh);
  }

  // Brass: an inlay around the rim, one along the divider, a screw in each corner.
  const metal = brass();
  const line = (x, z, r, w) => {
    const ring = centred(THREE.Shape, x + w, z + w, r + w);
    ring.holes.push(centred(THREE.Path, x, z, r));
    return ring;
  };
  const mid = FRAME_WIDTH / 2;
  trim.add(new THREE.Mesh(raise(line(TRAY.outer + mid - 0.06, TRAY.halfWidth + mid - 0.06, 0.36, 0.12), TRAY.rim - 0.03, TRAY.rim + 0.012, 0.006), metal));
  const spine = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.05, 2 * TRAY.halfWidth, 3, 0.012), metal);
  spine.position.y = DIVIDER_HEIGHT - 0.008;
  trim.add(spine);
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz], i) => {
    const s = screw(metal);
    s.position.set(sx * (TRAY.outer + 0.33), TRAY.rim, sz * (TRAY.halfWidth + 0.33));
    s.rotation.y = 0.5 + i * 1.1;
    trim.add(s);
  });
  for (const mesh of trim.children) mesh.receiveShadow = true;
  trim.add(strip('attack', strips.attack), strip('defence', strips.defence));

  lights(rig);
  return { floor, frame, trim, rig, waves, strips };
}
