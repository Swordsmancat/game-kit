import { Vector4 } from 'three';
import type { PixelLight, PixelWorld } from '@game-kit/plugin-pixel-world';
import { stream, type Palette } from './palette';

export const pier = { offset:4.94, width:1.18, height:1.18, length:4.76 };
export const eaves = new Vector4(-8.82,-.43,1.67,1.97); // centre XZ, half extents
export const tread = (x:number) => .84+.135*Math.max(0,11-Math.max(0,Math.round(Math.abs(x)*2)-1));

export function span(world:PixelWorld, art:Palette) {
  const {box,drum,bell,hoop,pebble,limestone,brass}=art;
  const rng=stream(611), wood=0x6d352c, bronze=0xc08236, tile=0x184d56, lip=0x428477;
  const glass=world.paint({ink:.09});
  const wick=art.slabs(glass);
  const lamps: PixelLight[]=[];
  const posts: [number,number][]=[];
  const steps: Vector4[]=[];
  function lamp(x:number,y:number,z:number,s:number,base:number) {
    if (y-base>.44*s) {
      const h=y-base-.31*s;
      box(wood,x,base+h*.5,z,.18*s,h,.18*s);
      box(0x596175,x,base+.14,z,.4*s,.33,.4*s,limestone);
      drum(bronze,x,base+.32,z,.35*s,.08,.35*s,brass);
    }
    box(tile,x,y-.37*s,z,.68*s,.115*s,.68*s);
    box(bronze,x,y-.281*s,z,.53*s,.089*s,.53*s,brass);
    wick(0xffe58a,x,y,z,.454*s,.49*s,.454*s);
    wick(0xffac38,x,y+.201*s,z,.471*s,.118*s,.471*s);
    wick(0xffa228,x,y-.216*s,z,.47*s,.08*s,.47*s);
    for(const a of [-1,1]) for(const b of [-1,1]) box(wood,x+a*.224*s,y,z+b*.224*s,.041*s,.54*s,.041*s);
    box(bronze,x,y+.291*s,z,.58*s,.077*s,.58*s,brass);
    box(tile,x,y+.341*s,z,.83*s,.091*s,.83*s);
    bell(lip,x,y+.481*s,z,.84*s,.218*s,.84*s);
    bell(bronze,x,y+.642*s,z,.218*s,.19*s,.218*s,brass);
    lamps.push({x,y,z,radius:3.68*s+.57,intensity:1.32,color:0xff952c,halo:1.12*s});
  }

  const paving=world.paint({grain:.44,ink:.71,surfaceTag:limestone});
  const stone=art.slabs(paving);
  for(let i=-23;i<=23;i++) {
    const x=i*.5,h=tread(x);
    const archFloor=Math.abs(x)<4.5?.28+1.33*Math.sqrt(Math.max(0,1-(x/4.6)**2)):-.17;
    const belly=h-archFloor;
    box(0x6d6772,x,h-belly*.5-.04,0,.504,belly,3.24,limestone);
    if (Math.abs(i)<=13) steps.push(new Vector4(x-.252,archFloor-.04,x+.252,h));
    for(let j=-2;j<=2;j++) {
      const slab= rng()<.3 ? 0xc6a289 : rng()<.6?0xe3d5bc:0xd4b899;
      stone(slab,x,h-.105,.639*j,.493,.21,.631);
    }
    for(const s of [-1,1]) {
      box(0xa39998,x,h-.13,s*1.68,.491,.32,.27,limestone);
      box(0x386362,x,h-.293,s*1.704,.49,.112,.239);
      if(Math.abs(i)>=13) continue;
      box(bronze,x,h-.079,s*1.827,.49,.044,.045,brass);
      if(i%3===0) {
        const high=s<0?.83:.43;
        box(0xbab2a4,x,h+high*.38,s*1.62,.27,high,.29,limestone);
        box(tile,x,h+high*.88,s*1.62,.36,.093,.36);
        bell(bronze,x,h+high*.88+.098,s*1.62,.34,.108,.34,brass);
      }
      if(i<12) {
        const dh=tread(x+.5)-h;
        const level=s<0?.56:.231;
        box(wood,x+.25,h+level+dh*.5,s*1.62,.547,.126,.142,0,Math.atan2(dh,.5));
        if (s<0) box(0xad4c26,x+.25,h+.22+dh*.5,s*1.62,.54,.086,.096,0,Math.atan2(dh,.5));
      }
    }
  }
  for(const s of [-1,1]) {
    // Wedge-shaped ring in pale and violet blocks; inner arch stays open.
    for(let i=0;i<25;i++) {
      const a=i*Math.PI/25,b=(i+1)*Math.PI/25;
      const x1=Math.cos(a)*4.6,x2=Math.cos(b)*4.6,y1=.27+Math.sin(a)*1.33,y2=.27+Math.sin(b)*1.33;
      const angle=Math.atan2(y2-y1,x2-x1), w=Math.hypot(y2-y1,x2-x1);
      const x=(x1+x2)/2,y=(y1+y2)/2+.126;
      box(i%3===0?0xe6d6b7:0xb5a392,x,y,s*1.637,w+.014,.367,.27,limestone,angle);
      box(tile,x,y-.161,s*1.662,w+.014,.078,.227,0,angle);
      if(rng()<.31 && Math.abs(x)>1.15) {
        for(let j=0;j<7;j++) pebble(j%3?0x2c7560:0x72a54b,x+rng()*.51,y+.2-rng()*.47,s*1.816,.19,.21+rng()*.37,.15);
      }
    }
    const x=s*pier.offset;
    box(0x827684,x,pier.height*.5-.09,0,pier.width,pier.height+.18,pier.length,limestone);
    for (const k of [-1,1]) {
      box(0xc2b6a9,x,1.105,k*1.96,1.29,.175,.979,limestone);
      box(0x255861,x,.26,k*1.955,1.22,.126,.916);
      box(bronze,x,.85,k*2.377,.95,.063,.046,brass);
      if(k>0) lamp(x,1.68,k*2.053,.93,1.19);
      else lamp(s*3.2,tread(3.2)+1.98,k*1.64,.94,tread(3.2));
    }
    // Sundial motif reduced to a suspended oculus on the keystone.
    box(tile,0,1.89,s*1.83,.95,.923,.26,0,Math.PI/4);
    hoop(bronze,0,1.89,s*2,1.19,1.19,1,brass);
    hoop(0xffe492,0,1.89,s*2.04,.82,.82,.65,brass);
    wick(0xffc03e,0,1.89,s*2.078,.384,.384,.131,0,Math.PI/4);
    wick(0xffefa3,0,1.89,s*2.091,.231,.231,.156,0,Math.PI/4);
    lamps.push({x:0,y:1.89,z:s*2.097,color:0xffa336,intensity:1.72,radius:3.42,halo:1.12});
    for(let j=0;j<3;j++) {
      const xx=s*(5.14-.27*j),zz=-5.8-j*.84,hh=1.41-j*.28;
      drum(wood,xx,hh*.46,zz,.33,hh*1.12,.33);
      drum(0xc58852,xx,hh-.13,zz,.347,.124,.347);
      if (!j) lamp(xx,hh+.39,zz,.82,hh);
    }
  }
  const {x,y:z,z:w,w:d}=eaves;
  for(const a of [-1,1]) {
    for (const b of [-1,1]) {
      const xx=x+a*(w-.33), zz=z+b*(d-.29);
      posts.push([xx,zz]);
      drum(wood,xx,2.1,zz,.209,2.86,.209);
      drum(0xa99b92,xx,1.014,zz,.42,.41,.42,limestone);
      drum(bronze,xx,1.24,zz,.31,.12,.31,brass);
      box(wood,xx-a*.242,3.13,zz,.881,.139,.134,0,.74*a);
    }
    box(wood,x,3.458,z+a*1.66,3.24,.195,.22);
    box(tile,x,3.81,z+a*d*.5,3.34,.179,d*1.081,0,0,0,a*.39);
    for(let j=-7;j<=7;j++) box(j%3===0?0x236269:lip,x+j*.23,3.912,z+a*d*.5,.09,.088,d*1.09,0,0,0,a*.39);
    box(wood,x,3.404,z+a*d,3.47,.106,.196);
    box(bronze,x,3.472,z+a*d,3.52,.052,.208,brass);
  }
  box(lip,x,4.272,z,3.7,.238,.262);
  for(const a of [-1,1]) bell(bronze,x+1.72*a,4.514,z,.245,.413,.245,brass);
  lamp(x,2.814,z-1.626,.91,2.814);
  drum(wood,x,3.37,z-1.626,.079,.37,.079);
  lamp(7.33,2.652,-1.37,1.15,.84);
  posts.push([7.33,-1.37]);
  return {lamps,glass,paving,posts,steps};
}
