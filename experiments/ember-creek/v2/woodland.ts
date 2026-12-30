import { BufferGeometry, Color, DataTexture, Float32BufferAttribute, Mesh, NearestFilter, SRGBColorSpace, Vector3 } from 'three';
import { random, tags, type Site } from '../scene';

const point = (x:number,y:number,z:number) => new Vector3(x,y,z);
const up = point(0,1,0), east = point(1,0,0), tau = 2*Math.PI;
type Joint = [center:Vector3, radius:number];

// Keep the narrow cut edges, ridges in the moss and folds in the litter distinct.
class Faces {
  private positions:number[] = [];
  private colors:number[] = [];
  private indices:number[] = [];
  private uv:number[] = [];
  private tint = new Color();

  face(a:Vector3,b:Vector3,c:Vector3,d:Vector3|null,hex:number,u=0,v=0,du=0,dv=0) {
    const i=this.positions.length/3;
    this.positions.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
    this.indices.push(i,i+1,i+2);
    this.tint.setHex(hex);
    for(let k=0;k<(d?4:3);k++) this.colors.push(this.tint.r,this.tint.g,this.tint.b);
    if(d) {
      this.positions.push(d.x,d.y,d.z);
      this.indices.push(i,i+2,i+3);
      if(du) this.uv.push(u,v,u+du,v,u+du,v+dv,u,v+dv);
    }
  }

  add(site:Site,surfaceTag:number,map?:DataTexture) {
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(this.positions,3));
    g.setAttribute('color',new Float32BufferAttribute(this.colors,3));
    if(map) {
      g.setAttribute('uv',new Float32BufferAttribute(this.uv,2));
      site.textures.add(map);
    }
    g.setIndex(this.indices);
    g.computeVertexNormals();
    site.scene.add(new Mesh(g,site.paint({surfaceTag,vertexColors:true,doubleSided:true,
      grain:map ? .16 : .23,ink:surfaceTag===tags.leaves ? .24 : .43,...(map && {map})})));
  }
}

// The log unwraps to about 52 texels/metre. Exposed inner bark under lifted
// scales, then scalloped rosettes of pale lichen where several cracks meet.
function oldBark() {
  const rand=random(64322), data=new Uint8Array(128*160*4);
  const roll=(n:number)=>Math.floor(rand()*n);
  function dot(x:number,y:number,c:number) {
    const i=((x&127)+128*((y+160)%160))*4;
    data[i]=c>>16; data[i+1]=c>>8; data[i+2]=c; data[i+3]=255;
  }
  for(let y=0;y<160;y++) for(let x=0;x<128;x++) dot(x,y,0x634638);
  const scales=[0x634744,0x82543c,0x715046,0x76523f,0x906447];
  for(let i=0;i<390;i++) {
    let x=roll(128);
    const y=roll(160), len=9+roll(36), w=3+roll(6), shade=scales[roll(5)]!;
    for(let j=0;j<len;j++) {
      if(!roll(5)) x+=roll(2)*2-1;
      const span=Math.ceil(w*Math.min(1,(j+1)/6,(len-j)/9));
      for(let k=0;k<span;k++) dot(x+k,y+j,k===0?0x402f30:k===1 && j<len*.42?0xb48259:shade);
    }
  }
  for(let i=0;i<36;i++) {
    const x=roll(128),y=roll(160);
    for(let j=0;j<14;j++) {
      const cx=x+roll(11)-5, cy=y+roll(19)-9, r=1+roll(3);
      for(let b=-r;b<=r;b++) for(let a=-r;a<=r;a++) {
        const q=a*a+b*b;
        if(q<=r*r) dot(cx+a,cy+b,q<r*r*.7?0x62714c:b<0?0x474e39:0x9fa577);
      }
    }
  }
  const map=new DataTexture(data,128,160);
  map.minFilter=map.magFilter=NearestFilter;
  map.colorSpace=SRGBColorSpace;
  map.needsUpdate=true;
  return map;
}

export function woodland(site:Site):void {
  const rand=random(385111), rind=new Faces(), wood=new Faces(), green=new Faces();
  const ground=(x:number,z:number,lift=0)=>point(x,site.height(x,z)+lift,z);
  const pick=(palette:readonly number[])=>palette[Math.floor(rand()*palette.length)]!;

  // Eccentric growth rings. Break two radial seams all the way through the
  // pale sapwood, and leave fibres jutting out along just part of the rim.
  function cut(center:Vector3,axis:Vector3,edge:Vector3[],broken:boolean) {
    const n=edge.length, heart=center.clone().lerp(edge[3]!, .135).addScaledVector(axis,broken?-.063:-.012);
    let outer=edge;
    for(const [radius,tint] of [[.88,0x4d3431],[.76,0xca9560],[.71,0x83523a],[.53,0xab7149],
      [.48,0x764439],[.3,0xb57d50],[.23,0x855038],[.08,0xac7345]] as const) {
      const inner=edge.map(p=>heart.clone().lerp(p,radius*(.986+rand()*.028)));
      for(let i=0;i<n;i++) {
        const j=(i+1)%n;
        const crack=i===2 && radius>.25 || i===n-5 && radius>.5;
        if(crack) {
          const a=outer[i]!.clone().lerp(outer[j]!,.19+rand()*.18);
          const b=inner[i]!.clone().lerp(inner[j]!,.12+rand()*.1);
          wood.face(outer[i]!,a,b,inner[i]!,0x49302a);
          wood.face(a,outer[j]!,inner[j]!,b,tint);
        } else wood.face(outer[i]!,outer[j]!,inner[j]!,inner[i]!,tint);
      }
      outer=inner;
    }
    for(let i=0;i<n;i++) {
      const j=(i+1)%n, a=edge[i]!, b=edge[j]!;
      wood.face(outer[i]!,outer[j]!,heart,null,0x613a30);
      if(!broken || (i>5 && i<n-3 && i!==10)) continue;
      const base=a.clone().lerp(heart,.23+rand()*.32);
      const tip=a.clone().lerp(b,rand()).addScaledVector(axis,.044+rand()*.19);
      wood.face(a,b,tip,null,0x684336);
      wood.face(b,base,tip,null,0xd69f62);
      wood.face(base,a,tip,null,0x945c3b);
    }
  }

  // Each fork carries its grain across the bend. The zero angle follows the
  // upper spine, so moss and shelves can be seated on the actual bark surface.
  function limb(joints:Joint[],n=6,end?:'log'|'stump') {
    const long=end==='log', wrap=Math.min(1,joints[0]![1]*2.5), u=rand()*(1-wrap);
    const rings:Vector3[][]=[];
    const axis=new Vector3(), across=new Vector3(), top=new Vector3();
    let v=long?0:rand()*.042;
    for(let k=0;k<joints.length;k++) {
      const [p,r]=joints[k]!, prev=joints[Math.max(0,k-1)]![0], next=joints[Math.min(k+1,joints.length-1)]![0];
      axis.subVectors(next,prev).normalize();
      if(!k) top.copy(Math.abs(axis.y)>.95?east:up);
      across.crossVectors(axis,top).normalize(); top.crossVectors(across,axis);
      const ring:Vector3[]=[], dv=prev.distanceTo(p)/3.24;
      for(let i=0;i<n;i++) {
        const a=tau*i/n, radius=r*(1+.048*Math.sin(5*a+k*.57)+.054*Math.sin(3*a));
        const q=p.clone().addScaledVector(top,radius*Math.cos(a)).addScaledVector(across,radius*Math.sin(a));
        if(long && (!k || k===joints.length-1)) q.addScaledVector(axis,rand()*.123-.061);
        ring.push(q);
      }
      if(k) {
        const before=rings[k-1]!;
        for(let i=0;i<n;i++) {
          const j=(i+1)%n;
          rind.face(before[i]!,before[j]!,ring[j]!,ring[i]!,i%4===1?0xdacbc3:0xfff3dd,u+wrap*i/n,v,wrap/n,dv);
        }
      } else if(long) cut(p,axis.clone().negate(),ring.slice().reverse(),true);
      rings.push(ring); v+=dv;
      if(k===joints.length-1 && end) cut(p,axis,ring,long);
      else if(k===joints.length-1 && r>.018) {
        for(let i=0;i<n;i++) wood.face(p,ring[i]!,ring[(i+1)%n]!,null,0xb58554);
      }
    }
    return rings;
  }

  // Moss grows in cushions with broken margins. The dark skirt embeds into the
  // substrate and the crests carry small, irregular groups of lighter shoots.
  function cushion(p:Vector3,r:number) {
    const crown=p.clone().addScaledVector(up,r*.54), tint=pick([0x638142,0x798d41,0x63743c,0x53693b]);
    let last:Vector3|undefined, base:Vector3|undefined;
    for(let i=0;i<=8;i++) {
      const a=tau*i/8, dx=Math.cos(a)*r, dz=Math.sin(a)*r*.87;
      const rim=point(p.x+dx*.77,p.y+r*(.21+.12*Math.sin(3*a)),p.z+dz*.77);
      const foot=point(p.x+dx,p.y-r*.56,p.z+dz);
      if(last && base) {
        green.face(crown,rim,last,null,i%3===0?0x91a04b:tint);
        green.face(last,rim,foot,base,0x415534);
        if(rand()<.54) {
          const tip=rim.clone().addScaledVector(up,(.28+rand()*.38)*r);
          green.face(last.clone().lerp(rim,.5),rim,tip,null,0x9bab52);
        }
      }
      last=rim; base=foot;
    }
  }

  function fern(root:Vector3,size:number) {
    const phase=rand()*tau;
    for(let i=0;i<7;i++) {
      const a=phase+i*2.4, dir=point(Math.cos(a),0,Math.sin(a)), side=point(-dir.z,0,dir.x);
      const reach=size*(.49+rand()*.52), rise=size*(1.12+rand()*.51);
      let prev=root;
      for(let j=1;j<=8;j++) {
        const t=j/8, p=root.clone().addScaledVector(dir,reach*t).addScaledVector(up,rise*t*(1-t*.83));
        green.face(prev,prev.clone().addScaledVector(side,.015),p.clone().addScaledVector(side,.012),p,0x8b9946);
        if(j>1) for(const s of [-1,1]) {
          const len=size*(.04+.17*Math.sin(Math.PI*t)), base=prev.clone().lerp(p,s>0?.16:.4);
          const mid=base.clone().addScaledVector(side,len*s*.57).addScaledVector(up,.034);
          const tip=mid.clone().addScaledVector(side,len*s*.43).addScaledVector(dir,len*.86);
          if(s>0) green.face(base,mid,tip,p,j<4?0x416738:0x789a45);
          else green.face(base,p,tip,mid,j<4?0x416738:0x8fa64b);
        }
        prev=p;
      }
    }
  }

  // Brackets grow in overlapping fans. Their oyster-coloured lips separate
  // the warm caps from the dark gills even when the camera is near the water.
  function shelf(p:Vector3,r:number,angle:number) {
    const dir=point(Math.cos(angle),0,Math.sin(angle)), side=point(-dir.z,0,dir.x);
    const top=p.clone().addScaledVector(up,.31*r), bottom=p.clone().addScaledVector(up,-.36*r);
    let old:Vector3[]|undefined;
    for(let i=0;i<=10;i++) {
      const a=(i/10-.5)*3.52, scale=r*(.92+rand()*.14);
      const rim=p.clone().addScaledVector(dir,scale*Math.cos(a)*.86).addScaledVector(side,scale*Math.sin(a));
      rim.y+=r*(.056*Math.sin(i*2.3)-.08);
      const row=[top,top.clone().lerp(rim,.62).addScaledVector(up,r*.11),rim,rim.clone().addScaledVector(up,-r*.15),bottom];
      if(old) {
        wood.face(top,row[1]!,old[1]!,null,0x8a4930);
        wood.face(row[1]!,row[2]!,old[2]!,old[1]!,0xb96c39);
        wood.face(row[2]!,row[3]!,old[3]!,old[2]!,0xe9bd7a);
        wood.face(bottom,old[3]!,row[3]!,null,0x956141);
      }
      old=row;
    }
  }

  // A short trailing beard on the log, longer heart-leaved runners on the arms.
  function pendant(p:Vector3,len:number,ivy=false) {
    const count=ivy?10:5, phase=rand()*tau, w=ivy?.019:.026;
    let prev=p;
    for(let i=1;i<=count;i++) {
      const t=i/count, s=i%2===0?1:-1;
      const q=point(p.x+len*t*.124*Math.sin(phase+t*5),p.y-t*len,p.z+.07*Math.sin(t*2));
      green.face(prev,prev.clone().addScaledVector(east,w),q.clone().addScaledVector(east,w*(1-.72*t)),q,0x526032);
      if(ivy) {
        const size=(.185+rand()*.09)*(1-.51*t), tip=point(q.x+size*s*.88,q.y-size*.83,q.z+.05);
        const mid=point(q.x+size*s*.48,q.y-size*.25,q.z+.08);
        const lobe=point(q.x+size*s*.87,q.y+size*.11,q.z+.027);
        const heel=point(q.x-size*s*.13,q.y-size*.64,q.z+.02);
        green.face(q,lobe,tip,mid,0x789244);
        green.face(q,mid,tip,heel,0x486b3a);
      } else {
        green.face(prev,q,point(q.x+.043*s,q.y-.044,q.z+.018),null,i<3?0x66773b:0x90964d);
      }
      prev=q;
    }
  }

  // Fallen trunk just downstream of the large left-bank stones. The near break
  // faces the viewer, with a shelf colony on the shoulder rather than the cut.
  const log:Joint[]=[ [ground(-5.12,4.57,.26),.39], [ground(-4.53,4.98,.31),.382],
    [ground(-3.9,5.38,.35),.36], [ground(-3.26,5.88,.29),.342], [ground(-2.68,6.24,.265),.325] ];
  const shell=limb(log,22,'log');
  function onLog(t:number,i:number) {
    const k=Math.floor(t);
    return shell[k]![i]!.clone().lerp(shell[k+1]![i]!,t-k);
  }
  for(let i=0;i<28;i++) {
    const t=.13+i*.133;
    if(t>2.14 && t<2.56) continue;
    cushion(onLog(t,i%5===0?21:Math.floor(rand()*3)),.095+rand()*.115);
  }
  for(const [t,i,size] of [[1.19,4,.177],[1.47,5,.128],[1.76,4,.098],[2.92,5,.145],[3.18,4,.09]] as const) {
    shelf(onLog(t,i).addScaledVector(up,-.021),size,2.18);
  }
  for(const t of [.31,.38,.46,1.96,2.02,2.13,3.37,3.46]) pendant(onLog(t,4),.143+rand()*.235);
  fern(onLog(.74,0),.48); fern(onLog(2.77,21),.365);
  const stub=onLog(1.94,21);
  limb([[stub.clone().addScaledVector(up,-.12),.115],[stub,.093],
    [point(stub.x-.22,stub.y+.23,stub.z-.09),.052],[point(stub.x-.28,stub.y+.38,stub.z-.11),.033]],8);
  for(const [p,r] of log) site.obstacles.push({x:p.x,z:p.z,r});

  // A lower, flatter silhouette opposite the log. A few roots curl back on
  // themselves while the longest one dives beneath the adjacent boulder.
  const sx=4.36,sz=3.44, stump=ground(sx,sz,.674);
  limb([[ground(sx,sz,-.12),.474],[ground(sx+.036,sz,.22),.347],[stump,.309]],19,'stump');
  site.obstacles.push({x:sx,z:sz,r:.36});
  for(const a of [.3,1.27,2.48,3.12,4.24,5.53]) {
    const root=(t:number,h:number)=>ground(sx+t*Math.cos(a+t*.29),sz+t*Math.sin(a+t*.29),h);
    limb([[root(.2,.4),.137],[root(.4,.119),.131],[root(.79,.04),.078],[root(1.09,-.085),.016]]);
    cushion(root(.34,.237),.137);
  }
  fern(ground(sx+.24,sz+.21,.21),.52);
  shelf(ground(sx-.21,sz+.187,.445),.137,2.38);
  shelf(ground(sx-.27,sz+.094,.357),.089,2.85);

  // V1's near oaks have substantial buttresses. Continue selected toes beyond
  // the trunk and add two low, forked boughs at the outside of the camera arc.
  for(const [x,z,s] of [[-6.34,4.36,1],[7.82,2.84,-1]] as const) {
    if(!site.obstacles.some(o=>o.x===x && o.z===z)) continue;
    const y=site.height(x,z), at=(dx:number,dy:number,dz:number)=>point(x+s*dx,y+dy,z+dz);
    const elbow=at(1.09,2.96,.14), bow=at(1.86,3.02,.28), tip=at(2.51,3.41,.14);
    limb([[at(0,2.23,0),.198],[at(.6,2.71,.12),.173],[elbow,.126],[bow,.093],[tip,.041],
      [at(2.79,3.46,.22),.009]],8);
    limb([[bow,.054],[at(2.08,3.32,.34),.035],[at(2.07,3.61,.43),.012]]);
    limb([[elbow,.077],[at(1.45,3.07,-.37),.052],[at(1.76,3.36,-.48),.012]]);
    for(const f of [.03,.17,.35,.81,.93]) {
      const p=elbow.clone().lerp(bow,f);
      cushion(p.clone().addScaledVector(up,.083),.124);
      pendant(p,.55+rand()*.93,true);
    }
    pendant(tip,.34+rand()*.27,true);
  }
  if(site.obstacles.some(o=>o.x===-5.49 && o.z===.7)) {
    const knee=ground(-4.17,.09,.127), toe=ground(-3.47,.36,.033);
    limb([[ground(-5.25,.63,.62),.278],[ground(-4.64,.32,.247),.213],[knee,.153],
      [ground(-3.87,.11,.102),.119],[toe,.081],[ground(-2.96,.24,-.082),.024]],8);
    limb([[knee,.107],[ground(-3.82,-.28,.083),.078],[ground(-3.75,-.68,-.096),.021]]);
    limb([[toe,.069],[ground(-3.23,.76,.045),.053],[ground(-2.77,.99,-.04),.014]]);
    fern(ground(-4.08,.03,.184),.54);
  }

  // terrain.ts clips the large stones to .72 of their radius before flattening
  // by .87. Embed the rhizomes just below that crown, leaving the faces exposed.
  for(const [x,z,r,s] of [[-3.85,3.2,.82,.46],[-3.88,-2.2,.96,.53],[2.94,4.1,.67,.38],[-2.67,4.96,.73,.315]] as const) {
    const root=ground(x,z,.568*r);
    fern(root,s);
    for(let i=0;i<5;i++) {
      const p=root.clone().addScaledVector(east,(i-2)*r*.109);
      p.z+=(rand()-.5)*r*.29;
      cushion(p,.105+rand()*.066);
    }
  }

  // Small clusters with tilted caps, tucked into the lee of the wood.
  function mushroom(x:number,z:number,h:number) {
    const foot=ground(x,z,-.025), cap=ground(x+(rand()-.5)*h*.54,z,h), r=h*(.33+rand()*.2);
    const tint=pick([0xab4f2e,0xc06534,0x9e4529,0xc37c3d]);
    const rim=(a:number)=>point(cap.x+r*Math.cos(a),cap.y+r*(.17*Math.cos(a)-.18),cap.z+r*Math.sin(a));
    const crown=cap.clone().addScaledVector(up,.61*r);
    const stem=(p:Vector3,a:number)=>point(p.x+r*.185*Math.cos(a),p.y,p.z+r*.185*Math.sin(a));
    for(let i=0;i<7;i++) {
      const a=i*tau/7,b=(i+1)*tau/7, l=rim(a),k=rim(b);
      const c=l.clone().lerp(crown,.4).addScaledVector(up,r*.22), d=k.clone().lerp(crown,.4).addScaledVector(up,r*.22);
      wood.face(stem(foot,b),stem(foot,a),stem(cap,a),stem(cap,b),0xd0ad79);
      wood.face(cap,l,k,null,0x976341);
      wood.face(l,c,d,k,tint);
      wood.face(c,crown,d,null,0xd78a44);
    }
  }
  for(const [x,z,h] of [[-3.63,6.08,.238],[-3.88,.62,.255],[3.91,3.58,.26],[5.08,.72,.179]] as const) {
    mushroom(x,z,h); mushroom(x-.139,z+.086,h*.73); mushroom(x+.121,z+.124,h*.54);
  }

  // Dry twigs, split chips by the chopping block and curling drifts caught on
  // the outer margins of the path. Keep the middle of the walk bare.
  for(const [x,z,dx,dz] of [[-3.36,2.21,.83,-.48],[3.23,3.37,.77,-.2],[4.53,.63,.89,-.25],[-4.36,4.04,.73,.29]] as const) {
    const joint=ground(x+dx*.47,z+dz*.44,.046);
    limb([[ground(x,z,.018),.049],[joint,.034],[ground(x+dx*.74,z+dz*.55,.058),.023],[ground(x+dx,z+dz,.022),.008]],5);
    limb([[joint,.025],[ground(joint.x+.069,joint.z+.18,.064),.017],[ground(joint.x+.22,joint.z+.262,.097),.006]],4);
  }
  const dry=[0xb7803a,0x985437,0xcf9246,0x985e39,0xb96932,0x807137];
  for(const [x,z,span,count,chips] of [[2.8,.41,.46,9,false],[4.81,.37,.68,14,false],[2.98,2.94,.48,11,false],
    [2.41,3.52,.47,7,false],[-3.1,1.98,.69,13,false],[-3.35,4.14,.51,8,false],[-3.33,6.44,.49,14,false],
    [6.06,-1.31,.56,18,true],[5.55,-2.08,.28,8,true],[3.9,3.21,.28,6,true]] as const) {
    for(let i=0;i<count;i++) {
      const a=rand()*tau, reach=span*(.14+rand()*.86), u=x+Math.cos(a)*reach,v=z+Math.sin(a)*reach*.74;
      if(site.shore(u,v)<.13 || u>.2 && u<2.4 && v<2.55) continue;
      const b=rand()*tau, len=.096+rand()*.137, w=len*(chips ? .153 : .28), curl=.019+rand()*.044;
      const at=(t:number,s:number,h:number)=>ground(u+Math.cos(b)*len*t-Math.sin(b)*w*s,
        v+Math.sin(b)*len*t+Math.cos(b)*w*s,h);
      const stem=at(-.54,0,.014), mid=at(.06,0,.009), tip=at(.55,.1,curl), color=chips?0xae7749:pick(dry);
      for(const side of [-1,1]) {
        const base=at(-.22,side,.023), edge=at(.21,.76*side,.022+curl*.54);
        if(side===1) {
          wood.face(stem,base,edge,mid,color);
          wood.face(mid,edge,tip,null,chips?0xd9a461:color);
        } else {
          wood.face(stem,mid,edge,base,chips?0x744735:0x945734);
          wood.face(mid,tip,edge,null,chips?0xd9a461:color);
        }
      }
    }
  }
  rind.add(site,tags.bark,oldBark());
  wood.add(site,tags.bark);
  green.add(site,tags.leaves);
}
