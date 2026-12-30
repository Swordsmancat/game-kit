import type { BufferGeometry, ShaderMaterial, Mesh } from 'three';
import type { PixelTerrain, PixelWorld } from '@game-kit/plugin-pixel-world';
import { openCatalogue } from './catalogue';
import { asset, finishes, painter, plant, type Placement, type TreeAsset, type Range } from './plant';
import { loadTree, sign } from './import';
import { models } from './models';

export const choices={home:'临水垂柳',move:'移到西岸',pair:'两棵同屏',autumn:'秋叶',five:'南岸树型',import:'外来树',ridge:'风车山道',control:'同色路牌'};
export type Case=keyof typeof choices;
const query=new URLSearchParams(location.search);
const requested=query.get('case')??'home';
export const example:Case=Object.hasOwn(choices,requested)?requested as Case:'home';
export const mapping=example==='control'?null:query.get('map')==='off'?'':query.get('slot');
export const reorder=query.get('order')==='reverse';
export const join=query.get('seams')!=='raw';
export const legacy=query.get('grade')==='classic';
export const finish=example==='autumn'||query.get('season')==='autumn'?finishes.autumn:finishes.spring;
const modelKey=query.get('model')??'';
export const selected=Object.hasOwn(models,modelKey)?modelKey as keyof typeof models:'thin';
export const target=new WeakMap<PixelWorld,ReturnType<typeof painter>>();

type Item={tree:TreeAsset;site:Placement};
function transfer(world:PixelWorld,terrain:PixelTerrain,geometry:BufferGeometry,items:Item[],remove?:Range) {
  const instances=plant(geometry,terrain,items,remove);
  target.set(world,painter(geometry,instances,finish.swatches));
  world.canvas.dataset.trees=JSON.stringify(items.map(({tree:{geometry,crown},site})=>({
    site,triangles:geometry.index!.count/3,solids:crown.solids,trails:crown.trails,dabs:crown.marks.length,
    selected:crown.selected.reduce((n,v)=>n+v,0),
  })));
}

function imported(world:PixelWorld,x:number,z:number) {
  const {tree,height,slots,joints}=loadTree(models[selected],mapping,reorder,join);
  world.canvas.dataset.joints=String(joints);
  const items:Item[]=[{tree,site:{x,z,scale:5.35/height,yaw:.16}}];
  if(example==='control') {
    const tint=Object.values(slots).find(s=>s.leaf)!.color;
    const board=sign(tint);
    Object.assign(slots,board.slots);
    items.push({tree:board.tree,site:{x:1.22,z:4.24,scale:1.13,yaw:-.14}});
  }
  world.canvas.dataset.slots=JSON.stringify(slots);
  return items;
}

export function openPond(host:HTMLElement,density:1|2|3) {
  const {world,grove,geometry,source,south,model,slot}=openCatalogue(host,density);
  const here:Placement={x:source.x,z:source.z,scale:source.scale??1};
  const west:Placement={x:1.12,z:4.68,scale:here.scale};
  let items:Item[];
  if(example==='import'||example==='control') items=imported(world,here.x,here.z);
  else {
    const tree=asset(model(example==='five'?south:source));
    items=[{tree,site:example==='move'?west:here}];
    if(example==='pair') items.push({tree,site:{...west,scale:1.05,yaw:1.8}});
  }
  transfer(world,grove.terrain,geometry,items,slot);
  grove.pond.rebuild();
  const trees=grove.trees.filter(t=>t!==source);
  for(const {site} of items) trees.push(site);
  return {world,grove:{...grove,trees}};
}

export function plantOnRidge(world:PixelWorld,terrain:PixelTerrain,batch:Mesh<BufferGeometry,ShaderMaterial>) {
  transfer(world,terrain,batch.geometry,imported(world,-3.74,1.65));
}
