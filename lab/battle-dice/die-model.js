/**
 * A die of polished resin. One geometry and one material for all six dice: what differs per die
 * (side, glow, fade) comes from `mesh.userData` through per-object uniforms.
 * The pips are real dimples in the shading: the fragment shader finds the nearest of the 21 pips
 * and bends the normal into a spherical cup, so they stay sharp at any zoom.
 */
import * as THREE from 'three/webgpu';
import {
  Fn, If, color, float, vec3, vec4, uniform, mix, smoothstep, fwidth, length, max, min, abs, normalize,
  positionGeometry, normalGeometry, transformNormalToView, normalView, positionViewDirection, dot,
  mx_noise_float, sqrt,
} from 'three/tsl';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FACE_NORMALS } from './throw.js';
import { SIDE_COLORS } from './palette.js';

const PIP_OFFSET = 0.235;
const PIP_RADIUS = 0.088;
const LAYOUT = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  5: [[-1, -1], [-1, 1], [0, 0], [1, -1], [1, 1]],
  6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
};

/** [x, y, z, radius] of every pip, on the surface of the unit cube. */
export function pipCentres() {
  const pips = [];
  for (const [value, normal] of Object.entries(FACE_NORMALS)) {
    const axis = normal.findIndex((n) => n !== 0);
    for (const [u, v] of LAYOUT[value]) {
      const centre = [0, 0, 0];
      centre[axis] = normal[axis] / 2;
      centre[(axis + 1) % 3] = u * PIP_OFFSET;
      centre[(axis + 2) % 3] = v * PIP_OFFSET;
      pips.push([...centre, value === '1' ? PIP_RADIUS * 1.45 : PIP_RADIUS]);
    }
  }
  return pips;
}

const perObject = (key) => uniform(0).onObjectUpdate(({ object }) => object.userData[key]);

function dieMaterial(envMap) {
  const material = new THREE.MeshPhysicalNodeMaterial({ clearcoat: 1, clearcoatRoughness: 0.04, metalness: 0 });
  material.name = 'resin';
  material.envMap = envMap;
  material.envMapIntensity = 0.22;
  const defence = perObject('defence');
  const glow = perObject('glow');
  const fade = perObject('fade');
  const p = positionGeometry;

  // Nearest pip: offset from its centre (in pip radii) and the distance.
  const pip = Fn(() => {
    const best = vec4(9, 9, 9, 9).toVar();
    for (const [x, y, z, radius] of pipCentres()) {
      const d = p.sub(vec3(x, y, z)).div(radius).toVar();
      const l = length(d).toVar();
      If(l.lessThan(best.w), () => { best.assign(vec4(d, l)); });
    }
    return best;
  })().toVar();
  const edge = fwidth(pip.w).mul(0.8);
  const inPip = smoothstep(float(1).add(edge), float(1).sub(edge), pip.w);

  // A cup of sphere radius 1.25 (in pip radii). Its normal leans towards the axis of the pip.
  const cup = normalGeometry.sub(pip.xyz.div(sqrt(max(float(1.56).sub(pip.w.mul(pip.w)), 0.1))));
  material.normalNode = transformNormalToView(normalize(mix(normalGeometry, cup, inPip)));
  material.clearcoatNormalNode = material.normalNode;

  // Resin: light gathers in the edges and the corners, the middle of a face is deep. The second
  // largest coordinate is 0 in the middle of a face and 0.5 at an edge.
  const a = abs(p);
  const second = max(min(a.x, a.y), min(max(a.x, a.y), a.z));
  const rim = smoothstep(0.22, 0.5, second);
  const swirl = mx_noise_float(p.mul(2.6).add(mx_noise_float(p.mul(3.1)).mul(1.4))).mul(0.5).add(0.5);
  const tone = (key) => mix(color(SIDE_COLORS.attack[key]), color(SIDE_COLORS.defence[key]), defence);
  const resin = mix(mix(tone('deep'), tone('body'), swirl.mul(0.55).add(0.3)), tone('edge'), rim.mul(0.45));
  const spent = mix(color(0x15181d), color(0x272c34), swirl);
  const body = mix(resin, spent, fade);
  const enamel = mix(color(0xf6f1e4), color(0x8b9099), fade).mul(smoothstep(1.05, 0.55, pip.w).mul(0.3).add(0.7));
  material.colorNode = mix(body, enamel, inPip);
  material.roughnessNode = mix(mix(float(0.2), float(0.9), fade), float(0.45), inPip);

  material.clearcoatNode = float(1).sub(fade.mul(0.9)); // a beaten die is dull

  const facing = abs(dot(normalView, positionViewDirection));
  const halo = float(1).sub(facing).pow(3).mul(1.1).add(rim.mul(0.4)).add(0.04);
  material.emissiveNode = tone('light').mul(halo).mul(float(1).sub(inPip)).mul(glow);
  return material;
}

/** Six dice: `dice.attack[i]` and `dice.defence[i]`, each { group, mesh }. The pips turn on `mesh`. */
export function createDice(envMap, count) {
  const geometry = new RoundedBoxGeometry(1, 1, 1, 8, 0.135);
  const material = dieMaterial(envMap);
  const make = (defence) => Array.from({ length: count }, () => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { defence, glow: 0, fade: 0 };
    const group = new THREE.Group();
    group.add(mesh);
    return { group, mesh };
  });
  return { attack: make(0), defence: make(1) };
}
