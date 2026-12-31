import { Rng } from '@game-kit/core';
import type { PixelWorld } from '../world';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, Vector3, type DataTexture } from 'three';
import { woodPath } from '../timber';
import { Sprays } from './sprays';

// The west bough hangs low over its own shadow. Leave sky between it and
// the narrow, rising branch at the right. Each lobe is a sampling surface only.
const lobes = [
  [-.32,3.46,-.29, 1.10,.91,.88],
  [.38,3.75,-.04, .86,.73,.66],
  [.34,4.03,-.38, .52,.39,.43],
  [-.13,3.72,.55, .72,.48,.45],
  [.71,3.32,-.87, .64,.48,.61],
  [.98,3.19,-1.39, .41,.31,.55],
  [1.21,3.26,-1.85, .24,.18,.32],
  [-.46,3.20,-1.08, .55,.40,.55],
  [-1.03,3.31,-.15, .79,.65,.75],
  [-1.49,3.21,-.20, .54,.44,.58],
  [-1.76,2.44,.32, .72,.46,.59],
  [-2.06,2.26,.48, .48,.31,.46],
  [-2.41,2.44,.21, .30,.26,.33],
  [-.49,3.07,.54, .74,.53,.60],
  [.22,3.06,.68, .70,.61,.67],
  [.98,3.24,.22, .78,.68,.74],
  [1.55,2.86,.26, .50,.48,.54],
  [1.83,2.79,.47, .34,.28,.37],
  [1.04,2.83,-.53, .74,.70,.76],
  [-.38,2.86,-.83, .98,.71,.67],
  [.86,2.68,.95, .50,.34,.48],
  [.58,2.61,1.34, .63,.32,.47],
  [.30,2.56,1.76, .46,.22,.40],
  [.09,2.63,2.04, .25,.16,.28],
  [-.22,3.27,1.09, .54,.32,.43],
  [-.56,3.31,1.43, .31,.22,.27],
] as const;

export function scatterLeaves(seed: number, emit: Sprays['add']) {
  const rng = new Rng(seed);
  const unit = () => rng.nextU32()/0x100000000;
  // Reject hidden surfaces and maintain a minimum distance across lobe seams.
  // A cell can contain multiple points, so retain all occupants in the bucket.
  const gap = .109;
  const grid = new Map<number,Vector3[]>();
  const p = new Vector3(), normal = new Vector3(), outer = new Vector3();
  function accept() {
    const key = Math.floor(p.x/gap)+128*Math.floor(p.y/gap)+16384*Math.floor(p.z/gap);
    for (let z=-1;z<=1;z++) for (let y=-1;y<=1;y++) for (let x=-1;x<=1;x++) {
      const bucket = grid.get(key+x+128*y+16384*z);
      if (bucket) for (const q of bucket) if (p.distanceToSquared(q)<gap*gap) return false;
    }
    const bucket = grid.get(key);
    if (bucket) bucket.push(p.clone());
    else grid.set(key,[p.clone()]);
    return true;
  }
  for (const lobe of lobes) {
    const [x,y,z,a,b,c] = lobe;
    const count = Math.ceil(1400*(a*b+a*c+b*c));
    for (let i=0;i<count;i++) {
      const v = unit()*2-1, r = Math.sqrt(1-v*v), angle = unit()*Math.PI*2;
      const u = r*Math.cos(angle), w = r*Math.sin(angle);
      p.set(x+u*a,y+v*b,z+w*c);
      if (lobes.some(other => other !== lobe && ((p.x-other[0])/other[3])**2 +
        ((p.y-other[1])/other[4])**2 + ((p.z-other[2])/other[5])**2 < .99)) continue;
      // Bend whole flights of leaves together. The front branch trails low,
      // the back rises in steps so they separate when seen end-on.
      const fold = Math.sin(3.6*p.x+1.6*p.z-1.1*p.y)+.54*Math.cos(6.3*p.z+3.1*p.y+p.x);
      const lip = Math.sin(5.2*p.z-2.8*p.x+p.y)+.46*Math.sin(7.2*p.x+4.2*p.z);
      p.x += .083*lip;
      p.y += .086*fold-.065*p.z;
      p.z += .11*fold;
      if (!accept()) continue;
      outer.set(p.x*.64,p.y-3.03,p.z*.66).normalize();
      normal.set(u/a,v/b,w/c).normalize().lerp(outer,.40);
      normal.x += .18*lip;
      normal.y += .14*fold;
      normal.z += .17*Math.cos(4.2*p.x-3.3*p.y+4.9*p.z);
      normal.normalize();
      const size = .30 + unit()*.19;
      emit(p.x,p.y,p.z,size,normal.x,normal.y,normal.z,(1+rng.int(3))*(rng.chance(50)?1:-1));
    }
  }
}

export function meadowTrunk() {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  const batch = {indices, vertex(x: number,y: number,z: number,nx: number,ny: number,nz: number) {
    normals.push(nx,ny,nz);
    return positions.push(x,y,z)/3-1;
  }};
  woodPath(batch, [[0,-.15,0,.46],[-.13,.38,-.02,.32],[-.10,.83,0,.27],
    [.16,1.46,.02,.23],[.12,1.9,-.02,.19],[-.21,2.55,.18,.13],[.26,3.67,.1,.055]],9,.15);
  woodPath(batch, [[.12,1.22,.03,.17],[-.42,1.65,.22,.14],[-1.17,1.79,.27,.105],
    [-1.61,2.3,.22,.065],[-2.06,2.39,.36,.021]],7,-.22);
  woodPath(batch, [[-.88,1.73,.25,.075],[-1.04,2.07,.09,.053],[-1.02,2.85,-.12,.025]],6,.19);
  woodPath(batch, [[-.98,2.22,.04,.039],[-.78,2.37,.18,.032],[-.59,2.78,.32,.018]],5,.19);
  woodPath(batch, [[.12,1.60,0,.185],[.57,1.86,-.1,.126],[.86,2.34,-.12,.09],[1.22,2.92,-.21,.05]],8,.21);
  woodPath(batch, [[.72,2.12,-.12,.084],[1.35,2.27,.12,.055],[1.6,2.65,.26,.027]],6,.13);
  woodPath(batch, [[.13,1.91,0,.128],[.46,2.13,.52,.103],[.52,2.22,1.16,.067],[.19,2.45,1.95,.023]],7,-.17);
  woodPath(batch, [[.62,2.18,-.11,.104],[.66,2.53,-.92,.075],[1.09,3.14,-1.72,.025]],6,.22);
  for (let i=0;i<5;i++) {
    const angle = i*1.26+.32, x = Math.cos(angle), z = Math.sin(angle);
    const reach = i%2 ? .72 : .88;
    woodPath(batch, [[-.09,.56+.13*z,0,.17],[.32*x,.22,.32*z,.15],[.54*x,.08,.54*z,.085],
      [x*reach-.1*z,-.1,z*reach+.1*x,.028]],6,.27);
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new Float32BufferAttribute(normals,3));
  return geometry;
}

export function meadowTree(world: PixelWorld, atlas: DataTexture, seed: number, x: number, y: number, z: number) {
  const tree = new Group();
  const sprays = new Sprays();
  scatterLeaves(seed,sprays.add.bind(sprays));
  const crown = sprays.mesh(world,atlas,true);
  const trunk = new Mesh(meadowTrunk(),world.paint({surfaceTag:3,ink:0,doubleSided:true}));
  tree.add(trunk,crown.mesh);
  // The card shader stores anchors in tree-local space.
  tree.position.set(x,y,z);
  return {tree,table:crown.table,leaves:crown.mesh};
}
