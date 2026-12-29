import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DodecahedronGeometry, Float32BufferAttribute,
  Group, InstancedBufferAttribute, InstancedMesh, Mesh, Object3D, TorusGeometry, type Matrix4,
} from 'three';
import { createPixelGrove, createPixelTerrain, type PixelGroveTree, type PixelLight, type PixelWorld } from '@game-kit/plugin-pixel-world';
import { createRanger } from '../../../packages/plugin-pixel-world/example/ranger';
import { valleyTag, type ValleyPlanting } from '../../../packages/plugin-pixel-world/example/valley';
import { fps, strike } from '../route';

const span = 22, cell = .5, n = 2*span/cell + 1;
const millX = 4.3, millZ = -2.25, sill = 1.82;
export const editSite = {x:6.5, z:3};
const radius = 2.75;
const ease = (t:number) => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);
const pathX = (z:number) => -1.2 - 3.2*Math.sin(.315*(z+.4));
const yard = (x:number,z:number) => Math.hypot(x-millX,z-millZ);

// The cart track crests the saddle, then drops between the two distant spurs.
// Keep the apron level, but let the path and both grassy shoulders follow the grade.
function slope(x:number,z:number) {
  const crest = 2.05*ease((7-z)/11) - 1.58*ease((-z-5)/7) - 1.12*ease((z-8)/7);
  const west = 3.8*ease((-x-5.8+.9*Math.cos(.64*z))/7);
  const east = 3.25*ease((x-11.2+1.15*Math.sin(.51*z))/7);
  const shoulder = .55*ease((x-1.5)/4) - 1.15*ease((x-7)/4);
  const pass = ease((-z-6+.9*Math.sin(x*.83))/7);
  const peaks = pass*(1.46 + 3.7*ease((Math.abs(x-pathX(z))-1)/6) + .67*Math.sin(.89*x+.4*z));
  const fold = .14*Math.sin(x*.63+z*.31) + .11*Math.cos(z*.77-x*.15);
  const y = crest + (west+east+shoulder)*(1-.72*pass) + peaks + fold;
  return sill + (Math.min(5.92,y)-sill)*ease((yard(x,z)-2.08)/2.7);
}

function verge(x:number,z:number) {
  const lane = Math.abs(x-pathX(z)) - 1.3 - .18*Math.cos(.7*z);
  const spur = Math.hypot(x-Math.max(-1,Math.min(x,millX)),z+.48) - .84;
  return Math.min(lane,spur) + .12*Math.sin(4*x+2.7*z);
}
const heath = (x:number,z:number) => .47+.22*Math.cos(.91*x+1.4*z)+.18*Math.sin(1.65*x-.9*z)+.12*Math.cos(2.8*z+.6*x);
function topColor(x:number,z:number,y:number) {
  const t = heath(x,z), edge = verge(x,z);
  if (edge < 0) return edge > -.29 ? 0xc1b476 : t>.6 ? 0xefd09a : t>.24 ? 0xe3c184 : 0xd9b078;
  if (y > 4.95+.53*t) return 0xe1eee3;
  if (y > 3.84+.77*t) return t>.45 ? 0x859a9e : 0x657b87;
  if (y > 3.2+.6*t) return 0x789578;
  return t>.77 ? 0xbbc855 : t>.52 ? 0x99bf55 : t>.27 ? 0x81ad5d : 0x649c62;
}

// The leeward stand breaks over the road. A lone sapling on the exposed side
// rides the sculpted bank; no trees in the line from the turn to the mill.
const trees: PixelGroveTree[] = [
  {x:-5.95,z:-1.35,scale:1.48}, {x:-8.65,z:.25,scale:1.08,color:0xda742b},
  {x:-9.4,z:-3.8,scale:1.38}, {x:-6.7,z:-5.7,scale:1.08}, {x:-4.1,z:-7.9,scale:1.27},
  {x:-8.1,z:-8.7,scale:.95}, {x:-10.9,z:4.4,scale:1.04}, {x:-12.3,z:7,scale:1.54},
  {x:-11.1,z:10.3,scale:1.18}, {x:-8.45,z:12,scale:1.19,color:0xec953e},
  {x:7.25,z:3.25,scale:.77}, {x:10.3,z:-4.7,scale:1.12}, {x:12,z:-7.8,scale:1.38},
  {x:13.2,z:-2.5,scale:.85,color:0xd68738}, {x:14.8,z:-6.5,scale:1.02},
  {x:13.8,z:4.65,scale:.82}, {x:11.7,z:7,scale:1.06}, {x:14.4,z:8.65,scale:1.27},
  {x:10.8,z:10.4,scale:1.26}, {x:6.7,z:12.4,scale:1.1}, {x:3.95,z:13.5,scale:.84},
  {x:1.7,z:-10.1,scale:.82}, {x:4.45,z:-9.3,scale:.72}, {x:-5.2,z:-12,scale:.92},
];

// Billowed linen, cut narrower at the throat. Each reef forms a solid band
// across the fold; all four sails turn on the same axle as their wooden spars.
function canvas() {
  const positions:number[] = [], colors:number[] = [];
  const tint = new Color();
  for (let i=0; i<4; i++) {
    const angle=i*Math.PI/2, c=Math.cos(angle), s=Math.sin(angle);
    function point(t:number,u:number) {
      const x=.045+u*(.33+.48*t), y=.8+2*t-.14*u;
      positions.push(c*x-s*y,s*x+c*y,.015+.16*(1-Math.abs(2*u-1))-.08*u);
      colors.push(tint.r,tint.g,tint.b);
    }
    let start=0;
    for (const [end,hex] of [[.16,0xd93727],[.64,0xfff2cc],[.74,0xe14026],[.84,0xffefbf],[1,0xdf3923]] as const) {
      tint.setHex(hex);
      for (const u of [0,.5]) {
        point(start,u); point(start,u+.5); point(end,u+.5);
        point(start,u); point(end,u+.5); point(end,u);
      }
      start=end;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

const stone = (hex:number) => ({hex,tag:valleyTag.stone});
const brass = {hex:0xeeb144,tag:valleyTag.brass};
const shale = stone(0x71838a), chalk = stone(0xeadbb4), ash = stone(0xb8b2a7);
const timber = 0x6e3931, cedar = 0xab572d, slate = 0x20435a, jade = 0x237279;
type Tint = number | typeof brass | typeof ash;

export function createRidge(world:PixelWorld, plant:ValleyPlanting) {
  const {scene,paint} = world;
  const heights = Float32Array.from({length:n*n},(_,i)=>slope(i%n*cell-span,Math.floor(i/n)*cell-span));
  const terrain = createPixelTerrain({columns:n,rows:n,originX:-span,originZ:-span,cellSize:cell,
    heights,rampThreshold:.95,topColor},paint);
  scene.add(terrain.mesh);
  const at = (x:number,z:number) => terrain.heightAt(x,z)!;
  const planting = plant(terrain);
  const ranger = createRanger(paint);
  scene.add(ranger.root);
  world.lighting.wind = 1.5;
  const lights:PixelLight[] = [ranger.lantern];
  const mill = new Group(), rotor = new Group();
  mill.position.set(millX,sill,millZ);
  mill.rotation.y = -.11;
  rotor.position.set(0,4.52,2.08);
  scene.add(mill);
  mill.add(rotor);

  // One tagged batch per shape and moving part. Only actual stone and metal
  // receive the study ramps; red cloth, timber and glass retain their own hues.
  const masonry=paint({grain:.55,ink:.75});
  masonry.defines.TAG_ATTRIBUTE=1;
  const glow=paint({color:0xffce62,emissive:.95,ink:.18});
  const transform = new Object3D(), tint = new Color();
  const items: {matrix:Matrix4, color:Tint}[]=[];
  function block(x:number,y:number,z:number,w:number,h:number,d:number,color:Tint,roll=0,yaw=0) {
    transform.position.set(x,y,z);
    transform.rotation.set(0,yaw,roll,'YXZ');
    transform.scale.set(w,h,d);
    transform.updateMatrix();
    items.push({matrix:transform.matrix.clone(),color});
  }
  function assemble(parent:Object3D,geometry:BoxGeometry | DodecahedronGeometry = new BoxGeometry()) {
    const mesh = new InstancedMesh(geometry,masonry,items.length);
    const tags = new Uint8Array(items.length);
    items.forEach(({matrix,color},i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,tint.setHex(typeof color==='number'?color:color.hex));
      if (typeof color!=='number') tags[i]=color.tag;
    });
    geometry.setAttribute('surfaceTag',new InstancedBufferAttribute(tags,1));
    parent.add(mesh);
    items.length=0;
  }

  // Octagonal mill: alternating stone courses, a timber lantern storey and
  // three overlapping verdigris roof skirts. The flat facets face the windows.
  for (const [bottom,top,r0,r1,color] of [
    [-.17,.29,1.92,1.85,shale],[.29,.49,1.87,1.87,ash],[.49,2.26,1.72,1.59,chalk],
    [2.26,2.44,1.76,1.76,timber],[2.44,3.72,1.51,1.46,0xffdfad],
    [3.72,3.95,1.63,1.63,cedar],[3.95,4.68,1.44,1.42,0xb95a33],
    [4.68,4.9,1.88,1.88,slate],[4.9,5.36,1.89,1.31,jade],
    [5.36,5.97,1.46,.84,0x23586a],[5.97,6.62,1.01,.2,jade],[6.62,6.91,.27,.09,brass],
  ] as const) {
    const shape=new CylinderGeometry(r1,r0,top-bottom,8,1,false,Math.PI/8).toNonIndexed();
    shape.computeVertexNormals();
    const finish=paint({color:typeof color==='number'?color:color.hex,grain:.6,ink:.69});
    if(typeof color!=='number') finish.defines.SURFACE_TAG=color.tag;
    const tier=new Mesh(shape,finish);
    tier.position.y=(bottom+top)*.5;
    mill.add(tier);
  }
  const glass = new BoxGeometry();
  for (let i=0; i<8; i++) {
    const a=i*Math.PI/4, x=Math.sin(a), z=Math.cos(a);
    const post=a+Math.PI/8;
    block(1.45*Math.sin(post),3.54,1.45*Math.cos(post),.16,2.32,.16,timber,0,post);
    block(x*1.39,3.08,z*1.39,.75,1.08,.12,timber,0,a);
    const pane = new Mesh(glass,glow);
    pane.scale.set(.53,.79,.085);
    pane.position.set(x*1.46,3.08,z*1.46);
    pane.rotation.y=a;
    mill.add(pane);
    block(x*1.52,3.08,z*1.52,.068,.84,.06,cedar,0,a);
    block(x*1.52,3.18,z*1.52,.61,.074,.06,cedar,0,a);
    block(x*1.53,2.62,z*1.53,.92,.11,.26,brass,0,a);
    if (i===1 || i===7) lights.push({x:millX+1.8*Math.sin(a+mill.rotation.y),y:sill+3.1,
      z:millZ+1.8*Math.cos(a+mill.rotation.y),color:0xff812a,radius:2.8,intensity:.95,halo:.86});
    if(i!==0) {
      block(x*1.57,.89,z*1.57,1.18,.22,.095,ash,0,a);
      block(x*1.52,1.52,z*1.52,.81,.24,.11,ash,0,a);
    }
  }
  block(0,1,1.69,1.28,2,.17,timber);
  block(0,1,1.79,1.04,1.81,.07,jade);
  block(0,1.98,1.72,1.55,.22,.34,ash);
  block(0,1.97,1.93,.34,.34,.12,brass,Math.PI/4);
  for (const y of [.42,1.39]) block(0,y,1.85,1.04,.104,.09,slate);
  block(.31,.91,1.89,.16,.16,.11,brass,Math.PI/4);
  block(0,.08,1.97,1.56,.16,.61,ash);
  block(0,4.52,1.63,.48,.48,.91,slate);
  assemble(mill);

  for (let i=0;i<4;i++) {
    const a=i*Math.PI/2, x=-Math.sin(a), y=Math.cos(a);
    block(1.48*x,1.48*y,0,.145,2.95,.14,timber,a);
    for(const r of [.64,2.74]) block(r*x,r*y,0,.18,.19,.17,brass,a);
  }
  block(0,0,.08,.64,.64,.26,slate,Math.PI/4);
  assemble(rotor);
  const rim=paint({color:brass.hex,ink:.7});
  rim.defines.SURFACE_TAG=valleyTag.brass;
  const hoop=new Mesh(new TorusGeometry(.43,.095,6,24),rim);
  hoop.position.z=.19;
  const lens=new Mesh(new DodecahedronGeometry(.235),glow);
  lens.position.z=.25;
  rotor.add(hoop,lens,new Mesh(canvas(),paint({vertexColors:true,grain:.25,ink:.52,doubleSided:true,emissive:.18})));
  lights.push({x:millX-.29,y:sill+4.52,z:millZ+2.46,color:0xff9931,radius:3.68,intensity:1.12,halo:1.2});

  // The lights mark the grade, not the centre of the trail. Split rails follow
  // successive surveyed footings instead of floating over the bank.
  for(const [x,z] of [[-2.32,4.67],[-4.85,.51],[2.83,.4],[.33,-5.84],[8.9,-1.6]] as const) {
    const y=at(x,z)+1.38;
    block(x,y-.9,z,.17,1.84,.17,timber);
    block(x,y-1.23,z,.42,.56,.42,shale);
    block(x,y-.28,z,.51,.1,.51,brass);
    block(x,y+.28,z,.59,.13,.59,slate);
    block(x,y+.4,z,.27,.15,.27,brass);
    for(const side of [-1,1]) block(x+.2*side,y,z+.18,.06,.49,.06,timber);
    const bulb=new Mesh(glass,glow);
    bulb.position.set(x,y,z);
    bulb.scale.set(.36,.49,.36);
    scene.add(bulb);
    lights.push({x,y,z,color:0xff9638,radius:3.8,intensity:1.34,halo:.92});
  }
  for(const line of [
    [[-6.4,1.7],[-6.78,3.72],[-6.65,5.74],[-5.83,7.62]],
    [[8.9,-1.6],[8.11,-3.66],[7.69,-5.78],[6.07,-7.36]],
  ] as const) {
    line.forEach(([x,z],i)=>{
      const y=at(x,z);
      block(x,y+.38,z,.22,1.15,.22,timber);
      block(x,y+.94,z,.25,.13,.25,cedar);
      if (!i) return;
      const [px,pz]=line[i-1]!, py=at(px,pz);
      const dx=x-px, dz=z-pz, dy=y-py;
      for(const h of [.33,.74]) block((x+px)*.5,(y+py)*.5+h,(z+pz)*.5,Math.hypot(dx,dy,dz),.12,.12,cedar,
        Math.atan2(dy,Math.hypot(dx,dz)),Math.atan2(-dz,dx));
    });
  }
  assemble(scene);
  for (const [x,z,size] of [
    [-7.3,.12,1.02],[-7.83,5.3,.8],[-3.35,-3.43,.75],[-4.15,-4.45,1.14],[-8.3,-7.4,1.32],
    [-1.58,7.15,.58],[1.96,8.04,.91],[5.96,-3.6,.73],[8.36,-5.65,1.28],[10.4,.98,.95],
    [11.57,1.65,.59],[13.28,-9.55,1.6],[7.8,-10.55,1.31],[-10.9,2.1,1.38],
  ] as const) {
    for (let i=0;i<4;i++) {
      const px=x+size*(i-1.5)*.51, pz=z+.35*Math.sin(4*i+x), r=size*(i===1?1:.36+.15*(i%3));
      block(px,at(px,pz),pz,r,r*(.79+.26*Math.cos(x)),r*.79,i%2?shale:ash,.22*Math.sin(z+i),i);
    }
  }
  assemble(scene,new DodecahedronGeometry(1));

  // Only the bank plus its interpolation fringe needs replanting. Both draws
  // share the global jittered grid, seed, mask, crown recipe and owned paints.
  const margin = radius+cell;
  const patch = {minX:editSite.x-margin,maxX:editSite.x+margin,minZ:editSite.z-margin,maxZ:editSite.z+margin};
  const bank = (x:number,z:number) => x>=patch.minX && x<patch.maxX && z>=patch.minZ && z<patch.maxZ;
  const bankTrees = trees.filter(t=>bank(t.x,t.z));
  function grow(local:boolean) {
    return createPixelGrove({seed:734,trees:local ? bankTrees : trees.filter(t=>!bank(t.x,t.z)),
      bounds:local ? patch : {minX:-16,maxX:16,minZ:-14,maxZ:15},
      density:7.4,heightAt:at,
      mask:(x,z)=>{
        if ((!local && bank(x,z)) || verge(x,z)<.01 || yard(x,z)<1.94 || (!local && at(x,z)>3.85)) return 0;
        return .31+.65*heath(x,z);
      },
    },paint,planting);
  }
  let tuftBank = grow(true);
  scene.add(grow(false),tuftBank);
  function reshape(delta:number) {
    const col=(editSite.x+span)/cell, row=(editSite.z+span)/cell, reach=Math.floor(radius/cell);
    for(let j=row-reach;j<=row+reach;j++) for(let i=col-reach;i<=col+reach;i++) {
      const weight=ease(1-Math.hypot(i-col,j-row)*cell/radius);
      if (weight) terrain.setHeight(i,j,heights[j*n+i]!+delta*weight);
    }
    terrain.rebuild();
    scene.remove(tuftBank);
    tuftBank.traverse(obj=>{
      if (obj instanceof InstancedMesh) obj.dispose();
      if (obj instanceof Mesh) obj.geometry.dispose();
    });
    tuftBank=grow(true);
    scene.add(tuftBank);
  }
  function draw(time:number) {
    world.lighting.lights=lights;
    rotor.rotation.z=.58-time*Math.PI/4;
    world.render(time);
  }
  return {terrain,ranger,draw,reshape};
}

/** Absolute 24 fps track. Open on the approach, cross the left crown's shadow,
 * orbit the ranger to reveal the switchback, then hold through the full swing. */
export function stageRidge(world:PixelWorld, ridge:ReturnType<typeof createRidge>, frame:number) {
  const {ranger,terrain}=ridge, {view}=world;
  const walk=Math.max(0,Math.min(1,(frame-6)/42));
  const turn=ease((frame-45)/34), wide=ease((frame-107)/33);
  const p=ranger.root.position;
  p.z=5.65-5.3*walk;
  p.x=pathX(p.z);
  p.y=terrain.heightAt(p.x,p.z)!;
  const heading=-Math.PI-Math.atan(1.008*Math.cos(.315*(p.z+.4)));
  const approach=-.4+(heading+.4)*ease(frame/10);
  ranger.root.rotation.y=approach+(.65-2*Math.PI-approach)*ease((frame-48)/16);
  view.x=p.x+.46*(millX-p.x);
  view.z=p.z+.46*(millZ-p.z);
  view.y=p.y+3.32-1.28*turn;
  view.yaw=-.27+.67*turn+.07*wide;
  view.elevation=.46-.075*turn+.2*wide;
  view.pixelsPerMetre=18.5+2*walk+5.5*turn-10*wide;
  return {time:frame/fps,moving:walk>0&&walk<1,attack:(frame-strike)/fps};
}
