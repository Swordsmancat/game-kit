import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, NearestFilter, SRGBColorSpace } from 'three';
import { random, stream, tags, width, type Site } from './scene';
import { trail } from './terrain';

const tile=48, count=12;
// Tufts, bent fronds, rushes and small umbels share an atlas. Draw from the roots up.
function herbarium() {
  const canvas=document.createElement('canvas'); canvas.width=count*tile; canvas.height=tile;
  const ctx=canvas.getContext('2d')!, rand=random(7197);
  for(let k=0;k<count;k++) {
    ctx.save(); ctx.translate(k*tile,0); ctx.beginPath(); ctx.rect(0,0,tile,tile); ctx.clip();
    function dab(x:number,y:number,color:string,w=1,h=1) {
      ctx.fillStyle=color; ctx.fillRect(Math.round(x),47-Math.round(y),w,h);
    }
    const blades=k===4?7:k===5?11:k<4?32:14;
    const greens=[['#303b30','#596633','#849543','#bac85c'],['#182e2d','#31553e','#59834d','#a4b968'],['#363828','#606437','#a7a549','#ddc976']];
    const ramp=greens[k===1||k===4||k===7?1:k===2||k===6?2:0]!;
    for(let j=0;j<blades;j++) {
      const fan=rand()*2-1, bend=fan*(k===5||k===6?9:19), root=24+fan*(k<4?13:4);
      const len=(22+rand()*22)*(1-Math.abs(fan)*.27)*(k>6?.52:1), light=rand();
      for(let step=0;step<=50;step++) {
        const t=step/50, x=root+bend*t*t+Math.sin(t*3+fan)*1.3, y=len*t*(1-(k===4?.53:.3)*Math.abs(fan)*t*t);
        const shade=Math.min(3,Math.floor(2.85*t+light));
        dab(x,y,ramp[shade]!,t<.65?2:1,2);
        if(k===4 && step%5===0 && step>=10) {
          const size=2+Math.sin(t*Math.PI)*4;
          for(const side of [-1,1]) for(let s=0;s<size;s++) {
            dab(x+s*(side+fan*.5),y+s*.75,ramp[s>size-2?Math.min(3,shade+1):shade]!,2,2);
          }
        }
        if((k===5||k===6) && j<5 && t>.7) {
          if(k===5) {
            dab(x-1,y,'#643526',3,2); dab(x+1,y,'#a96132',1,2);
            if(t>.96) dab(x,y+2,'#ffe9a2');
          } else if(step%3===0) for(const side of [-1,1]) {
            dab(x+side,y+1,'#c6954b',2,3); dab(x+side*2,y+3,'#ffe1a1',1,2);
          }
        }
      }
    }
    if(k>=7) for(let i=0;i<9;i++) {
      const fan=rand()*2-1, h=20+rand()*21-10*Math.abs(fan);
      for(let j=0;j<h;j++) {
        const x=24+fan*20*(j/h)**1.4;
        dab(x,j,ramp[j>h*.62?2:1]!,1,2);
        if(j%5===0) dab(x+(j%2===0?1:-3),j+1,ramp[2]!,3,2);
      }
      const flower=[['#9f2124','#ff5440','#ffb449'],['#deb976','#fff4c6','#ffab27'],['#664664','#cf8bc1','#ffe1ca'],['#912140','#ef4041','#ffad5b'],['#a6672a','#ffbb43','#ffe68a']][k-7]!;
      const x=24+fan*20;
      dab(x-2,h+1,flower[0]!,4,3); dab(x-2,h+2,flower[1]!,2,2); dab(x+1,h+2,flower[1]!,2,2); dab(x,h+1,flower[2]!);
    }
    ctx.restore();
  }
  const map=new CanvasTexture(canvas); map.colorSpace=SRGBColorSpace;
  map.minFilter=map.magFilter=NearestFilter; map.generateMipmaps=false; return map;
}

export function meadow(site:Site) {
  const rand=random(533), map=herbarium(); site.textures.add(map);
  const position:number[]=[], uv:number[]=[], normal:number[]=[], color:number[]=[], sway:number[]=[], indices:number[]=[];
  function plant(k:number,x:number,z:number,h:number,w:number,angle:number) {
    const y=site.height(x,z)-.035, dx=Math.cos(angle)*w*.5, dz=Math.sin(angle)*w*.5;
    const b=sway.length, luminance=.62+rand()*.55, tint=.85+rand()*.3;
    position.push(x-dx,y,z-dz, x+dx,y,z+dz, x-dx,y+h,z-dz-.12*h, x+dx,y+h,z+dz-.12*h);
    uv.push(k/count,0,(k+1)/count,0,k/count,1,(k+1)/count,1);
    for(let i=0;i<4;i++) {
      const t=i>1?1:.52;
      normal.push(-Math.sin(angle)*.43,.79,.56*Math.cos(angle));
      color.push(luminance*t*tint,luminance*t,luminance*t/tint);
      sway.push(i>1?h:0);
    }
    indices.push(b,b+1,b+2,b+2,b+1,b+3);
  }
  // Patch density is independent of species. Open out the trampled path to the lodge.
  for(let i=0;i<16900;i++) {
    const x=rand()*30-15,z=rand()*31-20;
    const bank=site.shore(x,z), path=trail(x,z);
    if(path<rand()*.28 || bank<-.08) continue;
    const thicket=Math.sin(x*2-z*.67)*Math.cos(z*1.84+x*.45)+Math.sin(z*3.66+x*1.67)*.45;
    if(thicket<-.6 && rand()<.73) continue;
    const h=(.18+rand()*.27+thicket*.105)*(z<-10?1.65:1)*Math.min(1,.52+path);
    const k=thicket>.68?4:rand()<.53?1:rand()<.3?2:0;
    plant(k,x,z,h,h*(1+rand()*.56),rand()*2.8-1.4);
    if(thicket>.18) plant(k,x,z,h,h*1.45,rand()-.5);
  }
  for(let i=0;i<130;i++) {
    const z=rand()*21-13, x=stream(z)+(rand()<.5?1:-1)*(width(z)+rand()*.49-.09);
    if(trail(x,z)<.23) continue;
    const k=rand()<.31?5:6, h=.42+rand()*.6;
    for(let j=0;j<4;j++) plant(j>1?3:k,x+rand()*.25-.13,z+rand()*.3,h*(.72+rand()*.44),h*.68,rand()*2-1);
  }
  for(let i=0;i<144;i++) {
    const x=rand()*20-10, z=rand()*19-11;
    if(site.shore(x,z)<.47 || trail(x,z)<.45) continue;
    const k=7+Math.floor(rand()*5);
    for(let j=0;j<5;j++) plant(k,x+rand()*.6,z+rand()*.55,.33+rand()*.28,.46,rand()*2-1);
  }
  const g=new BufferGeometry();
  for(const [key,data,n] of [['position',position,3],['uv',uv,2],['normal',normal,3],['color',color,3],['sway',sway,1]] as const) {
    g.setAttribute(key,new Float32BufferAttribute(data,n));
  }
  g.setIndex(indices);
  site.scene.add(new Mesh(g,site.paint({surfaceTag:tags.grass,map,doubleSided:true,wind:.125,vertexColors:true})));
}
