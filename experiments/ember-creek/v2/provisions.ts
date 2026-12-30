import { BufferGeometry, Color, Float32BufferAttribute, Mesh } from 'three';
import { tags, type Camp, type Site } from '../scene';

// One lathed batch. Recess the mouth so the lip, twine and dark interior
// still separate at the higher walking angle.
export function provisions(site:Site,wall:Camp['wall']){
  const pos:number[]=[],colors:number[]=[],indices:number[]=[];
  const color=new Color();
  function jar(x:number,z:number,h:number,glaze:number,band:number){
    const y=site.height(x,z),sides=12;
    site.obstacles.push({x,z,r:h*.34});
    const rings=[
      [-.025,.23,0x49352b],[.06,.27,0x614335],[.36,.39,glaze],[.55,.396,glaze],
      [.58,.397,band],[.62,.393,glaze],[.71,.36,band],[.76,.33,glaze],
      [.82,.25,glaze],[.84,.19,0x674431],[.88,.21,0xd79b52],[.9,.19,0x71452a],
      [.925,.218,0xd59851],[.95,.18,0x54372b],[.96,.226,glaze],[1,.22,band],
      [1,.15,band],[.86,.15,0x422832],[.84,0,0x261c23],
    ] as const;
    for(let j=1;j<rings.length;j++){
      for(let i=0;i<sides;i++){
        const base=pos.length/3;
        const zig=j===6&&i%2===1;
        color.setHex(zig?0xc07843:rings[j]![2]).multiplyScalar(.94+.08*Math.cos(7*i+j*.58));
        for(let k=0;k<4;k++){
          const [v,r]=rings[k<2?j-1:j]!;
          const theta=(i+k%2)*(2*Math.PI/sides);
          pos.push(x+h*r*Math.cos(theta),y+h*v,z+h*r*Math.sin(theta));
          colors.push(color.r,color.g,color.b);
        }
        indices.push(base,base+2,base+1,base+1,base+2,base+3);
      }
    }
  }
  // Unequal plank heights put T-junctions along the board edges. A continuous
  // inner face catches subpixel gaps in both the view and the shadow map.
  color.setHex(0x573d35);
  for(const side of [-1,1])for(const level of [0,1]){
    pos.push(wall.x+side*wall.halfWidth,wall.y+level*(wall.height-.04),wall.z-.025);
    colors.push(color.r,color.g,color.b);
  }
  indices.push(0,1,2,2,1,3);
  jar(3.95,-4.11,.65,0x357374,0xe7ac5e);
  jar(4.33,-4.07,.38,0x9e4735,0xf9c37e);
  jar(5.32,-2.14,.32,0x324955,0x76bcab);
  const shape=new BufferGeometry();
  shape.setAttribute('position',new Float32BufferAttribute(pos,3));
  shape.setAttribute('color',new Float32BufferAttribute(colors,3));
  shape.setIndex(indices);shape.computeVertexNormals();
  site.scene.add(new Mesh(shape,site.paint({surfaceTag:tags.timber,vertexColors:true,grain:.22,doubleSided:true})));
}
