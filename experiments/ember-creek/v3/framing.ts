import { BufferGeometry, Color, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { random, tags, type Site } from '../scene';
import { barkMap, leafMap } from '../leaf';

// Two leaning alders at opposite lips of the ford. Branches cross the frame
// faster than the far bank. Neither the tree nor its shadow follows the lens.
export function frameCreek(site:Site,hero:Vector3,eye:Vector3){
  const rng=random(10449),tint=new Color();
  const batch=()=>({points:[] as number[],uv:[] as number[],color:[] as number[],indices:[] as number[]});
  const trunks=batch(),leaves=batch();
  function point(b:typeof trunks,x:number,y:number,z:number,u:number,v:number){
    b.points.push(x,y,z);b.uv.push(u,v);b.color.push(tint.r,tint.g,tint.b);
  }
  type Joint=[number,number,number,number];
  function limb(chain:Joint[]){
    const start=trunks.points.length/3;
    for(let i=0;i<chain.length;i++){
      const [x,y,z,r]=chain[i]!,a=chain[Math.max(0,i-1)]!,b=chain[Math.min(chain.length-1,i+1)]!;
      const turn=Math.atan2(b[0]-a[0],b[1]-a[1]);
      for(let j=0;j<=10;j++){
        const f=Math.PI*.2*j,d=Math.cos(f)*r*(1+.113*Math.cos(f*3));
        tint.setHex(j%3===1?0x86776b:0x999688);
        point(trunks,x+d*Math.cos(turn),y-d*Math.sin(turn),z+r*Math.sin(f),j*.096,.01+.43*i/(chain.length-1));
        if(i&&j){const n=start+i*11+j;trunks.indices.push(n-12,n-1,n,n-12,n,n-11);}
      }
    }
  }
  function veil(x:number,y:number,z:number,span:number){
    for(let j=0;j<11;j++){
      const cx=x+span*(rng()-.5),cy=y+rng()*.38,cz=z+rng()*.29;
      const size=.24+rng()*.48,fall=.22+.88*rng(),u=Math.floor(rng()*4)*.25;
      const a=leaves.points.length/3;
      tint.setHex(j%2?0x779679:0x487159);
      point(leaves,cx-size*.55,cy-fall,cz+.09,u,.75);
      point(leaves,cx+size*.45,cy-fall,cz+.18,u+.25,.75);
      point(leaves,cx+size*.51,cy,cz,u+.25,.999);
      point(leaves,cx-size*.49,cy,cz,u,.999);
      leaves.indices.push(a,a+1,a+2,a,a+2,a+3);
    }
  }
  for(const [x,z,s] of [[3.68,4.46,-1],[-1.98,2.51,1]] as const){
    const at=(u:number,v:number,d:number,r:number):Joint=>[x+s*u,v,z+d,r];
    limb([at(0,-.42,0,.42),at(.03,.47,0,.27),at(-.13,1.33,.05,.213),at(-.19,2.3,0,.177),at(.03,3.24,.02,.15),at(.52,5.71,.26,.061)]);
    limb([at(-.16,1.8,.03,.12),at(.14,2.3,.09,.092),at(.74,2.61,.25,.078),at(1.49,2.75,.34,.044),at(2,3.17,.38,.012)]);
    limb([at(.74,2.61,.25,.053),at(.8,2.94,.28,.035),at(1.14,3.6,.45,.012)]);
    veil(x+.34*s,2.49,z,.71);veil(x+1.22*s,2.86,z+.21,.84);
    site.obstacles.push({x,z,r:.27});
  }
  for(const b of [trunks,leaves]){
    const tree=b===trunks,g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(b.points,3));
    g.setAttribute('color',new Float32BufferAttribute(b.color,3));
    g.setAttribute('uv',new Float32BufferAttribute(b.uv,2));g.setIndex(b.indices);g.computeVertexNormals();
    const mat=site.paint({map:tree?barkMap(site):leafMap(site),surfaceTag:tree?tags.bark:tags.leaves,
      doubleSided:true,vertexColors:true,alphaTest:.5,wind:tree?0:.096});
    mat.uniforms.hero={value:hero};mat.uniforms.eye={value:eye};
    mat.fragmentShader='uniform vec3 hero,eye;\n'+mat.fragmentShader.replace('vec3 c = surfaceColor;',`
      if(!solarPass && cameraPosition.y>0.){
        vec3 axis=hero+vec3(0.,.69,0.)-eye;
        vec3 d=restPoint-eye;
        float t=dot(d,axis)/dot(axis,axis);
        float margin=length(d-axis*t)-.09-.55*t;
        if(length(d)<.8 || (t>0. && t<.99 && margin<hash(floor(restPoint*15.))*.16))discard;
      }
      vec3 c = surfaceColor;`);
    site.scene.add(new Mesh(g,mat));
  }
}
