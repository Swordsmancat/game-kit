import { BufferAttribute, BufferGeometry, Matrix4, Vector3, type ShaderMaterial } from 'three';
import { type PixelTerrain } from '@game-kit/plugin-pixel-world';
import { foliage } from '../seventeenth/study';
import { leafMesh, summer, type LeafRamp } from '../seventeenth/willow';
import { compileCrown, type Crown } from './canopy';

export const finishes={
  spring:{swatches:summer,wash:1},
  autumn:{swatches:[0x382034,0x68303a,0x9b4036,0xc85b31,0xf28a36,0xffc95e],wash:.08},
} as const;
export type Placement={x:number;z:number;scale:number;yaw?:number};
export type TreeAsset={geometry:BufferGeometry; crown:Crown};
export type Range={first:number;end:number;startIndex:number;endIndex:number};
export const attributes=['position','normal','color','sway','surfaceTag','crownMask'] as const;

export function asset(geometry:BufferGeometry):TreeAsset {
  return {geometry,crown:compileCrown(geometry)};
}

// The grove uses a merged shadow caster. Replace one optional source interval
// once when planting. Only the camera pass substitutes the native-grid dabs.
export function plant(g:BufferGeometry,terrain:PixelTerrain,items:readonly {tree:TreeAsset;site:Placement}[],
  remove?:Range) {
  const vertexCount=g.getAttribute('position').count;
  const indices=g.index!;
  const {first,end,startIndex,endIndex}=remove??{first:vertexCount,end:vertexCount,startIndex:indices.count,endIndex:indices.count};
  let size=vertexCount-(end-first), count=indices.count-(endIndex-startIndex);
  const instances=items.map(({tree,site})=>{
    const offset=size-vertexCount+end;
    size+=tree.geometry.getAttribute('position').count;
    count+=tree.geometry.index!.count;
    const y=terrain.heightAt(site.x,site.z);
    if(y===undefined) throw new RangeError('树根超出了可种植地形');
    const matrix=new Matrix4().makeRotationY(site.yaw??0).scale(new Vector3().setScalar(site.scale)).setPosition(site.x,y,site.z);
    return {tree,site,offset,matrix};
  });
  const tmp=new Vector3();
  for(const key of attributes) {
    const old=g.getAttribute(key) as BufferAttribute;
    const n=old.itemSize;
    const array=key==='surfaceTag'||key==='crownMask'?new Uint8Array(size*n):new Float32Array(size*n);
    array.set(old.array.subarray(0,first*n));
    array.set(old.array.subarray(end*n),(size-vertexCount+end)*n);
    for(const {tree,matrix,offset} of instances) {
      const src=tree.geometry.getAttribute(key) as BufferAttribute;
      if(key==='position'||key==='normal') {
        for(let i=0;i<src.count;i++) {
          tmp.fromBufferAttribute(src,i);
          if(key==='position') tmp.applyMatrix4(matrix); else tmp.transformDirection(matrix);
          tmp.toArray(array,(offset+i)*n);
        }
      } else array.set(src.array,offset*n);
    }
    g.setAttribute(key,new BufferAttribute(array,n));
  }
  const next=size>=65535?new Uint32Array(count):new Uint16Array(count);
  next.set(indices.array.subarray(0,startIndex));
  let p=startIndex;
  for(const {tree,offset} of instances) {
    const src=tree.geometry.index!;
    for(let i=0;i<src.count;i++) next[p++]=src.getX(i)+offset;
  }
  for(let i=endIndex;i<indices.count;i++) next[p++]=indices.getX(i)+size-vertexCount;
  g.setIndex(new BufferAttribute(next,1));
  g.boundingSphere=null;g.boundingBox=null;
  return instances;
}

export function painter(target:BufferGeometry,instances:ReturnType<typeof plant>,ramp:LeafRamp) {
  return (g:BufferGeometry,source:ShaderMaterial,labels:Uint8Array)=>{
    if(g!==target) return;
    const knots:number[]=[],cuts:number[]=[],poses:number[]=[],links:number[]=[];
    const p=new Vector3();
    let base=0;
    for(const {tree,offset,matrix,site} of instances) {
      const {marks,selected}=tree.crown;
      for(let i=0;i<selected.length;i++) if(selected[i]) labels[offset+i]=foliage;
      let last=base;
      for(const m of marks) {
        p.copy(m.centre).applyMatrix4(matrix);
        knots.push(p.x,p.y,p.z,m.wind);
        cuts.push(m.width*site.scale,m.height*site.scale,m.seed,m.tone);
        p.copy(m.axis).transformDirection(matrix);
        poses.push(p.x,p.z,1+(base+m.group-1)%255,0);
        last=base+m.group;
        if(m.end) {
          p.copy(m.end).applyMatrix4(matrix);
          links.push(p.x,p.y,p.z,m.tipWind);
        } else links.push(0,0,0,0);
      }
      base=last;
    }
    if(knots.length) return leafMesh(source,{knots,cuts,poses,links},ramp);
  };
}
