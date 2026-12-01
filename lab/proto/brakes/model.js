import * as THREE from 'three/webgpu';

const metal = (color, metalness = 0.8, roughness = 0.3) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
const steel = metal(0x9ea8af);
const edgeSteel = metal(0xd6dce0);
const dark = metal(0x262e32, 0.35, 0.65);
const rubber = metal(0x171d21, 0, 0.92);
const copper = metal(0xc68d5d, 0.55, 0.35);
const blue = new THREE.MeshStandardMaterial({ color: 0x65b9d7, metalness: 0.55, roughness: 0.28, emissive: 0x075178, emissiveIntensity: 0.1 });

function mesh(geometry, material, parent, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  object.rotation.set(...rotation);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function torus(parent, radius, tube, material, z = 0) {
  return mesh(new THREE.TorusGeometry(radius, tube, 14, 72), material, parent, [0, 0, z]);
}

function part(name, parent, pickables, specs) {
  const group = new THREE.Group();
  group.userData.part = name;
  parent.add(group);
  specs.set(name, group);
  pickables.push(group);
  return group;
}

export function createBrakeAssembly(scene, x, regenerative) {
  const root = new THREE.Group();
  root.position.set(x, 0.2, 0);
  scene.add(root);
  const pickables = [];
  const parts = new Map();
  const exploded = [];
  const item = (name) => part(name, root, pickables, parts);

  const wheel = item(regenerative ? 'Regenerative wheel' : 'Friction wheel');
  torus(wheel, 1.35, 0.20, rubber, -0.12);
  torus(wheel, 1.04, 0.035, edgeSteel, 0.04);
  torus(wheel, 0.75, 0.028, edgeSteel, 0.05);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    mesh(new THREE.BoxGeometry(0.085, 0.41, 0.045), steel, wheel,
      [Math.sin(a) * 0.85, Math.cos(a) * 0.85, 0.045], [0, 0, -a]);
  }
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    mesh(new THREE.BoxGeometry(0.09, 0.11, 0.025), dark, wheel,
      [Math.sin(a) * 1.34, Math.cos(a) * 1.34, -0.12], [0, 0, -a]);
  }

  const disc = item('Ventilated disc');
  const discMaterial = metal(0x8c979b);
  discMaterial.emissive = new THREE.Color(0xff3a05);
  discMaterial.emissiveIntensity = 0;
  torus(disc, 0.76, 0.15, discMaterial, 0.22);
  torus(disc, 0.76, 0.15, discMaterial, 0.34);
  for (let i = 0; i < 28; i++) {
    const a = i * Math.PI * 2 / 28;
    mesh(new THREE.BoxGeometry(0.07, 0.22, 0.10), steel, disc,
      [Math.sin(a) * 0.76, Math.cos(a) * 0.76, 0.28], [0, 0, -a - 0.3]);
  }
  torus(disc, 0.53, 0.07, steel, 0.36);
  exploded.push({ object: disc, axis: [0, 0, 0.25] });

  const caliper = item('Caliper and hydraulic piston');
  const caliperMaterial = metal(regenerative ? 0x67767a : 0xcac8ba, 0.5, 0.38);
  mesh(new THREE.BoxGeometry(0.42, 0.68, 0.34), caliperMaterial, caliper, [0.72, 0.42, 0.33], [0, 0, -0.55]);
  const piston = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.18, 24), edgeSteel, caliper,
    [0.76, 0.43, 0.58], [Math.PI / 2, 0, 0]);
  piston.userData.part = 'Caliper and hydraulic piston';
  exploded.push({ object: caliper, axis: [0.35, 0.18, 0.7] });
  const pads = item('Brake pads');
  for (const z of [0.08, 0.52]) mesh(new THREE.BoxGeometry(0.25, 0.38, 0.06), dark, pads,
    [0.72, 0.43, z], [0, 0, -0.55]);
  exploded.push({ object: pads, axis: [0.08, 0.08, 0.95] });

  let motor = null;
  let battery = null;
  if (regenerative) {
    motor = item('Motor and generator');
    motor.position.set(1.62, 0.02, -0.75);
    mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.86, 40, 1, true), blue, motor,
      [0, 0, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      mesh(new THREE.BoxGeometry(0.17, 0.12, 0.74), copper, motor,
        [Math.sin(a) * 0.41, Math.cos(a) * 0.41, 0], [0, 0, -a]);
    }
    const rotor = new THREE.Group();
    motor.add(rotor);
    torus(rotor, 0.23, 0.065, edgeSteel, 0.17);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      mesh(new THREE.BoxGeometry(0.11, 0.17, 0.14), dark, rotor,
        [Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0.17], [0, 0, -a]);
    }
    motor.userData.rotor = rotor;
    exploded.push({ object: motor, base: motor.position.clone(), axis: [0.5, 0, -0.35] });

    const inverter = item('Inverter');
    inverter.position.set(1.69, -0.81, -0.78);
    mesh(new THREE.BoxGeometry(1.04, 0.38, 0.65), dark, inverter);
    for (let i = -3; i <= 3; i++) mesh(new THREE.BoxGeometry(0.08, 0.035, 0.68), edgeSteel, inverter, [i * 0.13, 0.22, 0]);
    exploded.push({ object: inverter, base: inverter.position.clone(), axis: [0.3, -0.2, -0.25] });

    battery = item('Battery modules');
    battery.position.set(0.06, -1.9, -0.35);
    mesh(new THREE.BoxGeometry(2.12, 0.54, 0.72), dark, battery);
    for (let i = -3; i <= 3; i++) mesh(new THREE.BoxGeometry(0.24, 0.39, 0.73), blue, battery, [i * 0.27, 0, 0]);
    exploded.push({ object: battery, base: battery.position.clone(), axis: [0, -0.35, -0.15] });
  }

  return { root, wheel, disc, discMaterial, motor, battery, pickables, parts, exploded };
}
