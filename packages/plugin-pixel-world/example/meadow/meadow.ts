import { createPixelGrove, createPixelTerrain, createPixelWorld } from '@game-kit/plugin-pixel-world';
import { Vector3, type DataTexture } from 'three';
import { air, surfaceRamp } from '../../src/painted/light';
import { makeStamps } from '../../src/painted/stamps';
import { grassCover } from '../../src/painted/sprays';
import { meadowTree } from '../../src/painted/tree';
import { meadowStone } from '../../src/painted/stone';

export interface Treatment {
  tree: boolean;
  stone: boolean;
  grass: boolean;
  roots: boolean;
}

export const home = {x:0,y:1.74,z:0,yaw:.06,elevation:.61,pixelsPerMetre:46};

export function createMeadow(host: HTMLElement) {
  const rootTable = {value:null as DataTexture | null}, leafTable = {value:null as DataTexture | null};
  const rootLight = {value:true}, treeFoot = {value:null as Vector3 | null}, stoneFoot = {value:null as Vector3 | null};
  const world = createPixelWorld({host, width:640,height:360,view:home,shadowSize:1536,
    lighting:{sun:new Vector3(.91,1,-.48),rays:.135,bands:6,mistCeiling:5.3},
    atmosphere:{glsl:air,uniforms:{rootTable,leafTable,rootLight,treeFoot,stoneFoot}},surfaceRamp});
  const terrain = createPixelTerrain({columns:81,rows:81,cellSize:.4,originX:-16,originZ:-16,
    heights:(x,z) => .22*Math.cos(.52*x+.27*z) - .14*Math.sin(.33*x-.61*z) - .032*z,
    topColor:() => 0x74b85a,
  },world.paint);
  const soil = terrain.mesh.material;
  const green = world.paint({surfaceTag:5,ink:0});
  const seed = 1927;
  const tree = {x:-1.56,z:.13,scale:1.06};
  const stone = meadowStone(world);
  stone.mesh.position.set(2.08,terrain.heightAt(2.08,.83)!,.83);
  const ground = {seed,heightAt:terrain.heightAt,trees:[],density:23,
    bounds:{minX:-13,maxX:13,minZ:-13,maxZ:13}};
  const classicTree = createPixelGrove({...ground,trees:[tree],density:0},world.paint);
  const classicGrass = createPixelGrove(ground,world.paint);
  const atlas = makeStamps();
  const crown = meadowTree(world,atlas,seed,tree.x,terrain.heightAt(tree.x,tree.z)!,tree.z);
  const grass = grassCover(world,atlas,ground);
  rootTable.value = grass.table;
  leafTable.value = crown.table;
  treeFoot.value = crown.tree.position;
  stoneFoot.value = stone.mesh.position;
  world.scene.add(terrain.mesh,stone.mesh,classicTree,crown.tree,classicGrass,grass.mesh);
  function render(time: number, look: Treatment) {
    classicTree.visible = !look.tree;
    crown.tree.visible = look.tree;
    stone.setCarved(look.stone);
    terrain.mesh.material = look.grass ? green : soil;
    classicGrass.visible = !look.grass;
    grass.mesh.visible = look.grass;
    rootLight.value = look.roots;
    world.render(time);
  }
  function dispose() {
    atlas.dispose();
    world.dispose();
  }
  return {world,render,dispose};
}
