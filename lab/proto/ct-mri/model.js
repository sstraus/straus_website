import * as THREE from 'three/webgpu';

const metal = (color, roughness = 0.32, metalness = 0.72) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const shell = metal(0xe8f0f6, 0.27, 0.28);
const dark = metal(0x263746, 0.29, 0.72);
const cyan = new THREE.MeshStandardMaterial({ color: 0x34b4d3, emissive: 0x1584ab, emissiveIntensity: 0.7, metalness: 0.3, roughness: 0.25 });
const violet = new THREE.MeshStandardMaterial({ color: 0x9b82df, emissive: 0x503f9e, emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.27 });
const copper = metal(0xe8a570, 0.26, 0.75);
const housing = new THREE.MeshStandardMaterial({ color: 0xe8f0f6, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false, metalness: 0.3, roughness: 0.3 });
const cryostatMat = new THREE.MeshStandardMaterial({ color: 0x263746, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, metalness: 0.6, roughness: 0.3 });
const patientMat = new THREE.MeshStandardMaterial({ color: 0xb9d8da, transparent: true, opacity: 0.48, roughness: 0.37, depthWrite: false });
const bone = new THREE.MeshStandardMaterial({ color: 0xf5e5d3, roughness: 0.54 });
const brain = new THREE.MeshStandardMaterial({ color: 0xda9fa7, roughness: 0.72 });
const csf = new THREE.MeshStandardMaterial({ color: 0x8b7db1, roughness: 0.55 });

function mesh(group, geometry, material, position, name, detail = '') {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(...position);
  item.castShadow = true;
  item.receiveShadow = true;
  item.userData = { name, detail };
  group.add(item);
  return item;
}
function ring(group, radius, tube, z, material, name, detail) {
  return mesh(group, new THREE.TorusGeometry(radius, tube, 16, 128), material, [0, 1.68, z], name, detail);
}
function box(group, size, position, material, name, detail) {
  return mesh(group, new THREE.BoxGeometry(...size), material, position, name, detail);
}
function cylinder(group, radius, length, position, material, name, detail) {
  const item = mesh(group, new THREE.CylinderGeometry(radius, radius, length, 64, 1, true), material, position, name, detail);
  item.rotation.x = Math.PI / 2;
  return item;
}
function patient(group) {
  const table = new THREE.Group();
  group.add(table);
  box(table, [1.38, 0.14, 5.15], [0, 0.68, 1.45], shell, 'Patient table', 'The motor moves the patient through the imaging plane.');
  box(table, [0.72, 0.14, 2.55], [0, 0.45, 2.25], dark, 'Table pedestal', 'A low vibration support keeps the scan aligned.');
  const body = mesh(table, new THREE.CapsuleGeometry(0.39, 2.55, 8, 20), patientMat, [0, 1.18, 1.55], 'Patient phantom', 'The stylised patient enters each scanner on the moving table.');
  body.rotation.x = Math.PI / 2;
  const head = mesh(table, new THREE.SphereGeometry(0.49, 32, 20), bone, [0, 1.22, -0.36], 'Head phantom', 'The slice contains skull, brain and two fluid filled ventricles.');
  head.scale.set(0.88, 0.98, 1.04);
  const brainMesh = mesh(table, new THREE.SphereGeometry(0.42, 32, 20), brain, [0, 1.22, -0.39], 'Brain', 'Soft tissue has a weaker X-ray contrast than bone.');
  brainMesh.scale.set(0.86, 0.9, 1.0);
  for (const x of [-0.12, 0.12]) {
    const ventricle = mesh(table, new THREE.SphereGeometry(0.087, 16, 12), csf, [x, 1.29, -0.79], 'Ventricles', 'Fluid spaces provide a contrasting structure in the slice.');
    ventricle.scale.set(1, 1.4, 0.35);
  }
  return table;
}

export function createCT() {
  const root = new THREE.Group(), fixed = new THREE.Group(), moving = new THREE.Group();
  root.add(fixed, moving);
  ring(fixed, 1.64, 0.27, 0, shell, 'CT gantry', 'The ring houses the rotating tube and detector assembly.');
  ring(fixed, 1.17, 0.07, 0.03, dark, 'Slip ring', 'Electrical contacts carry power and data while the assembly spins continuously.');
  ring(fixed, 1.84, 0.055, -0.14, dark, 'Gantry frame', 'The rigid frame keeps source and detector aligned.');
  box(fixed, [0.58, 1.9, 0.65], [-1.75, 0.95, 0], shell, 'Gantry support', 'The gantry supports the spinning scanner.');
  box(fixed, [0.58, 1.9, 0.65], [1.75, 0.95, 0], shell, 'Gantry support', 'The gantry supports the spinning scanner.');
  box(fixed, [4.2, 0.11, 3.6], [0, -0.08, 0], dark, 'Base', 'A rigid base locates scanner and patient.');
  const tube = mesh(moving, new THREE.CylinderGeometry(0.19, 0.26, 0.55, 24), copper, [0, 3.03, 0], 'X-ray tube', 'A rotating source projects a fan of X-rays through the head.');
  tube.rotation.z = Math.PI / 2;
  ring(moving, 1.37, 0.065, 0.01, copper, 'Rotating carriage', 'The source and detector rotate together around the patient.');
  const detectorArc = mesh(moving, new THREE.TorusGeometry(1.43, 0.12, 12, 38, Math.PI * 0.52), cyan, [0, 1.68, 0], 'Detector arc', 'Detector elements measure the X-rays left after they cross the body.');
  detectorArc.rotation.z = Math.PI * 1.24;
  const bed = patient(root);
  bed.position.z = 0.06;
  const rays = new THREE.Group();
  moving.add(rays);
  const rayMaterial = new THREE.LineBasicMaterial({ color: 0x54dcf3, transparent: true, opacity: 0.29, depthWrite: false });
  for (let i = -12; i <= 12; i++) {
    const x = i * 0.08;
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 2.93, 0.01), new THREE.Vector3(x, 0.43, 0.01),
    ]), rayMaterial.clone());
    line.material.opacity = 0.1 + 0.32 * (1 - Math.abs(i) / 13);
    rays.add(line);
  }
  return { root, moving, bed, rays, parts: [fixed, moving] };
}

export function createMRI() {
  const root = new THREE.Group(), shellGroup = new THREE.Group(), magnet = new THREE.Group(), gradient = new THREE.Group(), rf = new THREE.Group();
  root.add(shellGroup, magnet, gradient, rf);
  cylinder(shellGroup, 1.86, 2.8, [0, 1.68, 0], housing, 'Outer housing', 'The housing encloses the magnet and its cooling system.');
  ring(shellGroup, 1.86, 0.16, -1.43, shell, 'MRI opening', 'The patient table enters the cylindrical bore.');
  ring(shellGroup, 1.86, 0.16, 1.43, shell, 'MRI opening', 'The cylindrical bore surrounds the imaging region.');
  cylinder(magnet, 1.6, 2.5, [0, 1.68, 0], cryostatMat, 'Cryostat', 'A thermal enclosure keeps the superconducting magnet cold with liquid helium.');
  for (const z of [-1.1, -0.55, 0, 0.55, 1.1])
    ring(magnet, 1.58, 0.08, z, copper, 'Superconducting coil', 'A persistent electric current creates the strong static magnetic field.');
  for (const z of [-0.85, 0, 0.85])
    ring(gradient, 1.31, 0.045, z, violet, 'Gradient coil', 'Small field changes encode the signal’s position.');
  for (const z of [-0.72, 0.72])
    ring(rf, 1.13, 0.04, z, cyan, 'RF coil', 'A radio pulse tips nuclear spins; the returning signal is received here.');
  box(shellGroup, [4.3, 0.11, 4.1], [0, -0.08, 0], dark, 'Base', 'The frame holds the magnet and table in alignment.');
  const bed = patient(root);
  bed.position.z = -0.06;
  return { root, bed, layers: [shellGroup, magnet, gradient, rf] };
}
