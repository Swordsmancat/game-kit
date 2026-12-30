import {
  createPixelPond, createPixelTerrain, createPixelWorld, woodlandTag,
  type PixelLight, type PixelWorld,
} from '@game-kit/plugin-pixel-world';
import {
  Box3, BufferAttribute, DataTexture, Mesh, RepeatWrapping, SRGBColorSpace, Vector3,
  type BufferGeometry, type ShaderMaterial,
} from 'three';
import { focus, geometry, initial, source, type View } from './scene';

function swatch(hue:string, level:number) {
  const rgb=source.day[hue]![level]!;
  return rgb[0]! << 16 | rgb[1]! << 8 | rgb[2]!;
}

// Two rows of unlit albedo. The 5/98 and 6/74 joints approximate the source's
// .051 and .081 fractions to within .002 logical pixels at 24 px/m.
function pavingMap() {
  const w=98, h=74, pixels=new Uint8Array(w*h*2*4);
  const rock=source.day.rock!;
  for (let j=0; j<h*2; j++) {
    const shift=j<h ? 0 : w/2;
    for (let i=0; i<w; i++) {
      const joint=(i+shift)%w<5 || j%h<6;
      const p=(j*w+i)*4;
      pixels.set(rock[joint ? 2 : 4]!,p);
      pixels[p+3]=255;
    }
  }
  const map=new DataTexture(pixels,w,2*h);
  map.colorSpace=SRGBColorSpace;
  map.wrapS=map.wrapT=RepeatWrapping;
  map.needsUpdate=true;
  return map;
}

function pave(world:PixelWorld, lights:PixelLight[]) {
  const span=32, x=focus.x-span/2, z=focus.z-span/2;
  const map=pavingMap();
  const stone=world.paint({map,grain:.81,ink:.81,surfaceTag:'attribute'});
  stone.addEventListener('dispose',()=>map.dispose());
  const terrain=createPixelTerrain({
    columns:2,rows:2,originX:x,originZ:z,cellSize:span,heights:[0,0,0,0],
  },()=>stone);
  const plane=terrain.mesh.geometry, position=plane.getAttribute('position');
  const uv=new BufferAttribute(new Float32Array(position.count*2),2);
  for (let i=0; i<position.count; i++) {
    uv.setXY(i,position.getX(i)/1.26,position.getZ(i)/(2*.74));
  }
  plane.setAttribute('uv',uv);
  plane.setAttribute('surfaceTag',new BufferAttribute(new Uint8Array(position.count).fill(woodlandTag.stone),1));
  world.scene.add(terrain.mesh);

  // The canal plane supplies the water level. Only the bank at y=0 is in the crop.
  const surface=new Mesh(plane,world.paint({water:true}));
  surface.position.y=-1.58;
  const pond=createPixelPond(world,{
    surface,stone,stoneTag:woodlandTag.stone,terrain,lights,blockers:[],
    bounds:new Box3(new Vector3(x,0,z),new Vector3(x+span,9,z+span)),
  });
  // Match Canal.render('night'): wet surfaces without the separate falling rain layer.
  pond.apply({enabled:true,weather:'night',reflection:1,wetness:1,rain:0});
  return pond;
}

export function createStock(host:HTMLElement) {
  const {width,height,ppm,lamp,sun}=source;
  // Use the shipping pond fixture settings at the exported light centre.
  const lights=[{x:lamp[0],y:lamp[1],z:lamp[2],color:0xff9e39,radius:3.77,intensity:1.59,halo:.94}];
  const unlit:PixelLight[]=[];
  const world=createPixelWorld({
    host,width,height,woodland:{},
    view:{x:focus.x,y:focus.y,z:focus.z,yaw:initial.yaw,elevation:initial.elevation,pixelsPerMetre:ppm},
    lighting:{sun:new Vector3(...sun),daylight:0,rays:0,lights},
  });
  try {
    const pond=pave(world,lights);
    const glass=10, brass=5;
    const paints=new Map<number,ShaderMaterial>();
    const flame=world.paint({color:0xffda75,emissive:1});
    const panes:Mesh<BufferGeometry,ShaderMaterial>[]=[];
    for (const piece of source.pieces) {
      const id=piece.material;
      let paint=paints.get(id);
      if (!paint) {
        paint=world.paint({color:swatch(source.hues[id]!,3),surfaceTag:id===brass ? woodlandTag.brass : 0});
        paints.set(id,paint);
      }
      const mesh=new Mesh(geometry(piece),paint);
      if (id===glass) panes.push(mesh);
      world.scene.add(mesh);
    }
    function power(powered:boolean) {
      world.lighting.lights=powered ? lights : unlit;
      for (const pane of panes) pane.material=powered ? flame : paints.get(glass)!;
      pond.update();
    }
    power(initial.powered);
    function draw({yaw,elevation,powered}:View) {
      world.view.yaw=yaw;
      world.view.elevation=elevation;
      if (powered!==(world.lighting.lights===lights)) power(powered);
      world.render(0);
    }
    // Pixel World's own observer sizes (and clears) the drawing buffer first.
    const resize=new ResizeObserver(()=>world.render(0));
    resize.observe(host);
    function dispose() {
      resize.disconnect();
      world.dispose();
    }
    return {canvas:world.canvas,draw,dispose};
  } catch (error) {
    world.dispose();
    throw error;
  }
}
