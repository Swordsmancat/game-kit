import { Mesh, ShaderMaterial, type Object3D } from 'three';
import type { PixelWorld } from '@game-kit/plugin-pixel-world';
import { canopyStudy } from './canopy';
import { waterStudy } from './water';

export function prepare({world,grove}:{world:PixelWorld; grove:{ranger:{root:Object3D}}}) {
  world.scene.traverse(node=>{
    if (!(node instanceof Mesh) || !(node.material instanceof ShaderMaterial)) return;
    if (node.material.defines.WATER) waterStudy(node.material);
    if (node.geometry.hasAttribute('crownMask')) canopyStudy(node.geometry,node.material);
  });
  grove.ranger.root.traverse(node=>{
    if(node instanceof Mesh && node.material instanceof ShaderMaterial && node.material.uniforms.grain)
      node.material.defines.SURFACE_TAG=7;
  });
}
