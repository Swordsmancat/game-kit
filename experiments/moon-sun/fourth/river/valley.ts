import { createPixelCrownCutout, createPixelGrove, createPixelTerrain, type PixelGroveTree, type PixelWorld } from '@game-kit/plugin-pixel-world';
import { stream, type Palette } from './palette';

const bank = (s:number, z:number) => 6.63 + Math.min(1,Math.max(0,(Math.abs(z)-2)/2)) *
  (.68*Math.cos(z*1.24+s)+.39*Math.sin(z*.79-2*s)-.5);

export function valley(world:PixelWorld, art:Palette) {
  const {box,pebble,drum,bell}=art;
  const rng=stream(4145), n=89;
  const heights=Float32Array.from({length:n*n},(_,i)=>{
    const x=(i%n-44)*.5, z=(Math.floor(i/n)-44)*.5;
    const d=Math.abs(x)-bank(Math.sign(x),z);
    if (d<0 && Math.abs(z)<12+Math.sin(x)) return -.65;
    if (Math.abs(z)>11.8+Math.sin(x) || Math.abs(x)>13+Math.cos(z)) return 1.41+.44*Math.cos(x+z*.73);
    if (Math.abs(z)<2.35) return .73;
    return .71+.21*Math.sin(.84*x-.83*z)+.13*Math.cos(z+x);
  });
  const terrain=createPixelTerrain({columns:n,rows:n,heights,originX:-22,originZ:-22,cellSize:.5,
    topColor:(_x,z,h)=> h<0?0x205c61:Math.abs(z)<1.5?0xc6a563:undefined,
    cliffColor:(_x,_z,h)=>h<0?0x325570:0x887c78},world.paint);
  const sight=createPixelCrownCutout(world,terrain);
  const trees: PixelGroveTree[]=[
    {x:-7.42,z:-3.62,scale:1.25,color:0xc94e29}, {x:-9.5,z:3.45,scale:.88},
    {x:8.2,z:-3.67,scale:1.53,color:0xe56730},{x:6.89,z:-5.49,scale:.83},
    {x:8.75,z:5.31,scale:.69,color:0xcf532e},{x:-8.59,z:5.5,scale:.78},
  ];
  for (const s of [-1,1]) {
    for (let i=-5;i<6;i++) {
      const z=i*2.15+rng()-.5;
      const near=z>0;
      trees.push({x:s*(11.54+rng()*1.2),z,scale:(near ? .54 : 1)+rng()*.41},
        {x:s*(16+rng()*2.6),z,scale:(near ? .79 : 1.55)+rng()*.54});
      trees.push({x:z,z:s*((s>0 ? 18 : 13.45)+rng()*1.3),scale:(s>0 ? .65 : 1.32)+rng()*.56});
      if (Math.abs(i)>2) trees.push({x:s*((near ? 9.3 : 7.53)+rng()*2.2),z,scale:(near ? .55 : 1.04)+rng()*.38});
    }
  }
  const grove=createPixelGrove({trees,seed:126,density:8.8,
    heightAt:(x,z)=>{const y=terrain.heightAt(x,z); return y && y>0? y:undefined;},
    bounds:{minX:-15,maxX:15,minZ:-15,maxZ:15},
    mask:(x,z)=>Math.abs(z)<1.75?0:.61+.28*Math.cos(z*.89+x*2.66),
  },world.paint,sight.planting);
  world.scene.add(terrain.mesh,grove);

  function lotus(x:number,z:number,r:number,bloom:boolean) {
    const jade=rng()<.5?0x4c9e69:0x87b94d;
    drum(jade,x,.037,z,r,.047,.86*r,0,0,rng()*6);
    drum(0xabc157,x+r*.13,.068,z-r*.15,r*.36,.014,r*.25);
    if (!bloom) return;
    for(let j=0;j<6;j++) {
      const a=j*Math.PI/3;
      pebble(j%2===0?0xff7d84:0xffd1c3,x+.095*Math.sin(a),.16,z+.095*Math.cos(a),.105,.19,.18,0,0,a,.81);
    }
    bell(0xffc837,x,.21,z,.109,.15,.109);
  }
  for (const s of [-1,1]) {
    for (let i=0;i<88;i++) {
      const z=rng()*22-11;
      if (Math.abs(z)<2.08) continue;
      const x=s*(bank(s,z)-rng()*.65), r=.37+rng()**2*1.13;
      pebble(rng()>.52?0x4b746c:0x756579,x,.015,z,r,.65*r,1.31*r,0,.35*rng(),rng()*6);
      if (r>.7) pebble(0x739e49,x,r*.22,z,r*.88,.33*r,r);
      if (rng()<.49) {
        const h=.5+rng()*.87;
        for (let j=0;j<10;j++) {
          const a=j*2.4, k=.43+rng()*.56;
          box(j%3===0?0xb4c949:0x459764,x+.31*Math.sin(a),h*k*.43,z+.32*Math.cos(a),.075,h*k,.069,0,0,a,.11+rng()*.65);
        }
        drum(0x9f9935,x,h*.5,z,.044,h,.044);
        drum(0xb5642d,x,h,z,.094,.32,.094);
      }
    }
    for (let i=0;i<13;i++) {
      const z=(i%2===0?1:-1)*(3.49+rng()*6.96), x=s*(2.96+rng()*1.51);
      for(let j=0;j<6;j++) lotus(x+.64*Math.sin(j*2.4),z+.55*Math.cos(j*2.4),.34+rng()*.4,j===1);
    }
  }
  return {sight, terrain, trees};
}
