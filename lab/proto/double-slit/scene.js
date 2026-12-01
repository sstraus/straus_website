/**
 * The diorama, built around the screen. The viewer stands on the beam axis:
 *   - the detector cabinet faces the viewer: a dark phosphor screen in a bolted
 *     bezel, and under it the display that counts where the electrons land;
 *   - the slit foil stands in front of the screen on two pillars, thin and
 *     translucent so the screen stays in view; a lamp on the right pillar
 *     can watch the slits;
 *   - the electron gun stands behind the viewer (the Overview view shows it).
 * The vacuum pipe from the gun to the screen is left out so the path can be seen.
 * Every mesh is procedural and stands on the floor, a pillar or the cabinet.
 */
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  color, mix, screenUV, smoothstep, length, vec2, vec3, vec4, float, positionWorld, mx_noise_float, uniform, lights, mrt,
} from 'three/tsl';
import { SCREEN, SLIT, PLATE_Z, GUN } from './layout.js';

export const DISPLAY = { width: 2 * SCREEN.halfWidth, height: 0.62, y: 0.64 };
const FOIL = { halfWidth: 1.21, halfHeight: SLIT.height / 2 + 0.2 };
const HEM = 0.035; // steel frame round the foil
const PILLAR = { x: FOIL.halfWidth + HEM + 0.045, half: 0.045 };
const PILLAR_TOP = SCREEN.y + FOIL.halfHeight + HEM + 0.12;
export const LAMP = { position: [PILLAR.x, PILLAR_TOP + 0.3, PLATE_Z + 0.34] };
const CABINET = { halfWidth: 1.78, bottom: 0.12, top: SCREEN.y + 1.38, depth: 1.1 };
const FRONT = -0.04; // the cabinet face; the phosphor sits at z = 0, inside the bezel

const TO_X = new THREE.Euler(0, 0, -Math.PI / 2); // lays a y-axis part along +x
const FACE_X = new THREE.Euler(0, Math.PI / 2, 0); // turns an xy-plane part to face +x

function standard(hex, roughness, metalness, extra = {}) {
  return new THREE.MeshStandardNodeMaterial({ color: hex, roughness, metalness, ...extra });
}

/** Brushed metal: fine streaks along x in both colour and roughness. */
function brushed(hex, roughness, metalness) {
  const material = standard(hex, roughness, metalness);
  const p = positionWorld;
  const streak = mx_noise_float(vec3(p.x.mul(3), p.y.mul(220), p.z.mul(220))).mul(0.5).add(0.5);
  const blotch = mx_noise_float(p.mul(2.5)).mul(0.5).add(0.5);
  material.colorNode = color(hex).mul(streak.mul(0.12).add(0.94)).mul(blotch.mul(0.08).add(0.96));
  material.roughnessNode = float(roughness).add(streak.mul(0.1)).add(blotch.mul(0.05));
  return material;
}

/** Grainy matte surface: fine noise in colour and roughness. */
function grainy(hex, roughness, scale, amount) {
  const material = standard(hex, roughness, 0);
  const grain = mx_noise_float(positionWorld.mul(scale)).mul(0.5).add(0.5);
  material.colorNode = color(hex).mul(grain.mul(amount).add(1 - amount / 2));
  material.roughnessNode = float(roughness).add(grain.mul(0.05));
  return material;
}

/** Lacquered cabinet paint with a faint orange peel. */
function paint(hex) {
  const material = new THREE.MeshPhysicalNodeMaterial({ color: hex, roughness: 0.45, clearcoat: 0.7, clearcoatRoughness: 0.18 });
  const peel = mx_noise_float(positionWorld.mul(38)).mul(0.5).add(0.5);
  material.colorNode = color(hex).mul(peel.mul(0.06).add(0.97));
  material.roughnessNode = float(0.42).add(peel.mul(0.08));
  return material;
}

function glass(opacity = 0.14) {
  return new THREE.MeshPhysicalNodeMaterial({
    color: 0xd6ecff, roughness: 0.03, metalness: 0, transparent: true, opacity,
    clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, side: THREE.DoubleSide,
  });
}

const materials = {
  steel: brushed(0xb4bcc6, 0.22, 1),
  darkSteel: brushed(0x4a525d, 0.34, 0.9),
  anodised: standard(0x16191e, 0.48, 0.45),
  paint: paint(0x27303c),
  ceramic: new THREE.MeshPhysicalNodeMaterial({ color: 0xece7dd, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
  gasket: standard(0xd08850, 0.22, 1),
  cable: standard(0xffa657, 0.55, 0),
  rubber: grainy(0x0d0f12, 0.85, 90, 0.2),
  // A dark matte powder that does not glow: only the hits emit, so the dark stripes stay dark.
  phosphor: grainy(0x1b221f, 0.95, 260, 0.25),
  // The slit foil: thin blackened metal, drawn translucent so the screen behind it stays in view.
  foil: new THREE.MeshStandardNodeMaterial({
    color: 0x2a2f37, roughness: 0.35, metalness: 0.9, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide,
  }),
  glass: glass(),
};

function mesh(geometry, material, { position = [0, 0, 0], rotation = null, shadows = true } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...position);
  if (rotation) m.rotation.copy(rotation);
  m.castShadow = shadows;
  m.receiveShadow = shadows;
  return m;
}

const box = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
const cylinder = (r, length, segments = 64) => new THREE.CylinderGeometry(r, r, length, segments);
const ring = (r, tube, arc = Math.PI * 2) => new THREE.TorusGeometry(r, tube, 16, 96, arc);

/** A disc (or an annulus from `inner`) along y with chamfered edges, so highlights run along the rims. */
function disc(radius, thickness, inner = 0, chamfer = Math.min(0.012, thickness / 3)) {
  const h = thickness / 2;
  const points = [
    [inner, -h], [radius - chamfer, -h], [radius, -h + chamfer], [radius, h - chamfer], [radius - chamfer, h], [inner, h],
  ];
  if (inner > 0) points.push([inner, -h]);
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 96);
}

function roundedRect(path, w, h, r) {
  const x = -w / 2;
  const y = -h / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r);
  path.quadraticCurveTo(x, y, x + r, y);
  return path;
}

/** A bevelled rectangular frame in the xy plane, extruded along +z. */
function bezel(outerW, outerH, innerW, innerH, depth, r = 0.07) {
  const shape = roundedRect(new THREE.Shape(), outerW, outerH, r);
  shape.holes.push(roundedRect(new THREE.Path(), innerW, innerH, r * 0.35));
  return new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 12,
  });
}

/** Hex heads facing +z at the given (x, y) points, as one instanced mesh. */
function hexHeads(points, z, material, head = 0.026) {
  const geometry = new THREE.CylinderGeometry(head, head, 0.02, 6).rotateX(Math.PI / 2);
  const heads = new THREE.InstancedMesh(geometry, material, points.length);
  const m = new THREE.Matrix4();
  points.forEach(([x, y], i) => heads.setMatrixAt(i, m.makeTranslation(x, y, z)));
  heads.castShadow = true;
  heads.receiveShadow = true;
  return heads;
}

/** Points spaced along the midline of a w × h frame, `nx` per long side and `ny` per short side. */
function frameBolts(w, h, nx, ny, cy = 0) {
  const points = [];
  for (let i = 0; i < nx; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / nx;
    points.push([x, cy - h / 2], [x, cy + h / 2]);
  }
  for (let i = 1; i < ny; i++) {
    const y = cy - h / 2 + (h * i) / ny;
    points.push([-w / 2, y], [w / 2, y]);
  }
  return points;
}

/** Hex bolts on a circle round the x axis, as one instanced mesh. */
function boltCircle(count, circle, x, material, head = 0.028) {
  const geometry = new THREE.CylinderGeometry(head, head, 0.024, 6).rotateZ(Math.PI / 2);
  const bolts = new THREE.InstancedMesh(geometry, material, count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * Math.PI * 2;
    m.makeRotationX(a).setPosition(x, Math.cos(a) * circle, Math.sin(a) * circle);
    bolts.setMatrixAt(i, m);
  }
  bolts.castShadow = true;
  bolts.receiveShadow = true;
  return bolts;
}

/**
 * A ConFlat joint along x, centred on the gasket: two flanges with a bore of
 * radius `inner`, the copper gasket edge between them, hex heads on one side
 * and nuts on the other.
 */
function cfJoint(bolts, left, right = left, inner = 0) {
  const joint = new THREE.Group();
  const t = 0.05;
  joint.add(mesh(disc(left, t, inner), materials.steel, { position: [-t / 2 - 0.004, 0, 0], rotation: TO_X }));
  joint.add(mesh(disc(right, t, inner), materials.steel, { position: [t / 2 + 0.004, 0, 0], rotation: TO_X }));
  joint.add(mesh(disc(Math.min(left, right) - 0.035, 0.008, inner), materials.gasket, { rotation: TO_X }));
  const circle = Math.min(left, right) - 0.055;
  joint.add(boltCircle(bolts, circle, -t - 0.016, materials.darkSteel));
  joint.add(boltCircle(bolts, circle, t + 0.016, materials.darkSteel, 0.024));
  return joint;
}

/** The studio floor: grounds the parts, then fades into the backdrop, so there is no horizon line. */
function buildFloor(group) {
  const material = grainy(0x1a1f27, 0.9, 6, 0.12);
  material.transparent = true;
  const reach = length(positionWorld.xz.sub(vec2(0, 3)));
  material.opacityNode = smoothstep(15, 6, reach);
  const floor = mesh(new THREE.CircleGeometry(15, 96).rotateX(-Math.PI / 2), material, { shadows: false });
  floor.position.z = 3;
  floor.receiveShadow = true;
  floor.renderOrder = -1;
  group.add(floor);
}

/** The turbo pump behind the cabinet that keeps the detector under vacuum. */
function buildPump(group, portX, portZ) {
  const top = CABINET.top;
  group.add(mesh(cylinder(0.1, 0.3), materials.steel, { position: [portX, top + 0.15, portZ] }));
  const port = cfJoint(8, 0.2, 0.2, 0.085);
  port.rotation.z = Math.PI / 2;
  port.position.set(portX, top + 0.33, portZ);
  group.add(port);
  const pumpZ = portZ - 1.35;
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(portX, top + 0.37, portZ), new THREE.Vector3(portX, top + 0.62, portZ - 0.15),
    new THREE.Vector3(portX, top + 0.55, pumpZ + 0.2), new THREE.Vector3(portX, 1.3, pumpZ), new THREE.Vector3(portX, 1.02, pumpZ),
  ]);
  group.add(mesh(new THREE.TubeGeometry(path, 64, 0.085, 24), materials.steel));
  const convolutions = new THREE.InstancedMesh(new THREE.TorusGeometry(0.088, 0.012, 8, 32), materials.steel, 40);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < 40; i++) {
    const t = 0.05 + (i / 39) * 0.9;
    q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), path.getTangentAt(t));
    m.compose(path.getPointAt(t), q, new THREE.Vector3(1, 1, 1));
    convolutions.setMatrixAt(i, m);
  }
  convolutions.castShadow = true;
  group.add(convolutions);
  group.add(mesh(disc(0.2, 0.05), materials.steel, { position: [portX, 1.0, pumpZ] }));
  group.add(mesh(cylinder(0.2, 0.9), materials.darkSteel, { position: [portX, 0.52, pumpZ] }));
  for (let i = 0; i < 6; i++) group.add(mesh(disc(0.235, 0.018), materials.steel, { position: [portX, 0.3 + i * 0.07, pumpZ] }));
  group.add(mesh(box(0.34, 0.2, 0.26, 0.03), materials.anodised, { position: [portX + 0.36, 0.1, pumpZ] }));
  group.add(mesh(disc(0.26, 0.05), materials.anodised, { position: [portX, 0.05, pumpZ] }));
}

/** The detector cabinet: phosphor screen, display, feet, handles, vents, vacuum port. */
function buildDetector(group) {
  const parts = {};
  const { halfWidth: hw, bottom, top, depth } = CABINET;
  const height = top - bottom;
  const back = FRONT - depth;
  group.add(mesh(box(2 * hw, height, depth, 0.07), materials.paint, { position: [0, bottom + height / 2, FRONT - depth / 2] }));

  // Screen: the phosphor sits 4 cm behind the bezel face, as in a real detector window.
  const sw = 2 * SCREEN.halfWidth + 0.02;
  const sh = 2 * SCREEN.halfHeight + 0.02;
  const screenBezel = mesh(bezel(sw + 0.34, sh + 0.34, sw, sh, 0.07), materials.steel, { position: [0, SCREEN.y, FRONT] });
  group.add(screenBezel);
  group.add(hexHeads(frameBolts(sw + 0.17, sh + 0.17, 10, 6, SCREEN.y), FRONT + 0.092, materials.darkSteel));
  parts.screen = new THREE.Group();
  parts.screen.position.set(0, SCREEN.y, 0);
  parts.screen.add(mesh(new THREE.PlaneGeometry(sw, sh), materials.phosphor, { shadows: false }));
  group.add(parts.screen);

  // Display: the counts of the screen above it, column for column.
  const dw = DISPLAY.width + 0.02;
  const dh = DISPLAY.height + 0.02;
  group.add(mesh(bezel(dw + 0.34, dh + 0.2, dw, dh, 0.05), materials.darkSteel, { position: [0, DISPLAY.y, FRONT] }));
  group.add(hexHeads(frameBolts(dw + 0.17, dh + 0.1, 8, 1, DISPLAY.y), FRONT + 0.072, materials.steel, 0.02));
  parts.display = mesh(new THREE.PlaneGeometry(DISPLAY.width, DISPLAY.height), materials.anodised, { position: [0, DISPLAY.y, 0], shadows: false });
  group.add(parts.display);

  // Levelling feet under the four corners.
  for (const x of [-hw + 0.22, hw - 0.22]) for (const z of [FRONT - 0.2, back + 0.2]) {
    group.add(mesh(disc(0.1, 0.03), materials.rubber, { position: [x, 0.015, z] }));
    group.add(mesh(cylinder(0.035, bottom - 0.03, 24), materials.steel, { position: [x, 0.03 + (bottom - 0.03) / 2, z] }));
    group.add(mesh(cylinder(0.06, 0.04, 6), materials.darkSteel, { position: [x, 0.075, z] }));
  }

  // Carry handles on both sides and cooling vents below them.
  const vents = new THREE.InstancedMesh(new RoundedBoxGeometry(0.02, 0.035, 0.56, 2, 0.008), materials.rubber, 20);
  const m = new THREE.Matrix4();
  [-1, 1].forEach((s, k) => {
    // A half torus: its legs meet the side at z = ±0.2, its grip stands 0.2 out.
    const arc = ring(0.2, 0.022, Math.PI).rotateZ(-s * Math.PI / 2).rotateX(Math.PI / 2);
    group.add(mesh(arc, materials.steel, { position: [s * hw, SCREEN.y + 0.2, FRONT - depth / 2] }));
    for (const dz of [-0.2, 0.2]) {
      group.add(mesh(disc(0.04, 0.02), materials.darkSteel, { position: [s * (hw + 0.01), SCREEN.y + 0.2, FRONT - depth / 2 + dz], rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
    }
    for (let i = 0; i < 10; i++) vents.setMatrixAt(k * 10 + i, m.makeTranslation(s * hw, 0.55 + i * 0.075, FRONT - depth / 2));
  });
  group.add(vents);

  buildPump(group, 0.95, FRONT - depth / 2 - 0.12);
  return parts;
}

/** The slit foil in its steel hem, held by two pillars; the slit edges are steel knife edges. */
function buildSlitStage(group) {
  const parts = {};
  const { halfWidth: fw, halfHeight: fh } = FOIL;
  const y = SCREEN.y;

  const shape = new THREE.Shape();
  shape.moveTo(-fw, -fh);
  shape.lineTo(fw, -fh);
  shape.lineTo(fw, fh);
  shape.lineTo(-fw, fh);
  shape.closePath();
  for (const s of [-1, 1]) {
    const x = (s * SLIT.separation) / 2;
    const hole = new THREE.Path();
    hole.moveTo(x - SLIT.width / 2, -SLIT.height / 2);
    hole.lineTo(x + SLIT.width / 2, -SLIT.height / 2);
    hole.lineTo(x + SLIT.width / 2, SLIT.height / 2);
    hole.lineTo(x - SLIT.width / 2, SLIT.height / 2);
    hole.closePath();
    shape.holes.push(hole);
  }
  // Nothing on the stage casts a shadow: a bar's shadow on the phosphor would read as a stripe.
  const foil = mesh(new THREE.ShapeGeometry(shape), materials.foil, { position: [0, y, PLATE_Z], shadows: false });
  foil.renderOrder = 2;
  group.add(foil);

  // Hem: four bars round the foil.
  for (const s of [-1, 1]) {
    group.add(mesh(box(2 * fw + 2 * HEM, HEM, 0.03, 0.008), materials.steel, { position: [0, y + s * (fh + HEM / 2), PLATE_Z], shadows: false }));
    group.add(mesh(box(HEM, 2 * fh, 0.03, 0.008), materials.steel, { position: [s * (fw + HEM / 2), y, PLATE_Z], shadows: false }));
  }
  // Knife edges round each slit.
  const edge = 0.016;
  for (const s of [-1, 1]) {
    const x = (s * SLIT.separation) / 2;
    for (const e of [-1, 1]) {
      group.add(mesh(box(edge, SLIT.height + 2 * edge, 0.014, 0.004), materials.steel, { position: [x + e * (SLIT.width / 2 + edge / 2), y, PLATE_Z], shadows: false }));
      group.add(mesh(box(SLIT.width, edge, 0.014, 0.004), materials.steel, { position: [x, y + e * (SLIT.height / 2 + edge / 2), PLATE_Z], shadows: false }));
    }
  }

  // The slits glow for an instant when an electron passes: both without the lamp, one with it.
  parts.slitGlow = [uniform(0), uniform(0)];
  parts.slitTint = uniform(new THREE.Color(0x79c0ff));
  [1, -1].forEach((s, i) => {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    material.colorNode = parts.slitTint.mul(parts.slitGlow[i]);
    const glow = mesh(new THREE.PlaneGeometry(SLIT.width, SLIT.height), material, { position: [(s * SLIT.separation) / 2, y, PLATE_Z], shadows: false });
    glow.renderOrder = 3;
    group.add(glow);
  });

  // Pillars on base plates, clamped to the hem at three heights.
  for (const s of [-1, 1]) {
    const x = s * PILLAR.x;
    group.add(mesh(box(0.38, 0.03, 0.38, 0.01), materials.anodised, { position: [x, 0.015, PLATE_Z] }));
    for (const [dx, dz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
      group.add(mesh(cylinder(0.018, 0.016, 6), materials.darkSteel, { position: [x + dx, 0.038, PLATE_Z + dz] }));
    }
    group.add(mesh(box(2 * PILLAR.half, PILLAR_TOP - 0.03, 2 * PILLAR.half, 0.012), materials.darkSteel, { position: [x, 0.03 + (PILLAR_TOP - 0.03) / 2, PLATE_Z], shadows: false }));
    for (const dy of [-0.75, 0, 0.75]) {
      group.add(mesh(box(0.13, 0.07, 0.07, 0.012), materials.anodised, { position: [x - s * 0.05, y + dy * fh, PLATE_Z], shadows: false }));
    }
    group.add(mesh(box(0.12, 0.03, 0.12, 0.01), materials.steel, { position: [x, PILLAR_TOP + 0.015, PLATE_Z], shadows: false }));
  }
  return parts;
}

/** The lamp that watches the slits, on a bracket at the top of the right pillar. */
function buildLamp(group) {
  const parts = {};
  const head = new THREE.Vector3(...LAMP.position);
  const slits = new THREE.Vector3(0, SCREEN.y, PLATE_Z);
  const base = new THREE.Vector3(PILLAR.x, PILLAR_TOP + 0.03, PLATE_Z);

  // A post up from the pillar cap, then a short arm forward to the head's yoke.
  group.add(mesh(cylinder(0.022, head.y - base.y - 0.1, 24), materials.steel, { position: [base.x, (base.y + head.y - 0.1) / 2, base.z], shadows: false }));
  const armLength = head.z - base.z;
  group.add(mesh(cylinder(0.02, armLength, 24), materials.steel, { position: [base.x, head.y - 0.1, (base.z + head.z) / 2], rotation: new THREE.Euler(Math.PI / 2, 0, 0), shadows: false }));
  group.add(mesh(box(0.07, 0.07, 0.07, 0.015), materials.anodised, { position: [base.x, head.y - 0.1, base.z], shadows: false }));
  group.add(mesh(cylinder(0.018, 0.1, 16), materials.steel, { position: [head.x, head.y - 0.05, head.z], shadows: false }));

  // Head: built along +z, then aimed at the slits.
  const lamp = new THREE.Group();
  lamp.position.copy(head);
  lamp.lookAt(slits);
  lamp.add(mesh(cylinder(0.08, 0.2).rotateX(Math.PI / 2), materials.anodised, { shadows: false }));
  for (let i = 0; i < 5; i++) lamp.add(mesh(disc(0.1, 0.01).rotateX(Math.PI / 2), materials.darkSteel, { position: [0, 0, -0.08 + i * 0.03], shadows: false }));
  lamp.add(mesh(disc(0.09, 0.024, 0.066).rotateX(Math.PI / 2), materials.steel, { position: [0, 0, 0.105], shadows: false }));
  parts.lampLens = standard(0x202020, 0.1, 0, { emissive: 0xffe2b0, emissiveIntensity: 0.05 });
  lamp.add(mesh(new THREE.CircleGeometry(0.068, 48), parts.lampLens, { position: [0, 0, 0.11], shadows: false }));
  // Its cable runs down the back of the pillar to the floor.
  lamp.add(mesh(cylinder(0.012, 0.08, 12).rotateX(Math.PI / 2), materials.rubber, { position: [0, 0, -0.14], shadows: false }));
  group.add(lamp);
  lamp.updateMatrixWorld();
  const cable = new THREE.CatmullRomCurve3([
    lamp.localToWorld(new THREE.Vector3(0, 0, -0.18)), new THREE.Vector3(base.x + 0.02, head.y + 0.05, base.z - 0.1),
    new THREE.Vector3(base.x, PILLAR_TOP - 0.2, PLATE_Z - PILLAR.half - 0.014), new THREE.Vector3(base.x, 0.4, PLATE_Z - PILLAR.half - 0.014),
    new THREE.Vector3(base.x, 0.012, PLATE_Z - 0.45),
  ]);
  group.add(mesh(new THREE.TubeGeometry(cable, 64, 0.012, 8), materials.rubber, { shadows: false }));

  // The light on the slits. It never reaches the phosphor (see buildScene), so it cannot hide the dots.
  parts.lampLight = new THREE.SpotLight(0xffd9a0, 0, 5, 0.5, 0.6, 1.5);
  parts.lampLight.position.copy(head);
  parts.lampLight.target.position.copy(slits);
  group.add(parts.lampLight, parts.lampLight.target);
  return parts;
}

/**
 * A floor pedestal in the gun's frame (beam along +x at y = 0): a base plate,
 * a post and a saddle with a clamp band round a part of `radius`.
 */
function pedestal(group, x, radius, floor) {
  const top = -radius - 0.03;
  group.add(mesh(box(0.42, 0.04, 0.42, 0.012), materials.anodised, { position: [x, floor + 0.02, 0] }));
  const post = top - 0.06 - (floor + 0.04);
  group.add(mesh(cylinder(0.045, post), materials.steel, { position: [x, floor + 0.04 + post / 2, 0] }));
  group.add(mesh(box(0.2, 0.06, 0.34, 0.015), materials.darkSteel, { position: [x, top - 0.03, 0] }));
  const band = ring(radius + 0.012, 0.014, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2);
  group.add(mesh(band, materials.darkSteel, { position: [x, 0, 0] }));
  for (const s of [-1, 1]) {
    group.add(mesh(cylinder(0.018, 0.05, 12), materials.darkSteel, { position: [x, 0, s * (radius + 0.035)], rotation: new THREE.Euler(Math.PI / 2, 0, 0) }));
  }
}

/**
 * The electron gun, built with the beam along +x and the anode hole at the
 * origin, then turned to fire along −z from behind the viewer.
 */
function buildGun(group) {
  const parts = {};
  const gun = new THREE.Group();
  gun.rotation.y = Math.PI / 2; // local +x → world −z
  gun.position.set(0, SCREEN.y, GUN.z);
  group.add(gun);
  const floor = -SCREEN.y;

  // High-voltage feedthrough: a ribbed ceramic insulator with a steel cap and the cable socket.
  gun.add(mesh(cylinder(0.26, 1.0), materials.ceramic, { position: [-1.56, 0, 0], rotation: TO_X }));
  for (let i = 0; i < 7; i++) gun.add(mesh(ring(0.28, 0.04), materials.ceramic, { position: [-1.96 + i * 0.13, 0, 0], rotation: FACE_X }));
  gun.add(mesh(disc(0.3, 0.08), materials.steel, { position: [-2.09, 0, 0], rotation: TO_X }));
  gun.add(mesh(cylinder(0.08, 0.22), materials.steel, { position: [-2.22, 0, 0], rotation: TO_X }));

  // Glass bell round the electrodes, between two CF joints; a short nozzle carries the beam out.
  const rear = cfJoint(12, 0.46);
  rear.position.set(-1.0, 0, 0);
  gun.add(rear);
  gun.add(mesh(cylinder(0.4, 0.98), materials.glass, { position: [-0.45, 0, 0], rotation: TO_X, shadows: false }));
  const front = cfJoint(12, 0.5, 0.5, 0.1);
  front.position.set(0.1, 0, 0);
  gun.add(front);
  gun.add(mesh(cylinder(0.1, 0.36), materials.steel, { position: [0.34, 0, 0], rotation: TO_X }));
  gun.add(mesh(disc(0.16, 0.04, 0.02), materials.steel, { position: [0.53, 0, 0], rotation: TO_X }));

  // Four ceramic rods carry the Wehnelt cap and the anode off the rear flange.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    gun.add(mesh(cylinder(0.016, 0.9, 12), materials.ceramic, { position: [-0.5, Math.cos(a) * 0.28, Math.sin(a) * 0.28], rotation: TO_X }));
  }
  gun.add(mesh(disc(0.28, 0.03, 0.035), materials.steel, { position: [-0.04, 0, 0], rotation: TO_X }));
  gun.add(mesh(cylinder(0.12, 0.22), materials.darkSteel, { position: [-0.6, 0, 0], rotation: TO_X }));
  gun.add(mesh(disc(0.3, 0.02, 0.12), materials.steel, { position: [-0.6, 0, 0], rotation: TO_X }));

  // The tungsten hairpin.
  const hairpin = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.49, 0.05, 0), new THREE.Vector3(-0.4, 0.012, 0), new THREE.Vector3(-0.35, 0, 0),
    new THREE.Vector3(-0.4, -0.012, 0), new THREE.Vector3(-0.49, -0.05, 0),
  ]);
  parts.filament = standard(0x111111, 0.4, 0, { emissive: 0xffa657, emissiveIntensity: 0 });
  gun.add(mesh(new THREE.TubeGeometry(hairpin, 32, 0.008, 8), parts.filament, { shadows: false }));
  parts.filamentLight = new THREE.PointLight(0xffa36b, 0, 1.8, 2);
  parts.filamentLight.position.set(-0.3, 0, 0);
  gun.add(parts.filamentLight);

  pedestal(gun, -1.56, 0.32, floor);
  pedestal(gun, -0.45, 0.4, floor);

  // HV supply on the floor beside the gun, its display reading 50.0 kV.
  const supply = [-1.5, floor + 0.36, 1.35];
  gun.add(mesh(box(1.2, 0.72, 0.9, 0.06), materials.anodised, { position: supply }));
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const g = canvas.getContext('2d');
  g.fillStyle = '#120b04';
  g.fillRect(0, 0, 256, 96);
  g.fillStyle = '#ffa657';
  g.font = '700 58px "JetBrains Mono", monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('50.0 kV', 128, 52);
  const display = new THREE.CanvasTexture(canvas);
  display.colorSpace = THREE.SRGBColorSpace;
  const displayMaterial = new THREE.MeshStandardNodeMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: display, emissiveIntensity: 2.2 });
  gun.add(mesh(new THREE.PlaneGeometry(0.6, 0.225), displayMaterial, { position: [supply[0] - 0.15, supply[1] + 0.1, supply[2] + 0.456], shadows: false }));
  for (let i = 0; i < 2; i++) {
    gun.add(mesh(cylinder(0.06, 0.06), materials.steel, { position: [supply[0] + 0.38, supply[1] + 0.12 - i * 0.24, supply[2] + 0.47], rotation: new THREE.Euler(Math.PI / 2, 0, 0) }));
  }
  // HV cable from the feedthrough socket, down to the floor and into the supply's side.
  const cable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.33, 0, 0), new THREE.Vector3(-2.56, -0.25, 0), new THREE.Vector3(-2.55, floor + 0.35, 0.45),
    new THREE.Vector3(-2.35, floor + 0.045, 1.1), new THREE.Vector3(-2.2, floor + 0.2, 1.35), new THREE.Vector3(-2.12, floor + 0.4, 1.35),
  ]);
  gun.add(mesh(new THREE.TubeGeometry(cable, 96, 0.045, 12), materials.cable));
  gun.add(mesh(cylinder(0.07, 0.1), materials.steel, { position: [-2.12, floor + 0.4, 1.35], rotation: TO_X }));
  return parts;
}

function addLights(scene, renderer) {
  // Common lab lighting (lab/proto/README.md), aimed at the screen from the viewer's side.
  scene.add(new THREE.HemisphereLight(0x2a3d5c, 0x07090d, 0.55));

  const key = new THREE.SpotLight(0xffd6a5, 420, 34, 0.5, 0.85, 2);
  key.position.set(-5, 9.5, 9);
  key.target.position.set(0, 1.6, 1.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);

  // Cool rim from behind the cabinet, opposite the key.
  const rim = new THREE.SpotLight(0xd6e4ff, 320, 30, 0.55, 0.7, 2);
  rim.position.set(5, 7, -6.5);
  rim.target.position.set(0, 1.8, 0);
  scene.add(rim, rim.target);

  // Soft fill from behind the viewer, so the front is never a silhouette.
  const fill = new THREE.SpotLight(0xbcd4ff, 90, 40, 0.6, 1, 2);
  fill.position.set(4, 4.5, 13);
  fill.target.position.set(0, 1.8, 0.5);
  scene.add(fill, fill.target);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;
}

export function buildScene(renderer) {
  const scene = new THREE.Scene();
  // Common lab backdrop (a little lighter than the README values): a vertical studio gradient, no fog.
  scene.backgroundNode = mix(color(0x1b2638), color(0x070a10), screenUV.y.oneMinus().pow(0.7).oneMinus());

  addLights(scene, renderer);
  // Chrome for the marbles: its own strong reflection of the studio.
  const chrome = standard(0xf2f5f8, 0.06, 1, { envMap: scene.environment, envMapIntensity: 2.6 });

  const assembly = {
    detector: new THREE.Group(),
    slits: new THREE.Group(),
    gun: new THREE.Group(),
  };
  scene.add(...Object.values(assembly));
  buildFloor(assembly.detector);
  const detector = buildDetector(assembly.detector);
  const slits = buildSlitStage(assembly.slits);
  const lamp = buildLamp(assembly.slits);
  const gun = buildGun(assembly.gun);

  // The phosphor lights the foil and the pillars a little while hits arrive.
  const screenLight = new THREE.PointLight(0x3fb950, 0, 4, 2);
  screenLight.position.set(0, SCREEN.y, 0.6);
  scene.add(screenLight);
  // The phosphor shows only its hits: neither its own glow nor the lamp at the slits lights it.
  const phosphorLights = [];
  scene.traverse((object) => {
    if (object.isLight && object !== screenLight && object !== lamp.lampLight) phosphorLights.push(object);
  });
  materials.phosphor.lightsNode = lights(phosphorLights);
  materials.phosphor.mrtNode = mrt({ emissive: vec4(0, 0, 0, 1) }); // its dots never bloom into a haze
  return { scene, assembly, chrome, screenLight, phosphor: materials.phosphor, ...detector, ...slits, ...lamp, ...gun };
}
