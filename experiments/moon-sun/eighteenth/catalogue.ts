import { BufferAttribute, BufferGeometry, Mesh, type ShaderMaterial } from 'three';
import type { PixelGroveTree, PixelTerrain } from '@game-kit/plugin-pixel-world';
import { createPondWorld, type PondArt } from '../../../packages/plugin-pixel-world/example/pond';
import { brokenDial } from '../eighth/art';
import { willowCrown } from '../eighth/willow';
import { attributes, type Range } from './plant';

// These are the existing level's planting slots, not world-space selectors.
// Capture boundaries as the tree factory emits whole assets, including roots.
const models=new Map<number,'waterside'|'bank'>([[8,'waterside'],[11,'bank'],[12,'bank'],[17,'bank'],[18,'bank']]);
export function openCatalogue(host:HTMLElement,density:1|2|3) {
  const entries=new Map<PixelGroveTree,Range>();
  const art:PondArt={...brokenDial,plant(terrain,planting) {
    const base=brokenDial.plant(terrain,planting);
    const draw=willowCrown(planting.crown!,()=>models.get(entries.size));
    let first=0,startIndex=0;
    return {...base,crown(batch,...args){
      draw(batch,...args);
      const site=args[1],end=batch.vertexCount,endIndex=batch.indices.length;
      entries.set(site,{first,end,startIndex,endIndex});
      first=end;startIndex=endIndex;
    }};
  }};
  const {world,grove}=createPondWorld(host,1,art,density);
  let batch!:Mesh<BufferGeometry,ShaderMaterial>;
  world.scene.traverse(o=>{
    if(o instanceof Mesh && o.geometry.hasAttribute('crownMask')) batch=o;
  });
  const source=grove.trees[8]!, south=grove.trees[11]!;
  function model(site:PixelGroveTree) {
    return extract(batch.geometry,grove.terrain,site,entries.get(site)!);
  }
  return {world,grove,geometry:batch.geometry,source,south,model,slot:entries.get(source)!};
}

function extract(g:BufferGeometry,terrain:PixelTerrain,site:PixelGroveTree,range:Range) {
  const out=new BufferGeometry();
  const {first,end,startIndex,endIndex}=range;
  for(const key of attributes) {
    const a=g.getAttribute(key) as BufferAttribute,n=a.itemSize;
    out.setAttribute(key,new BufferAttribute(a.array.slice(first*n,end*n),n));
  }
  const idx=g.index!.array.slice(startIndex,endIndex);
  for(let i=0;i<idx.length;i++) idx[i]=idx[i]!-first;
  out.setIndex(new BufferAttribute(idx,1));
  out.translate(-site.x,-terrain.heightAt(site.x,site.z)!,-site.z);
  const k=1/(site.scale??1);
  out.scale(k,k,k);
  return out;
}
