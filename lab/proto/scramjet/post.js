import * as THREE from 'three/webgpu';
import { pass, mrt, normalView, builtinAOContext, screenUV, vec4 } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';

export function createPipeline(renderer, scene, camera) {
  const pipeline = new THREE.RenderPipeline(renderer);
  const pre = pass(scene, camera, { samples: 0 });
  pre.setMRT(mrt({ output: normalView }));
  const ambient = ao(pre.getTextureNode('depth'), pre.getTextureNode(), camera);
  ambient.resolutionScale = 0.5;
  ambient.radius.value = 0.4;
  const main = pass(scene, camera);
  main.contextNode = builtinAOContext(ambient.getTextureNode().sample(screenUV).r);
  const color = main.getTextureNode();
  const depth = dof(color, main.getViewZNode(), 15, 0.14, 4);
  const glow = bloom(color, 0.7, 0.4, 0.85);
  pipeline.outputNode = vec4(depth.rgb.add(glow.rgb), color.a);
  return { render: () => pipeline.render(), glow };
}
