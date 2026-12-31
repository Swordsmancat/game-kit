import { woodlandTag, type PixelPlanting } from '@game-kit/plugin-pixel-world';
import type { Color } from 'three';

type Crown = NonNullable<PixelPlanting['crown']>;
type Leaves = Pick<Parameters<Crown>[0], 'vertex' | 'indices' | 'tag' | 'vertexCount'>;

// Unequal lobes along a bowed branch. The two deeper cuts are also the
// points where the underside shows through between overlapping sprays.
const lobes = [1,.98,.87,.72,.96,1.03,.96,.81,.9,.95,.83,.76,.94,1,.86,.71,.94,1.04,.97,.82,.64,.88,.97,1] as const;
const fringe = [0,1,3,5,6,8,9,11,13,15,16,17,19,21,22,23] as const;

/** One continuous envelope per bough. Both the broad leaf banks and the
 * curled sprays inherit the same normal field, even across a cut in the rim. */
export function bough(batch: Leaves, palette: readonly Color[], tagged: boolean,
  x: number, y: number, z: number, angle: number, length: number, width: number, height: number, tone: number) {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  const sway = .165*y, bank = .28*Math.sin(angle*3+x+z);
  const base = batch.vertex(x,y-height*.49,z,0,-1,0,palette[0]!,sway-.09);
  const top = batch.vertex(x-.19*length*dx,y+height,z-.19*length*dz,-.1*dx,1,-.1*dz,palette[tone+2]!,sway+.04);
  const first = base+2;
  for (let i=0; i<lobes.length; i++) {
    const a = i*Math.PI/12, c = Math.cos(a), s = Math.sin(a);
    const nx = dx*c-dz*s, nz = dz*c+dx*s;
    const r = lobes[i]! + .056*Math.sin(3*a+angle);
    const u = length*(c+.17*s), v = width*s;
    const ox = dx*u-dz*v, oz = dz*u+dx*v;
    const bow = bank*s-.27*c, drop = bow+.49-.58*r+.19*Math.sin(5*a+x);
    const k = batch.vertex(x+ox*r*.89,y+height*drop,z+oz*r*.89,nx,-.39+bow,nz,palette[Math.max(0,tone-1)]!,sway+.11);
    batch.vertex(x+ox*r*.94,y+height*(.21+bow+.25*(1-r)),z+oz*r*.94,
      nx,.33+bow,nz,palette[tone]!,sway+.09);
    const shoulder = .46+.24*r;
    batch.vertex(x+ox*shoulder,y+height*(.72+bow*.63+.12*Math.cos(3*a)),z+oz*shoulder,
      nx*.61+.12*dx,1+bow*.37,nz*.61+.12*dz,palette[tone+1]!,sway+.06);
    const j = i===lobes.length-1 ? first : k+3;
    batch.indices.push(base,k,j, k,k+1,j, j,k+1,j+1, k+1,k+2,j+1, j+1,k+2,j+2, top,j+2,k+2);
  }
  if (tagged) batch.tag(base);

  // Fold a short cluster of leaves across the contour. Tips share the
  // parent's bend at the join and have more freedom at the trailing edge.
  const start = batch.vertexCount;
  for (let i=0; i<fringe.length; i++) {
    const index = fringe[i]!, a = index*Math.PI/12, c = Math.cos(a), s = Math.sin(a);
    const nx = dx*c-dz*s, nz = dz*c+dx*s, bow = bank*s-.27*c;
    const ridge = i%4===1;
    const radius = ridge ? .41 : .77*lobes[index]!;
    const u = length*(c+.17*s)*radius, v = width*s*radius;
    const px = x+dx*u-dz*v, pz = z+dz*u+dx*v, py = y+height*((ridge ? .81 : .18+.13*Math.sin(5*a+x))+bow*radius);
    const span = (.118+.32*width)*(.95+.17*Math.sin(angle+7*i));
    const fall = ridge ? .32 : .88+.31*Math.cos(5*i+angle);
    const fold = batch.vertex(px,py,pz,nx*.6,1,nz*.6,palette[tone+1]!,sway+.06);
    for (let j=0; j<=12; j++) {
      const side = (j-6)*.15;
      const tip = j%2 ? .94+.16*Math.sin(i+11*j) : .78;
      const run = tip-.49*side*side;
      const h = .27+.17*side-fall*run*run;
      const t = batch.vertex(px+span*(nx*run-nz*side),py+span*h,pz+span*(nz*run+nx*side),
        nx-.19*nz*side,(ridge ? 1.57 : .83)+bow-fall*run,nz+.19*nx*side,
        palette[tone+(ridge ? 2 : 1)]!,sway+.09+.23*run);
      if (j) batch.indices.push(fold,t,t-1);
    }
  }
  if (tagged) batch.tag(start,tone===2 ? woodlandTag.tip : woodlandTag.leaf);
}

export const riverCrown: Crown = (batch,rng,site,palette,fx,fy,fz) => {
  const random = () => rng.nextU32()/0x100000000;
  const tall = rng.chance(38), hand = rng.chance(50) ? 1 : -1;
  const axis = random()*Math.PI*2;
  function leaves(x: number, y: number, z: number, a: number, l: number, w: number, h: number, tone: number) {
    bough(batch,palette,site.color===undefined,x,y,z,a,l,w,h,tone);
  }
  // One long low limb, a shorter counterweight and a high back shoulder.
  // Stagger forks in height and leave the fourth quadrant open to the sky.
  for (let i=0; i<3; i++) {
    const a = axis+hand*(i*2.08+random()*.47);
    const dx = Math.cos(a), dz = Math.sin(a);
    const r = (i===0 ? 1.26 : .83)+.18*random()-(tall ? .24 : 0);
    const y = 2.27+.32*i+.28*random()+(tall ? .19 : 0);
    const ux = dx*r*.64+dz*.16*hand, uz = dz*r*.64-dx*.16*hand;
    const h = y-.4-.17*random();
    batch.limb(fx,fy,fz,.118,ux,h,uz,.078);
    batch.limb(ux,h,uz,.079,dx*r,y,dz*r,.032);
    leaves(dx*r,y,dz*r,a,.77,.69+.18*random(),.49+.08*i,1);
    if (i===2) continue;
    const tx = dx*r*.86-dz*.61*hand, tz = dz*r*.86+dx*.61*hand;
    batch.limb(ux,h,uz,.061,tx,y-.19,tz,.028);
    leaves(tx,y-.19,tz,a+hand*.95,.52,.48,.32,0);
  }
  const y = (tall ? 3.67 : 3.33)+random()*.24;
  const a = axis+hand*1.2, x = Math.cos(a)*.44, z = Math.sin(a)*.44;
  batch.limb(0,2.74,0,.1,x,y,z,.046);
  leaves(0,2.97,0,axis+Math.PI,.99,.92,.64,1);
  const tx = -.71*Math.cos(a), tz = -.71*Math.sin(a);
  batch.limb(0,2.64,0,.085,tx,y-.28,tz,.038);
  leaves(tx,y-.28,tz,a+2.91,.79,.82,.55,2);
  leaves(x,y,z,a,tall ? .77 : .96,tall ? .76 : .99,tall ? .81 : .63,2);
};
