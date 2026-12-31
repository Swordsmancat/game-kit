import { mixSeed } from '@game-kit/core';
import {
  Group, InstancedBufferAttribute, InstancedMesh, Matrix3, Matrix4, Object3D, Vector3,
  Mesh, type DataTexture, type Vector3Like,
} from 'three';
import { bindLeafFocus } from '../focus';
import { getPondBinding, type PixelPond } from '../pond';
import { createPixelFocus, type PixelFocus } from '../vegetation';
import type { PixelGroveOptions, PixelGroveTree } from '../vegetationSeed';
import { landscapePasses, type PixelWorld } from '../world';
import { riverShader } from './river';
import { grassCover, Sprays } from './sprays';
import { makeStamps } from './stamps';
import { stoneGeometry } from './stone';
import { meadowTrunk, scatterLeaves } from './tree';
import { WaterPass } from './water';

export interface PixelPaintedRock {
  x: number;
  /** Centre of the rock, in world metres. */
  y: number;
  z: number;
  size: number;
  yaw?: number;
}

export interface PixelTreeShape {
  /** Horizontal and vertical multipliers applied to the planted scale. */
  width?: number;
  height?: number;
  yaw?: number;
  /** Horizontal displacement of upper branches per metre of local height. */
  lean?: number;
  /** Optional low, open crown. Supply the trunk transform relative to the root, including scale. */
  trimmed?: Matrix4;
}

/** A spray anchored to a project branch, in world metres. Normal controls the light, not the card facing. */
export interface PixelLeafCluster extends Vector3Like {
  size: number;
  normal: Vector3Like;
  color?: 'green' | 'gold' | 'red';
  shape?: 1 | 2 | 3;
  flip?: boolean;
}

interface PaintedLayers {
  rocks?: readonly PixelPaintedRock[];
  leaves?: readonly PixelLeafCluster[];
  /** Share the original cutout's targets, or use the returned focus controller. */
  focus?: PixelFocus;
  flowers?: boolean;
  rootLight?: boolean;
  mirror?: boolean;
  /** Borrowed list of main-view-only meshes or groups. */
  excludeFromMirror?: readonly Object3D[];
}

export interface PixelPaintingOptions extends PaintedLayers {
  /** An existing rectangular pond in this world. Omit to keep its ordinary water. */
  water?: PixelPond;
  grass?: Omit<PixelGroveOptions, 'trees'>;
}

export interface PixelLandscapePaint extends PaintedLayers {
  treeShape?(tree: PixelGroveTree): PixelTreeShape;
  /** Only for live comparisons. Retain the original grove at this grass density. */
  originalDensity?: number;
}

// The solid and reflected views share the same anchor textures. Keep a second
// pose only for the trees that actually change during a live comparison.
function grove(world: PixelWorld, atlas: DataTexture, ground: PixelGroveOptions | undefined, group: Group, paint: PixelLandscapePaint) {
  const trunks = ground?.trees.length ? new InstancedMesh(meadowTrunk(),world.paint({surfaceTag:19,ink:0,doubleSided:true}),ground.trees.length) : undefined;
  const transform = new Object3D(), point = new Vector3(), normal = new Vector3();
  const sprays = new Sprays(), pigments: number[] = [];
  const changes: {tree:number; matrix:Matrix4; first:number; anchors:Float32Array; normals:Float32Array}[] = [];
  const low = new Matrix4(), axes = new Matrix3();
  if (trunks) {
    trunks.count = 0;
    group.add(trunks);
  }
  if (ground && trunks) for (const tree of ground.trees) {
    const {x,z,scale=1,color} = tree;
    const y = ground.heightAt(x,z);
    if (y===undefined || scale<=0) continue;
    const seed = mixSeed(ground.seed,Math.round(x*1000),Math.round(z*1000));
    const shape = paint.treeShape?.(tree);
    const width = scale*(shape?.width ?? 1), height = scale*(shape?.height ?? 1);
    transform.position.set(x,y,z);
    transform.scale.set(width,height,width);
    transform.rotation.y = shape?.yaw ?? 0;
    transform.updateMatrix();
    const trimmed = shape?.trimmed;
    if (trimmed) {
      low.copy(trimmed).setPosition(x,y,z);
      axes.getNormalMatrix(low);
    }
    trunks.setMatrixAt(trunks.count++,trimmed ? low : transform.matrix);
    const pigment = !color ? 18 : (color>>8&255)>120 ? 26 : 27;
    const first = pigments.length;
    const alternate = trimmed && paint.originalDensity!==undefined ? {anchors:[] as number[],normals:[] as number[]} : undefined;
    scatterLeaves(seed,(u,v,w,size,nx,ny,nz,stamp)=>{
      pigments.push(pigment);
      if (!trimmed || alternate) {
        point.set(u,v,w).applyMatrix4(transform.matrix);
        point.x += (shape?.lean ?? 0)*Math.max(0,v-1.9);
        normal.set(nx,ny*width/height,nz).normalize().applyQuaternion(transform.quaternion);
        if (!alternate) {
          sprays.add(point.x,point.y,point.z,size*width,normal.x,normal.y,normal.z,stamp);
          return;
        }
        alternate.anchors.push(point.x,point.y,point.z,size*width);
        alternate.normals.push(normal.x,normal.y,normal.z,stamp);
      }
      // Separate the high flights along the branch and open a notch between the lit shoulders.
      const crest = Math.max(0,v-2.64);
      const fold = Math.sin(3.8*u+1.73*w)+.6*Math.cos(w*4.61-u);
      const cleft = Math.max(0,1-Math.abs(w+.25*u-.31)*2.6);
      const shoulder = .154*fold-.18-.28*cleft-.12*Math.max(0,-w);
      point.set(u*(1+.11*crest),v+crest*shoulder+.17*Math.sin(w*2.75+u),w).applyMatrix4(low);
      normal.set(nx,ny+.18*fold,nz).applyMatrix3(axes).normalize();
      sprays.add(point.x,point.y,point.z,size*width*.85,normal.x,normal.y,normal.z,stamp);
    });
    if (alternate) changes.push({tree:trunks.count-1,matrix:transform.matrix.clone(),first,
      anchors:new Float32Array(alternate.anchors),normals:new Float32Array(alternate.normals)});
  }
  if (paint.leaves) for (const leaf of paint.leaves) {
    const {x,y,z,size,color,shape=1,flip} = leaf;
    normal.copy(leaf.normal).normalize();
    if (!(size>0 && Number.isFinite(x+y+z+size) && normal.lengthSq()>.99 && Number.isInteger(shape) && shape>=1 && shape<=3)) {
      throw new RangeError('Invalid leaf cluster position, size, normal or shape');
    }
    pigments.push(color==='gold' ? 26 : color==='red' ? 27 : 18);
    sprays.add(x,y,z,size,normal.x,normal.y,normal.z,flip ? -shape : shape);
  }
  const crown = sprays.mesh(world,atlas,true);
  crown.mesh.material.defines.AUTUMN = 1;
  crown.mesh.geometry.setAttribute('pigment',new InstancedBufferAttribute(new Uint8Array(pigments),1));
  const focus = paint.focus ?? createPixelFocus();
  bindLeafFocus(crown.mesh.material,focus);
  group.add(crown.mesh);
  const anchor = crown.mesh.geometry.getAttribute('anchor');
  const sprig = crown.mesh.geometry.getAttribute('sprig');
  let pruned = true;
  function prune(active:boolean) {
    if (active===pruned || !trunks || !changes.length) return;
    pruned = active;
    for (const {tree,matrix,first,anchors,normals} of changes) {
      trunks.getMatrixAt(tree,low);
      trunks.setMatrixAt(tree,matrix);
      matrix.copy(low);
      for (let i=0, j=first*4;i<anchors.length;i++,j++) {
        const a = anchor.array[j]!, n = sprig.array[j]!;
        anchor.array[j] = anchors[i]!; sprig.array[j] = normals[i]!;
        anchors[i] = a; normals[i] = n;
      }
    }
    trunks.boundingSphere = null;
    trunks.instanceMatrix.needsUpdate = anchor.needsUpdate = sprig.needsUpdate = crown.table.needsUpdate = true;
  }
  return {prune,focus,table:crown.table};
}

/** Attach any combination to a live woodland. The project retains its clock, lighting and pond. */
export function createPixelPainting(world: PixelWorld, options: PixelPaintingOptions) {
  const ground = options.grass && {...options.grass,trees:[]};
  return paintBank(world,options,ground,options.water,false);
}

export function paintBank(world: PixelWorld, paint: PixelLandscapePaint, planting: PixelGroveOptions | undefined,
  pond: PixelPond | undefined, landscape: boolean, original?: Group, cutout?: PixelFocus) {
  if (!world.woodland) throw new Error('Painting requires a woodland world');
  const {scene} = world;
  if (landscapePasses.has(scene)) throw new Error('A painting is already attached to this world');
  const water = pond && getPondBinding(pond,scene);
  const group = new Group();
  const hasTrees = !!(planting?.trees.length || paint.leaves?.length);
  const hasGrass = !!planting && planting.density>0;
  const atlas = hasTrees || hasGrass ? makeStamps() : undefined;
  const trees = hasTrees && atlas ? grove(world,atlas,planting,group,
    cutout && !paint.focus ? {...paint,focus:cutout} : paint) : undefined;
  const grass = hasGrass && atlas ? grassCover(world,atlas,planting,16,paint.flowers) : undefined;
  if (grass) group.add(grass.mesh);
  const {rocks} = paint;
  let stones: InstancedMesh | undefined;
  if (rocks?.length) {
    stones = new InstancedMesh(stoneGeometry(true),world.paint({surfaceTag:17,ink:0,doubleSided:true}),rocks.length);
    const rock = new Object3D();
    let i = 0;
    for (const {x,y,z,size,yaw=0} of rocks) {
      rock.position.set(x,y-.23*size,z);
      rock.rotation.y = yaw;
      rock.scale.set(.44*size,(.44+.084*Math.cos(yaw))*size,.43*size);
      rock.updateMatrix();
      stones.setMatrixAt(i++,rock.matrix);
    }
    group.add(stones);
  }
  const rootLight = {value:paint.rootLight ?? true}, paintWater = {value:false};
  const levelChanged = {value:false}, initialLevel = pond?.level;
  let mirror = paint.mirror ?? true, useWater = true;
  const pass = new WaterPass(water?.uniforms ?? {pondLevel:{value:0}},
    riverShader(water?.lightCount ?? 0,water?.blockerCount ?? 0,landscape),{
      leafTable:{value:trees?.table ?? null},rootTable:{value:grass?.table ?? null},
      rootLight,paintWater,levelChanged,treeFoot:{value:new Vector3()},stoneFoot:{value:new Vector3()},
    },paint.excludeFromMirror);
  scene.add(group);
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    water?.material.removeEventListener('dispose',dispose);
    landscapePasses.delete(scene);
    group.removeFromParent();
    if (original) original.visible = true;
    for (const node of group.children) {
      if (!(node instanceof Mesh)) continue;
      if (node instanceof InstancedMesh) node.dispose();
      node.geometry.dispose();
      node.material.dispose();
    }
    pass.dispose();
    atlas?.dispose();
  }
  water?.material.addEventListener('dispose',dispose);
  const painting = {
    focus:trees?.focus,
    get waterEnabled(): boolean { return !disposed && group.visible && useWater && !!water?.uniforms.pondEnabled!.value; },
    setEnabled(enabled: boolean, trimmed = true) {
      group.visible = enabled;
      if (original) original.visible = !enabled;
      if (enabled) trees?.prune(trimmed);
    },
    /** False restores the regular pond without clearing contacts or touching the weather. */
    setPaintedWater(enabled: boolean) { useWater = enabled; },
    setMirror(enabled: boolean) { mirror = enabled; },
    setRootLight(enabled: boolean) { rootLight.value = enabled; },
    setLayer(layer: 'trees' | 'grass' | 'rocks', enabled: boolean) {
      for (const node of group.children) {
        const role = node===grass?.mesh ? 'grass' : node===stones ? 'rocks' : 'trees';
        if (layer===role) node.visible = enabled;
      }
    },
    dispose,
  };
  landscapePasses.set(scene,{
    get receiver() {
      paintWater.value = painting.waterEnabled && !!water?.surface.visible;
      return paintWater.value ? water!.surface : undefined;
    },
    draw(frame) {
      if (!group.visible || (!landscape && !paintWater.value && !group.children.some(node=>node.visible))) return frame.lit.texture;
      pass.look.mirror = paintWater.value && mirror && water!.uniforms.pondReflection!.value>0;
      levelChanged.value = pond?.level!==initialLevel;
      return pass.draw(frame);
    },
    dispose,
  });
  return painting;
}
