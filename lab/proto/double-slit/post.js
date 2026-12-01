/**
 * Post-processing, per the lab's common style: a normal pre-pass feeds GTAO
 * into the main pass through `builtinAOContext` (it darkens only the indirect
 * light), bloom on the emissive MRT only (flashes, filament, wave, phosphor),
 * and depth of field that is off at rest and fades in only while the camera flies.
 */
import * as THREE from 'three/webgpu';
import { pass, mrt, output, emissive, normalView, builtinAOContext, screenUV, uniform, vec4, mix } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';

export function createPipeline(renderer, scene, camera) {
  // Pre-pass for depth and normals, so the AO can darken the indirect light of the main pass.
  const prePass = pass(scene, camera, { samples: 0 });
  prePass.setMRT(mrt({ output: normalView }));
  const aoPass = ao(prePass.getTextureNode('depth'), prePass.getTextureNode(), camera);
  aoPass.resolutionScale = 0.5;
  aoPass.radius.value = 0.6;

  const scenePass = pass(scene, camera);
  scenePass.contextNode = builtinAOContext(aoPass.getTextureNode().sample(screenUV).r);
  scenePass.setMRT(mrt({ output, emissive }));
  const color = scenePass.getTextureNode('output');
  const glow = scenePass.getTextureNode('emissive');

  // The DOF composite blends half-resolution blur even at zero bokeh, so "off" is a mix to the sharp image.
  const focusDistance = uniform(7);
  const blur = uniform(0);
  const soft = dof(color, scenePass.getViewZNode(), focusDistance, uniform(4.2), uniform(2));
  const lens = mix(color.rgb, soft.rgb, blur);

  // Threshold above the dim emitters: fresh hits, the filament and the wave crests bloom, nothing else.
  const glowPass = bloom(glow, 0.6, 0.4, 0.2);

  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputNode = vec4(lens.add(glowPass.rgb), 1);

  return { pipeline, focusDistance, blur };
}
