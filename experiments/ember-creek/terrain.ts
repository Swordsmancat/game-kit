import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, Mesh, PlaneGeometry, Vector3 } from 'three';
import { random, stream, tags, width, type Site } from './scene';

export function shore(x:number,z:number) {
  return Math.abs(x-stream(z))-width(z)+.12*Math.sin(3.2*z+x)+.064*Math.cos(z*6.8-x*.75);
}
function ease(t:number) { t=Math.min(1,Math.max(0,t)); return t*t*(3-2*t); }
export function height(x:number,z:number) {
  const bank=shore(x,z);
  const low=.15*Math.sin(x*.95-z*.6)+.11*Math.cos(x*1.66+z*1.04)+.036*Math.sin(x*4+z*3.3);
  const hill=ease((Math.abs(x)-4)/8)*(.9+.6*Math.cos(z*.64+x*.38)) + ease((-z-9)/14)*(.8+.64*Math.cos(x*.53+z*.46));
  const ground=bank<0 ? Math.max(-.38,bank*.62) : .3*(1-Math.exp(-bank*2.3))+ease(bank)*(low+hill);
  const level=ease(Math.min((x-1.25)/.95, 9-x, z+6,2-z));
  return ground*(1-level)+.32*level;
}
export function trail(x:number,z:number) {
  const path=1.74+.31*Math.sin(1.5*z)+2.6*ease((2.6-z)/3.5);
  return Math.min(Math.abs(x-path)-.35,Math.max(Math.abs(x-4.65)-2.28,Math.abs(z+2.9)-2.63));
}
export function terrain(site:Site) {
  const rng=random(807), dirt=new Color(0x976144), loam=new Color(0x574440), moss=new Color(0x62683c);
  const sheet=new PlaneGeometry(32,32,160,160).rotateX(-Math.PI/2);
  const extend=(d:number)=>d+Math.sign(d)*Math.max(0,Math.abs(d)-10)**2*.8;
  const p=sheet.attributes.position!, c=new Color(), colors=[];
  for(let i=0;i<p.count;i++) {
    const x=extend(p.getX(i)), z=extend(p.getZ(i)), s=shore(x,z), d=trail(x,z);
    p.setXYZ(i,x,height(x,z),z);
    const patches=.44+.15*Math.sin(4*x-3*z)+.28*Math.cos(2*z+x)+rng()*.22;
    c.copy(loam).lerp(dirt,.33+patches*.48).lerp(moss,ease(d*1.6+patches-.19)*ease(s*2));
    c.multiplyScalar(.78+rng()*.31+.13*patches-.19*ease(1-s*4));
    colors.push(c.r,c.g,c.b);
  }
  sheet.setAttribute('color',new Float32BufferAttribute(colors,3)); sheet.computeVertexNormals();
  site.scene.add(new Mesh(sheet,site.paint({vertexColors:true,grain:.95,surfaceTag:tags.ground})));
  const water=new Mesh(new PlaneGeometry(11,74).rotateX(-Math.PI/2),site.paint({water:true,surfaceTag:tags.water}));
  water.position.set(-1,0,-7); site.scene.add(water);
  const pos:number[]=[], col:number[]=[], a=new Vector3(), b=new Vector3(), v=new Vector3();
  const proto=[new IcosahedronGeometry(1,0),new IcosahedronGeometry(1,1)];
  function stone(x:number,z:number,r:number,flat:number) {
    const y=height(x,z), angle=rng()*6.28, squish=.6+rng()*.42;
    const base=new Color([0x716963,0x544b4c,0x85766a,0x575451,0x635458][Math.floor(rng()*5)]!);
    const positions=proto[r>.31?1:0]!.attributes.position!;
    for(let i=0;i<positions.count;i++) {
      v.fromBufferAttribute(positions,i);
      const k=1+.16*Math.sin(v.x*3+v.y*5+angle);
      v.multiplyScalar(r*k); v.x+=v.y*.19; v.z*=squish; v.y=Math.min(v.y,r*.72)*flat;
      pos.push(x+v.x*Math.cos(angle)+v.z*Math.sin(angle),y+v.y,z-v.x*Math.sin(angle)+v.z*Math.cos(angle));
      if(i%3===2) {
        a.fromArray(pos,pos.length-9); b.fromArray(pos,pos.length-6).sub(a); v.fromArray(pos,pos.length-3).sub(a);
        const facing=b.cross(v).normalize().y;
        c.copy(base).multiplyScalar(.72+rng()*.38+facing*.27);
        if(facing>.43 && y>.03 && r>.25 && rng()>.28) c.lerp(moss,.56+rng()*.38);
        for(let j=0;j<3;j++) col.push(c.r,c.g,c.b);
      }
    }
    if(r>.34) site.obstacles.push({x,z,r:r*.75});
  }
  for(const [x,z,r] of [[-3.85,3.2,.82],[-3.4,2.8,.48],[-4.7,2.8,.53],[-3.88,-2.2,.96],[-3.45,-1.6,.52],[2.94,4.1,.67],[3.52,4.3,.4],[-.95,-4.7,.47],[-1.92,5.1,.36],[-2.67,4.96,.73],[.65,3.5,.27],[-.77,.2,.35],[-.26,-.06,.25]] as const) stone(x,z,r,.87);
  for(let i=0;i<1430;i++) {
    const z=rng()*23-14, x=i<620 ? stream(z)+(rng()<.5?1:-1)*(width(z)+rng()*1.65-.78) : (rng()-.5)*21;
    if(trail(x,z)<0 && rng()<.84) continue;
    const r=.024+Math.pow(rng(),4)*(i<620?.237:.125);
    stone(x,z,r,.34+rng()*.75);
  }
  for(const geometry of proto) geometry.dispose();
  const rocks=new BufferGeometry();
  rocks.setAttribute('position',new Float32BufferAttribute(pos,3)); rocks.setAttribute('color',new Float32BufferAttribute(col,3));
  rocks.computeVertexNormals(); site.scene.add(new Mesh(rocks,site.paint({vertexColors:true,grain:.71,surfaceTag:tags.rock})));
}
