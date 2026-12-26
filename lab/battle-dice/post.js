/**
 * Post-processing: bloom on the emissive MRT only (light strips, waves on the felt, winning dice,
 * sparks). No ambient-occlusion pass: it doubled the shaders to build at load, and the shadow map
 * already grounds the dice.
 */
import * as THREE from 'three/webgpu';
import { pass, mrt, output, emissive, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

/** MRT override for unlit materials: `glow` (vec3 node) goes to bloom. */
export const glowOutput = (glow) => mrt({ emissive: vec4(glow, 1) });

export function createPipeline(renderer, scene, camera) {
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  scenePass.setMRT(mrt({ output, emissive }));
  const glow = bloom(scenePass.getTextureNode('emissive'), 0.5, 0.5, 0.35);
  pipeline.outputNode = vec4(scenePass.getTextureNode('output').rgb.add(glow.rgb), 1);
  return { render: () => pipeline.render() };
}
