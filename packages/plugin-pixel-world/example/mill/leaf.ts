import { Color, DataTexture, Group, Mesh, NearestFilter, PlaneGeometry, RingGeometry, SRGBColorSpace, Vector2 } from 'three';
import type { PixelRiverFlow, PixelWorld } from '@game-kit/plugin-pixel-world';

const sprite = [
  '.....3..33....',
  '...2.343344.3.',
  '.2.2334344433.',
  '..223333322334',
  '...12221111223',
  '.112111212222.',
  '1...122.122.1.',
  '.....1...1....',
];

/** Follow a single amber leaf from the left canopy to the underside of
 * the bridge. Bake the route once so pause, replay and scrubbing agree. */
export function driftingLeaf(world: PixelWorld, flow: PixelRiverFlow, stream: (x:number)=>number) {
  const width = sprite[0]!.length, height = sprite.length;
  const data = new Uint8Array(width*height*4);
  const pigment = [0,0x9c3d24,0xe67a21,0xffba38,0xffed94].map(hex=>new Color(hex).convertLinearToSRGB());
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    const n = Number(sprite[y]![x]);
    if (!n) continue;
    const {r,g,b} = pigment[n]!;
    data.set([r*255,g*255,b*255,255],(y*width+x)*4);
  }
  const map = new DataTexture(data,width,height);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = map.magFilter = NearestFilter;
  map.needsUpdate = true;
  const paint = world.paint({map,alphaTest:.5,emissive:.58,ink:.22,doubleSided:true});
  paint.addEventListener('dispose',()=>map.dispose());
  const leaf = new Mesh(new PlaneGeometry(.34,.21).rotateX(-Math.PI/2),paint);
  const ring = new Mesh(new RingGeometry(.8,1,24).rotateX(-Math.PI/2),
    world.paint({color:0x98e4cc,emissive:.48,ink:0}));
  const group = new Group();
  group.add(leaf,ring);
  world.scene.add(group);
  const start = -4.55, landing = stream(start)+.065, fall = 2.5;
  ring.position.set(start,.016,landing);
  const step = 1/24, path = [start,landing], v = new Vector2();
  let x=start, z=landing;
  for (let i=0; i<16/step && x<3.36; i++) {
    flow.velocity(x,z,v);
    x+=v.x*step;
    z+=v.y*step;
    path.push(x,z);
  }
  const drift = (path.length/2-1)*step;
  function pose(time:number) {
    const t = time%(fall+drift+1)-fall;
    ring.visible = t>=0 && t<.42;
    if (ring.visible) ring.scale.setScalar(.074+t*.71);
    leaf.visible = t<drift;
    if (!leaf.visible) return;
    if (t<0) {
      const u = 1+t/fall;
      leaf.position.set(start-1.09*(1-u)+.48*Math.sin(t*4.7),.032+3.8*(1-u)+.14*Math.sin(t*6),
        landing-2.53*(1-u)+.13*Math.sin(4*t));
      leaf.rotation.set(.42+.86*Math.sin(t*5),.24+t*2.7,1.05*Math.sin(t*7));
    } else {
      const index=t/step, i=2*Math.min(Math.floor(index),path.length/2-2), f=index-i/2;
      leaf.position.set(path[i]!*(1-f)+path[i+2]!*f,.032,path[i+1]!*(1-f)+path[i+3]!*f);
      leaf.rotation.set(.11*Math.sin(t*7),.24+t*.72+.24*Math.sin(t*2),.12*Math.sin(t*4));
    }
  }
  return Object.assign(group,{pose});
}
