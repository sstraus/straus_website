import * as THREE from 'three/webgpu';
import { pass, mrt, normalView, builtinAOContext, screenUV, uniform, vec4 } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';

export function createPipeline(renderer, scene, camera) {
  const pipeline = new THREE.RenderPipeline(renderer);
  const prePass = pass(scene, camera, { samples: 0 });
  prePass.setMRT(mrt({ output: normalView }));
  const aoPass = ao(prePass.getTextureNode('depth'), prePass.getTextureNode(), camera);
  aoPass.resolutionScale = 0.5;
  aoPass.radius.value = 0.55;
  const scenePass = pass(scene, camera);
  scenePass.contextNode = builtinAOContext(aoPass.getTextureNode().sample(screenUV).r);
  const color = scenePass.getTextureNode();
  const focus = uniform(9);
  const sharp = dof(color, scenePass.getViewZNode(), focus, 2.8, 3);
  const glow = bloom(color, 0.72, 0.48, 0.9);
  pipeline.outputNode = vec4(sharp.rgb.add(glow.rgb), 1);
  return { render: () => pipeline.render(), focus };
}
