import { Box3, BoxGeometry, CylinderGeometry, DodecahedronGeometry, Group, Mesh, Vector3 } from 'three';
import {
  createPixelLamp, createPixelLandscape, createPixelMasonry, createPixelProps, createPixelShoreHeight, PIXEL_POND_CONTACT_LIMIT, woodlandTag,
  type PixelGroveTree, type PixelLampRole, type PixelLandscapeSite, type PixelLightFixture, type PixelWorld,
} from '@game-kit/plugin-pixel-world';

// All landmarks and dimensions live here. +Z faces the downstream path in the foreground.
const stream = (x: number) => 1.8 + .38*Math.sin(x*.67) + x*.065;
const channel = (x: number, z: number) => Math.abs(z-stream(x)) - 1.9 - .23*Math.sin(1.33*x);
const heights = createPixelShoreHeight((x,z) => {
  if (z < -7 + Math.cos(x)) return 2.65;
  if (z < -4.2 + .38*Math.cos(x*1.6)) return 1.28;
  if (x > 6 && z > 5) return .8;
  return .34;
}, { distance: channel, level: 0, depth: 1.07, width: 1.34 });
const bridgeX = 3.38;
const trees: PixelGroveTree[] = [
  {x:-5.9,z:-1.95,scale:1.31,color:0xd76632}, {x:-6.7,z:1.01,scale:.91},
  {x:.42,z:-5.27,scale:1.15}, {x:2.61,z:-4.95,scale:1.05,color:0xe99035},
  {x:6.3,z:-2.39,scale:1.31}, {x:7.53,z:-.32,color:0xca4c28},
  {x:8.37,z:5.75,scale:.88,color:0xd78b34}, {x:-5.25,z:6.1,scale:1.05},
  {x:-2.5,z:9.6,scale:.79,color:0xcc6427}, {x:10,z:8.1,scale:1.25},
];
for (let i=0; i<12; i++) trees.push({ x: i*2-11, z: -8.5+Math.sin(2.4*i), scale: 1.14+.28*Math.cos(i) });

const wheelX = -2.65, wheelY = 1.26, wheelZ = .51, radius = 1.55;
const vanes = 16, step = 2*Math.PI/vanes, speed = .43;
function waterwheel(world: PixelWorld) {
  const wheel = new Group();
  wheel.position.set(wheelX,wheelY,wheelZ);
  const props = createPixelProps(world.paint({surfaceTag:'attribute',grain:.46,ink:.72}));
  const beam = props.shape(new BoxGeometry());
  const hub = props.shape(new CylinderGeometry(.5,.5,1,12));
  for (let i=0; i<vanes; i++) {
    const a = i*step, c = Math.cos(a), s = Math.sin(a);
    beam(i%3 ? 0xb66b38 : 0x915032,c*(radius-.16),s*(radius-.16),0,.32,.105,.83,0,0,0,a);
    for (const side of [-1,1]) {
      const z = side*.35;
      beam(0x593038,c*1.29,s*1.29,z,.21,.56,.13,0,0,0,a);
      beam(0xa95029,c*1.35,s*1.35,z+.07*side,.067,.55,.07,0,0,0,a);
      if (i%2) continue;
      beam(0x79412e,c*.71,s*.71,z,.99,.14,.145,0,0,0,a);
      beam(0xe49542,c*1.3,s*1.3,z+.095*side,.075,.075,.085,woodlandTag.brass,0,0,a);
    }
  }
  hub(0x593035,0,0,-.43,.65,1.89,.65,0,0,Math.PI/2);
  hub(0xe19539,0,0,.51,.49,.14,.49,woodlandTag.brass,0,Math.PI/2);
  hub(0x206664,0,0,.6,.25,.12,.25,0,0,Math.PI/2);
  props.appendTo(wheel);
  world.scene.add(wheel);
  return wheel;
}

function buildMill(world: PixelWorld, {terrain,masonry}: PixelLandscapeSite) {
  const {stone, brass} = woodlandTag;
  const props = createPixelProps(world.paint({surfaceTag:'attribute',grain:.39,ink:.61}));
  const box = props.shape(new BoxGeometry()), pebble = props.shape(new DodecahedronGeometry(.5),masonry);
  const timber = 0x562d34, wood = 0x8b4832, trim = 0xc3783b, teal = 0x286263;
  const fixtures: PixelLightFixture[] = [];
  const glass = world.paint({color:0xffca6b,emissive:.94});
  const pane = new BoxGeometry();
  function lamp(id: string, role: PixelLampRole, x: number, y: number, z: number, w: number, h: number, d: number) {
    const mesh = new Mesh(pane,glass);
    mesh.scale.set(w,h,d);
    mesh.position.set(x,y,z);
    world.scene.add(mesh);
    fixtures.push({id,light:createPixelLamp(role,x,y,z+d*.5+.08),emitters:[mesh]});
  }

  // Limewashed upper floor on a stone millrace. Offset gable, clay roof and copper ridge.
  const cx = -1.65, cz = -2.3;
  box(0x716365,cx,.27,cz,4.42,1.33,3.54,stone);
  box(0xe8ae65,cx,1.91,cz,4.28,2.03,3.3);
  for (const y of [.93,2.6,2.87]) box(timber,cx,y,cz,4.53,.17,3.57);
  for (const x of [-3.74,-2.23,-1.02,.43]) box(wood,x,1.82,-.62,.18,2.12,.21);
  for (const z of [-3.86,-2.3,-.74]) box(timber,.49,1.86,z,.2,2.06,.17);
  for (let i=0; i<11; i++) {
    const y=2.92+i*.133;
    box(i%2 ? 0xbd7545 : 0xd79557,cx,y,cz,4.36-i*.39,.14,3.39);
  }
  for (const side of [-1,1]) {
    const roll = -side*.585;
    box(timber,cx+side*1.27,3.57,cz,3.17,.25,4.29,0,0,0,roll);
    for (let i=0; i<9; i++) {
      const x = cx+side*(.14+i*.292), y = 4.57-i*.193;
      box(i%3 ? 0x9d4033 : 0xac4d32,x,y,cz,.46,.145,4.49,0,0,0,roll);
      for (let k=0; k<9; k++) {
        const z = cz-1.96+k*.49;
        box((i*3+k)%5 ? 0xbf5430 : 0x963c33,x,y+.067,z,.43,.07,.448,0,0,0,roll);
      }
    }
    for (const z of [-.05,-4.55]) box(teal,cx+side*1.29,3.64,z,3.2,.19,.18,0,0,0,roll);
    box(trim,cx+side*1.3,3.72,.044,3.16,.047,.046,0,0,0,roll);
  }
  box(teal,cx,4.68,cz,.28,.24,4.83);
  box(0xeab454,cx,4.78,cz,.14,.097,4.89,brass);
  box(0x704e4b,-.41,4.18,-3.21,.55,1.64,.63,stone);
  for (const y of [4.54,4.94]) box(0xc38354,-.41,y,-3.21,.69,.15,.76,stone);
  box(0x382339,-.41,5.025,-3.21,.44,.04,.51);
  function windowFrame(id: string, x: number, y: number, size: number) {
    box(timber,x,y,-.536,size+.3,size+.22,.17);
    lamp(id,'entryWarm',x,y,-.411,size,size,.09);
    box(wood,x,y,-.336,.065,size+.04,.079);
    box(wood,x,y+.115,-.335,size+.1,.063,.08);
    box(teal,x,y-size*.5-.07,-.421,size+.41,.11,.417);
    for (const side of [-1,1]) box(teal,x+side*(size*.5+.18),y,-.46,.22,size+.11,.16);
  }
  windowFrame('loft',cx,3.39,.55);
  windowFrame('mill',-.32,1.94,.81);
  for (const x of [-3.28,-1.54]) {
    box(wood,x,2.05,-.55,.115,1.47,.14,0,0,0,x < -2 ? .74 : -.74);
  }
  for (let k=0; k<6; k++) {
    const x = -.18+k*.129;
    box(k%2 ? 0x824036 : 0x925344,x,.57,-.545,.122,.65,.097);
  }
  for (const x of [-3.92,-1.51,.25]) {
    for (let k=0; k<3; k++) box(k%2 ? 0x786568 : 0x625058,x,.16+k*.25,-.551,.53+.039*k,.22,.17,stone);
  }
  box(0x432941,.52,1.77,-2.32,.092,1.64,1.1);
  for (let i=0;i<5;i++) box(i%2?teal:0x235253,.58,1.77,-2.74+i*.21,.08,1.53,.194);
  for (const y of [1.24,2.27]) box(wood,.64,y,-2.32,.094,.117,1.17);
  box(0xf2aa4f,.74,1.71,-2.06,.13,.13,.13,brass);

  const stones = createPixelMasonry();
  const dry = (x: number,z: number) => channel(x,z) > .16 ? terrain.heightAt(x,z) : undefined;
  stones.path({points:[[.64,-2.3],[1.93,-2.02],[bridgeX,-1.15],[bridgeX,.18]],heightAt:dry,width:1.34,spacing:.54,seed:25});
  stones.path({points:[[bridgeX,4.38],[bridgeX,5.33],[2.68,6.38],[.87,7.42],[-1.6,9.54]],heightAt:dry,width:1.46,spacing:.61,seed:44});
  for (let i=0;i<3;i++) stones.block({x:.74+i*.24,y:.92-.18*i,z:-2.31,width:.34,depth:1.36,thickness:.68,variant:i});
  world.scene.add(stones.mesh(masonry));

  // The deck rises to clear the water. Two reflected lights frame its opposite ends.
  const deck = (z:number) => .43+.34*Math.sin(Math.PI*(z+.53)/5.35);
  for (let i=0;i<22;i++) {
    const z = -.53+i*.254;
    box(i%4 ? 0xb86c42 : 0x98523c,bridgeX,deck(z),z,1.83+.05*(i%3),.16,.243,0,0,-.2*Math.cos((z+.53)*.59));
  }
  for (const side of [-1,1]) {
    const x = bridgeX+side*.79;
    for (let i=0;i<=4;i++) {
      const z = -.51+i*1.32, y = deck(z);
      box(timber,x,(y-.52)*.5,z,.15,y+2,.17);
      box(trim,x,y+.69,z,.235,.093,.235,brass);
      if (i===4) continue;
      const mid = (y+deck(z+1.32))*.5, slope = Math.atan2(y-deck(z+1.32),1.32);
      box(wood,x,mid+.51,z+.66,.112,.12,1.38,0,0,slope);
      box(timber,x,mid-.17,z+.66,.19,.23,1.4,0,0,slope);
    }
  }
  function post(id: string, x: number, z: number, y: number) {
    box(timber,x,y-.89,z,.14,1.72,.14);
    box(wood,x,y-.27,z,.45,.14,.45);
    lamp(id,'path',x,y,z,.34,.47,.34);
    for (const side of [-1,1]) box(timber,x+side*.181,y,z+.177,.042,.49,.057);
    box(teal,x,y+.29,z,.66,.113,.65);
    box(teal,x,y+.395,z,.43,.114,.43);
    box(0xf3a340,x,y+.49,z,.13,.13,.13,brass);
  }
  post('crossing',bridgeX-.79,-.51,2.09);
  post('bank',bridgeX+.79,4.77,1.95);
  post('wheel',-.72,-.02,1.01);
  for (let i=0;i<116;i++) {
    const x = -8+.137*i;
    if (Math.abs(x-bridgeX)<1.18 || (i%2 && x> -4.5 && x<1)) continue;
    const z = stream(x)+(i%2 ? -1 : 1)*(1.84+.23*Math.sin(1.33*x)+.293*Math.cos(1.8*i));
    const size = .27+.31*(.5+.5*Math.sin(i*2.4));
    pebble(i%4 ? 0x586474 : 0x83915c,x,terrain.heightAt(x,z)!-.046,z,size,.76*size,.84*size,stone,i);
    if (i%3 || Math.sin(x*2.4)<-.28) continue;
    for (let j=0;j<9;j++) {
      const h=.32+.21*Math.sin(j*2.3+x), a=i+.73*j;
      const u=x+.16*Math.sin(a), v=z+.14*Math.cos(a);
      box(j%2?0x89a947:0x47925c,u,h*.46,v,.043,h+.41,.054,0,a,j*.094);
      if (j===2) {
        box(0x8ca048,u,.26,v,.028,.84,.029);
        box(0xbe632b,u,.69,v,.065,.23,.068);
      }
    }
  }
  props.appendTo(world.scene);
  return { fixtures, blockers: [new Box3(new Vector3(-3.86,-.39,-4.07),new Vector3(.56,2.94,-.53))] };
}

export function createMill(world: PixelWorld) {
  const landscape = createPixelLandscape(world, {
    terrain: {columns: 81, rows: 81, cellSize: .35, originX: -14, originZ: -14, heights, rampThreshold: .59,
      tint: {mask: (x,z) => .51+.38*Math.cos(x*.7-z*.37)}},
    vegetation: {seed: 793, trees, density: 7.4, mask: (x,z) => {
      if (Math.abs(x-bridgeX)<1.06 && z<5.86 && z> -2.5 || z>5 && Math.abs(x-3.6+(z-5)*1.02)<1.14) return 0;
      if (x> -4 && x<3.3 && z<-.46 && z> -3.89) return 0;
      return .58+.35*Math.sin(x*2.3+z)*Math.cos(z*2.1);
    }},
    water: {level: 0, ripples: true}, weather: 'after', build: site => buildMill(world,site),
  });
  const wheel = waterwheel(world);
  const entry = Math.acos(wheelY/radius);
  let bucket = -1;
  function rewind() {
    landscape.pond!.clearContacts();
    bucket = -1;
  }
  function draw(time: number) {
    const angle = time*speed;
    wheel.rotation.z = angle - Math.PI/2 - entry;
    const next = Math.floor(angle/step);
    if (next < bucket) rewind();
    // Skip expired buffer entries on a long seek.
    for (let i=Math.max(bucket+1,next+1-PIXEL_POND_CONTACT_LIMIT); i<=next; i++) {
      landscape.pond!.contact({x:wheelX-radius*Math.sin(entry),z:wheelZ,time:i*step/speed,strength:.85});
    }
    bucket = next;
    landscape.render(time);
  }
  return { landscape, draw, rewind };
}
