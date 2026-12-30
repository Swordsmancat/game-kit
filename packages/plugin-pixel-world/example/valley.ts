import {
  BoxGeometry, Color, DodecahedronGeometry, Group, InstancedBufferAttribute, InstancedMesh, Mesh, Object3D, PlaneGeometry, TorusGeometry,
  type BufferGeometry, type Matrix4, type ShaderMaterial,
} from 'three';
import { createPixelGrove, createPixelSecondaryRing, createPixelTerrain, woodlandTag, type PixelGroveTree, type PixelLight, type PixelLightFixture, type PixelPlanting, type PixelTerrain, type PixelWorld } from '@game-kit/plugin-pixel-world';

export type ValleyPlanting = (terrain: PixelTerrain) => PixelPlanting;
export interface ValleyShore {
  terrain: PixelTerrain;
  water: Mesh<PlaneGeometry, ShaderMaterial>;
  masonry: ShaderMaterial;
  flame: ShaderMaterial;
  lamps: PixelLight[];
}
export const valleyTag = {stone: woodlandTag.stone, brass: woodlandTag.brass, leaf: woodlandTag.leaf} as const;
type Tint = number | {hex: number, tag: number};

const n = 81, cell = .55, extent = (n-1)*cell/2;
const pathX = (z: number) => -1.3 + 1.85*Math.sin((z+2)*.39);
const pond = (x: number,z: number) => Math.hypot((x-7.5+.52*Math.sin(z*1.2))/5.4,(z-2.8+.45*Math.sin(x))/3.65);
const moss = (x: number,z: number) => .5+.19*Math.sin(.8*x+z*1.3)+.18*Math.sin(1.7*z-.43*x)+.13*Math.cos(1.8*x+z);

function hill(x: number, z: number) {
  if (pond(x,z)<1) return -1.28;
  if (z < -9 + Math.cos(x*.84)) return 2.68;
  if (Math.abs(x+1.3) < 2.4 && z > -3 && z < .75) return Math.min(1.14,Math.max(0,(.55-z)*.52));
  if (z < -2.1 + .58*Math.sin(x*1.3) || x < -7.2 + Math.sin(z*1.18) || x > 10.9+Math.cos(z)) return 1.14;
  return 0;
}

function topColor(x:number,z:number) {
  const edge = Math.abs(x-pathX(z)) + .24*Math.sin(5*x+3*z);
  const t = moss(x,z);
  if (edge < 1.46 && z > -6) return edge > 1 ? 0xaab162 : t > .47 ? 0xe4bc78 : 0xd7ad6c;
  if (pond(x,z) < 1.14) return 0x99b962;
  return t>.76 ? 0xa5c85b : t>.56 ? 0x90b94e : t>.29 ? 0x7fac53 : 0x65a65b;
}

const trees: PixelGroveTree[] = [
  {x:-6.6,z:.9,scale:1.53,color:0xdf7939},{x:-9.8,z:2,scale:1.4},{x:-7,z:-4.1,scale:1.24},
  {x:-4.9,z:-7,scale:1.48},{x:-.7,z:-9,scale:1.3},{x:2.3,z:-7.7,scale:1.26},
  {x:5.8,z:-4.1,scale:1.31},{x:8.9,z:-2.5,scale:1.2},{x:10.6,z:4.8,scale:1.44},
  {x:-4.9,z:7.7,scale:.98},{x:-1.9,z:10.8,scale:1.4},{x:5.8,z:11.1,scale:1.15},
  {x:10.2,z:10,scale:1.5,color:0xe79742}, {x:3.5,z:14,scale:1.42},
];
for (let i=0;i<29;i++) {
  const a=2*Math.PI*i/29;
  trees.push({x:Math.cos(a)*(13+i%3),z:Math.sin(a)*(13+i%4),scale:1+(i%5)*.19});
}

export function createValley(world: PixelWorld, plant?: ValleyPlanting, fixtures?: PixelLightFixture[]) {
  const {scene, paint} = world;
  const heights = Float32Array.from({length:n*n},(_,i) => hill((i%n)*cell-extent,Math.floor(i/n)*cell-extent));
  const terrain = createPixelTerrain({columns:n,rows:n,heights,cellSize:cell,originX:-extent,originZ:-extent,rampThreshold:.36,topColor},paint);
  scene.add(terrain.mesh);
  const water = new Mesh(new PlaneGeometry(14,11).rotateX(-Math.PI/2),paint({color:0x339798,water:true,ink:.35,
    surfaceTag:world.woodland ? woodlandTag.water : undefined}));
  water.position.set(7.4,-.32,2.9);
  scene.add(water);

  const planting = (plant ?? world.woodland?.planting)?.(terrain);
  const tagged = !!planting?.leafTag;
  function grow() {
    return createPixelGrove({seed:327,trees,bounds:{minX:-15,maxX:15,minZ:-15,maxZ:15},density:7.2,
      heightAt: (x,z)=>terrain.heightAt(x,z),
      mask:(x,z) => pond(x,z)<1.03 || (Math.abs(x-pathX(z))<1.18 && z>-6) ? 0 : .19+.76*moss(x,z),
    },paint,planting);
  }
  let grove = grow();
  scene.add(grove);
  const structures = new Group();
  scene.add(structures);
  const lamps: PixelLight[] = [];
  const transform = new Object3D(), color = new Color();
  const box = new BoxGeometry(), rock = new DodecahedronGeometry(1);
  const batches = new Map<BufferGeometry,{matrix:Matrix4,color:Tint}[]>();
  function block(x:number,y:number,z:number,w:number,h:number,d:number,tint:Tint,angle=0,shape:BufferGeometry=box) {
    transform.position.set(x,y,z); transform.rotation.set(0,0,angle); transform.scale.set(w,h,d); transform.updateMatrix();
    const batch = batches.get(shape) ?? [];
    batch.push({matrix:transform.matrix.clone(),color:tint}); batches.set(shape,batch);
  }
  const brass={hex:0xe8ae46,tag:valleyTag.brass}, stone={hex:0xb1a596,tag:valleyTag.stone};
  const shade={hex:0x686076,tag:valleyTag.stone}, bright={hex:0xe5d9b2,tag:valleyTag.stone}, slate=0x26545a;
  const bankLight={hex:0x93a39a,tag:valleyTag.stone}, bankDark={hex:0x767f79,tag:valleyTag.stone};
  const flame = paint({color:0xffda75,emissive:1});
  const flameGeometry = new DodecahedronGeometry(.18);
  function lantern(id:string,x:number,y:number,z:number) {
    block(x,y-.48,z,.112,.94,.112,0x6d4238);
    block(x,y-.21,z,.44,.085,.44,brass);
    block(x,y+.22,z,.51,.12,.51,slate);
    block(x,y+.32,z,.28,.12,.28,brass);
    for (const side of [-1,1]) block(x+side*.17,y,z+.14,.042,.48,.042,0x71412c);
    const lamp = new Mesh(flameGeometry,flame);
    lamp.position.set(x,y,z); lamp.scale.y=1.36; scene.add(lamp);
    const light = {x,y,z,radius:3.8,color:0xff9e40,intensity:1.4,halo:.92};
    lamps.push(light);
    fixtures?.push({ id, light, emitters:[lamp] });
  }
  // Twin stone piers support a stepped arch framing a hanging solar astrolabe.
  const cx=-1.26, cz=-3.29, bottom=1.14;
  for (const side of [-1,1]) {
    const x=cx+side*2;
    for (const [dy,width,h,tint] of [[.15,1.32,.3,shade],[.39,1.12,.18,stone],[.55,1,.15,brass],[2.97,1.04,.2,brass],[3.2,1.21,.28,bright],[3.44,1.45,.2,slate]] as const) {
      block(x,bottom+dy,cz,width,h,width,tint);
    }
    for (let j=0; j<6; j++) block(x,bottom+.804+j*.38,cz,.86,.366,.86,j%3===0?stone:bright);
    block(x,bottom+1.94,cz+.449,.47,1.98,.055,0x963b35);
    block(x,bottom+1.11,cz+.451,.33,.33,.06,0x963b35,Math.PI/4);
    block(x,bottom+2.28,cz+.49,.23,.23,.035,brass,Math.PI/4);
    block(x,bottom+1.89,cz+.49,.048,.6,.035,brass);
    block(x,bottom+3.64,cz,.85,.25,.82,0x64854a);
    for (let j=0; j<7; j++) block(x-.48+j*.15,bottom+3.57+.055*(j%3),cz+.39,.23,.19,.32,j%2?0x94ad38:0x58884c,j*.13,rock);
    lantern(side < 0 ? 'arch-west' : 'arch-east', cx+side*1.66,.96,.54);
  }
  const segments=15;
  for (let j=0; j<segments; j++) {
    const a=(j+.5)*Math.PI/segments;
    for (const [r,depth,thick,tint] of [[2,.79,.55,j%2?stone:bright],[2.32,.92,.14,slate],[1.69,.86,.11,brass]] as const) {
      block(cx+Math.cos(a)*r,bottom+3.4+Math.sin(a)*r,cz,thick,r*.208,depth,tint,a);
    }
  }
  block(cx,6.41,cz,.51,.65,1.1,brass,Math.PI/4);
  block(cx,6.41,cz+.59,.24,.24,.1,slate,Math.PI/4);
  block(cx,5.33,cz,.055,1.91,.055,brass);
  const dial = new Group(); dial.position.set(cx,3.7,cz);
  scene.add(dial);
  function brassRing(color: number) {
    return paint({color,emissive:.62,
      surfaceTag: world.woodland ? woodlandTag.brassRing : tagged ? valleyTag.brass : undefined});
  }
  dial.add(new Mesh(new TorusGeometry(1.21,.061,6,48),brassRing(0xffc548)));
  const secondary = createPixelSecondaryRing(brassRing(0xffe195));
  dial.add(secondary.mesh, new Mesh(new TorusGeometry(.52,.076,6,48),brassRing(0xffbb48)));
  const sunGem = new Mesh(rock, flame);
  sunGem.scale.set(.27,.42,.21); dial.add(sunGem);
  const dialGlass: Mesh<BufferGeometry, typeof flame>[] | undefined = fixtures && [sunGem];
  for(let j=0;j<12;j++) {
    const spike = new Mesh(box,flame), a=j*Math.PI/6;
    spike.position.set(.786*Math.cos(a),.786*Math.sin(a),0);
    spike.scale.set(j%3===0?.37:.19,.072,.064); spike.rotation.z=a; dial.add(spike);
    dialGlass?.push(spike);
  }
  const dialLight = {x:cx,y:3.7,z:cz+.35,color:0xffba41,intensity:1.25,halo:1.8,radius:4};
  lamps.push(dialLight);
  fixtures?.push({ id:'dial', light:dialLight, emitters:dialGlass });
  for (const side of [-1,1]) {
    for(let j=0;j<3;j++) {
      const x=cx+side*(3.2+j*.98);
      for (let r=0;r<3-j;r++) block(x,bottom+.22+.46*r,cz,.95,.443,.76,r%2?bright:stone);
      block(x,bottom+(3-j)*.46,cz,1,.105,.78,0x7a9c4f);
    }
  }
  for(let i=0;i<62;i++) {
    const a=i*2.4, x=7.5+Math.cos(a)*(5.1+i%3*.13), z=2.8+Math.sin(a)*3.43;
    const y=terrain.heightAt(x,z)!;
    if(y>=0 && i%5!==0) block(x,y,z,.3+.09*(i%3),.25+.12*(i%4),.38,i%2?bankLight:bankDark,a,rock);
    if(y<0) block(x-.4,-.3,z,.24,.037,.21,0x80ad48,0,rock);
  }
  for (let j=0;j<40;j++) {
    const z=.93+(j%15)*.61,x=pathX(z)+.78*Math.sin(j*13);
    block(x,.009,z,.14+(j%4)*.09,.016,.08+(j%3)*.05,j%2?0xe4c986:0xaf9658);
  }
  const masonry=paint({grain:.81,ink:.81,surfaceTag:tagged ? 'attribute' : undefined});
  for(const [shape,items] of batches) {
    const batch=new InstancedMesh(shape,masonry,items.length);
    const tags = tagged ? new Uint8Array(items.length) : undefined;
    items.forEach(({matrix,color:tint},i) => {
      batch.setMatrixAt(i,matrix);
      batch.setColorAt(i,color.setHex(typeof tint === 'number' ? tint : tint.hex));
      if (tags && typeof tint !== 'number') tags[i] = tint.tag;
    });
    if (tags) shape.setAttribute('surfaceTag',new InstancedBufferAttribute(tags,1));
    structures.add(batch);
  }
  const edits = new Set<number>();
  function sculpt(x?:number,z?:number,delta=0) {
    if (x===undefined || z===undefined) {
      for (const i of edits) terrain.setHeight(i%n,Math.floor(i/n),heights[i]!);
      edits.clear();
    } else {
      const col=Math.round((x+extent)/cell), row=Math.round((z+extent)/cell);
      for(let j=row-1;j<=row+1;j++) for(let i=col-1;i<=col+1;i++) {
        if(i<0||i>=n||j<0||j>=n) continue;
        const index=j*n+i;
        const y=terrain.heightAt(i*cell-extent,j*cell-extent)!;
        terrain.setHeight(i,j,Math.max(-1.28,Math.min(4,y+delta))); edits.add(index);
      }
    }
    terrain.rebuild();
    scene.remove(grove);
    grove.traverse(obj => { if(obj instanceof InstancedMesh)obj.dispose(); if(obj instanceof Mesh)obj.geometry.dispose(); });
    grove=grow(); scene.add(grove);
  }
  return {
    terrain, lamps, dial, sculpt, trees, setWideRing: secondary.setWideRing, water, masonry, flame,
    get crown() {
      return grove.children.find((part): part is Mesh => part instanceof Mesh && part.geometry.hasAttribute('crownMask'));
    },
  };
}
