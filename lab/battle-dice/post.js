/**
 * Post-processing, same recipe as ../tennis-racket/post.js: GTAO on the indirect light and
 * bloom on the emissive MRT only (light strips, waves on the felt, winning dice, sparks).
 */
import * as THREE from 'three/webgpu';
import { pass, mrt, output, emissive, normalView, builtinAOContext, screenUV, vec4 } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

/** Unlit and transparent objects: the AO pre-pass does not see this layer. */
const UNLIT_LAYER = 2;
export function unlit(object) {
  object.layers.set(UNLIT_LAYER);
  return object;
}

/** MRT override for unlit materials: `glow` (vec3 node) goes to bloom. */
export const glowOutput = (glow) => mrt({ emissive: vec4(glow, 1) });

export function createPipeline(renderer, scene, camera) {
  const pipeline = new THREE.RenderPipeline(renderer);
  camera.layers.enable(UNLIT_LAYER);
  const aoCamera = new THREE.PerspectiveCamera();

  const prePass = pass(scene, aoCamera, { samples: 0 });
  prePass.setMRT(mrt({ output: normalView }));
  const aoPass = ao(prePass.getTextureNode('depth'), prePass.getTextureNode(), aoCamera);
  aoPass.resolutionScale = 0.5;
  aoPass.radius.value = 0.9;

  const scenePass = pass(scene, camera);
  scenePass.setMRT(mrt({ output, emissive }));
  scenePass.contextNode = builtinAOContext(aoPass.getTextureNode().sample(screenUV).r);
  const color = scenePass.getTextureNode('output');
  const glow = bloom(scenePass.getTextureNode('emissive'), 0.5, 0.5, 0.35);
  pipeline.outputNode = vec4(color.rgb.add(glow.rgb), 1);

  return {
    render() {
      aoCamera.copy(camera);
      aoCamera.layers.set(0);
      aoCamera.updateMatrixWorld();
      pipeline.render();
    },
  };
}
