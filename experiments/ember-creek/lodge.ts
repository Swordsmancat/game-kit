import { BufferGeometry, Color, DataTexture, Float32BufferAttribute, Mesh, NearestFilter, SRGBColorSpace, Vector3 } from 'three';
import { random, tags, type Camp, type Site } from './scene.js';

const p = (x:number,y:number,z:number) => new Vector3(x,y,z);
const up = p(0,1,0), east = p(1,0,0);
const turn = 2*Math.PI;

// One batch per surface. Separate faces keep the facets on the hewn edges.
class Faces {
  private positions:number[] = [];
  private indices:number[] = [];
  private colors:number[] = [];
  private uv:number[] = [];
  private color = new Color();

  face(a:Vector3,b:Vector3,c:Vector3,d:Vector3|null,hex:number,u=0,v=0,du=1,dv=1) {
    const i = this.positions.length/3;
    this.positions.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
    this.indices.push(i,i+1,i+2);
    this.color.setHex(hex);
    for (let k=0;k<(d?4:3);k++) this.colors.push(this.color.r,this.color.g,this.color.b);
    this.uv.push(u,v,u+du,v,u+du,v+dv);
    if (d) {
      this.positions.push(d.x,d.y,d.z);
      this.indices.push(i,i+2,i+3);
      this.uv.push(u,v+dv);
    }
  }

  add(site:Site, surfaceTag:number, grain:number, map?:DataTexture) {
    const shape = new BufferGeometry();
    shape.setAttribute('position',new Float32BufferAttribute(this.positions,3));
    shape.setAttribute('color',new Float32BufferAttribute(this.colors,3));
    if (map) {
      site.textures.add(map);
      shape.setAttribute('uv',new Float32BufferAttribute(this.uv,2));
    }
    shape.setIndex(this.indices);
    shape.computeVertexNormals();
    site.scene.add(new Mesh(shape,site.paint({ surfaceTag, vertexColors:true, grain, doubleSided:true,
      ...(map && {map}), ...(surfaceTag===tags.lantern && {emissive:1, ink:.2}) })));
  }
}

function pixels(width:number,height:number,draw:(x:number,y:number)=>number) {
  const rgba = new Uint8Array(width*height*4);
  for (let y=0,i=0;y<height;y++) for (let x=0;x<width;x++) {
    const c = draw(x,y);
    rgba[i++]=c>>16; rgba[i++]=c>>8; rgba[i++]=c; rgba[i++]=255;
  }
  const map = new DataTexture(rgba,width,height);
  map.colorSpace=SRGBColorSpace;
  map.minFilter=map.magFilter=NearestFilter;
  map.needsUpdate=true;
  return map;
}

// Long broken marks run down the fibres. Roof bundles end in a band of cut stalks.
function fibres(straw:boolean) {
  const rand = random(straw?248:757);
  const h = straw?28:96;
  const field = new Uint8Array(128*h).fill(222);
  for (let i=0;i<(straw?300:640);i++) {
    let x = Math.floor(126*rand());
    const y = Math.floor(h*rand()), length = 3+Math.floor(rand()*(straw?10:22));
    const value = rand()<.5?245+rand()*10:163+rand()*35;
    for (let k=0;k<length && y+k<h;k++) {
      if (!straw && k===8) x++;
      field[x+128*(y+k)] = value;
    }
  }
  return pixels(128,h,(x,y)=>{
    let n=field[x+y*128]!;
    if (straw) {
      if (y<6+(x%3)) n-=35;
      else if (y===20 || y===19 && x%4) n=Math.min(n+21,255);
      else if (y>20) n-=28+(x%5<2?22:0);
    }
    return (n<<16)|(n<<8)|(n-(straw?13:4));
  });
}

function weaving() {
  return pixels(26,30,(x,y)=>{
    const a=Math.min(x,25-x), b=Math.min(y,29-y);
    const diamond=Math.abs(x-12.5)+Math.abs(y-14.5);
    if (b===3 || b===6 || a===1 || (b===4 && x%4<2)) return 0xffc66e;
    if (b<2 || a===0 || b===5) return 0x68394a;
    if (diamond===8 || diamond===3 || (diamond<7 && (a===12 || b===14))) return 0xffdc92;
    if (diamond<8) return 0x426467;
    return x%6===1 ? 0xc54f3b : 0xdd6342;
  });
}

export function lodge(site:Site):Camp {
  const rand=random(7816);
  const pick = (colors:readonly number[])=>colors[Math.floor(colors.length*rand())]!;
  const timber=new Faces(), straw=new Faces(), plain=new Faces(), cloth=new Faces();
  const metal=new Faces(), glass=new Faces(), herbs=new Faces(), rocks=new Faces(), bark=new Faces();
  const walnut=0x986242, chestnut=0xb97949, rope=0xe3ac60, bronze=0xbc7839, gold=0xf6bb5d, iron=0x55423d;
  const boards=[0xb67b52,0x9f684a,0xc88855,0xb4754a,0xa16745];
  const reeds=[0xc07e44,0xe2ac5b,0xd09149,0xcb9049,0xe5ac60,0xd79a4d,0xb88048];
  const wall={x:4.65,y:.32,z:-4.58,halfWidth:1.81,height:1.74};
  const cover={front:-2.62,ridge:-3.6,peak:3.22,slope:.79,halfDepth:1.42,halfWidth:2.33};
  const {front,ridge}=cover;
  const obstacle=(x:number,z:number,r:number)=>site.obstacles.push({x,z,r});

  // A tapered shaft. Limiting the sweep makes the two split faces of firewood.
  function pole(batch:Faces,a:Vector3,b:Vector3,r:number,color:number,top=r,n=7,end=color,sweep=turn) {
    const axis = b.clone().sub(a);
    const length = axis.length();
    axis.divideScalar(length);
    const u = new Vector3().crossVectors(Math.abs(axis.y)>.96?east:up,axis).normalize();
    const v = new Vector3().crossVectors(axis,u);
    const span=Math.min(.115,sweep*r/n/3.2), rise=Math.min(1,length/2.4);
    let lo=a.clone().addScaledVector(u,r), hi=b.clone().addScaledVector(u,top);
    const u0=rand()*(1-n*span),v0=rand()*(1-rise);
    if (sweep<turn) plain.face(a,lo,hi,b,0xdfa966);
    for (let i=0;i<n;i++) {
      const angle=sweep*(i+1)/n;
      const radial=u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle));
      const l=a.clone().addScaledVector(radial,r), h=b.clone().addScaledVector(radial,top);
      batch.face(lo,l,h,hi,color,u0+i*span,v0,span,rise);
      const cut=batch===timber?plain:batch;
      cut.face(a,l,lo,null,end);
      cut.face(b,hi,h,null,end);
      lo=l; hi=h;
    }
    if (sweep<turn) plain.face(a,b,hi,lo,0xf1bf78);
  }
  function binding(center:Vector3,axis:Vector3,r:number,count=3) {
    for (let j=0;j<count;j++) {
      const a=center.clone().addScaledVector(axis,(j-(count-1)*.5)*.039);
      pole(plain,a,a.clone().addScaledVector(axis,.033),r,j%2?0xc28549:rope,r+.004,9);
    }
  }
  function endGrain(at:Vector3,axis:Vector3,r:number) {
    let a=at;
    for (const [size,color] of [[.85,0xf4be79],[.57,0xb97544],[.39,0xe8a75e]] as const) {
      const b=a.clone().addScaledVector(axis,.004);
      pole(plain,a,b,r*size,color,r*size,9);
      a=b;
    }
  }

  // Continuous rear screen. The stepped upper edge leaves the gable open.
  for (let i=0;i<15;i++) {
    const step=wall.halfWidth*2/15, x=wall.x-wall.halfWidth+i*step;
    const y=wall.y+wall.height-.036+rand()*.072, z=wall.z+.053+rand()*.016;
    const x1=x+step, z1=wall.z-.053, tint=pick(boards), u=rand()*.89;
    timber.face(p(x,wall.y,z),p(x1,wall.y,z),p(x1,y,z),p(x,y,z),tint,u,0,.08,.76);
    timber.face(p(x,wall.y,z1),p(x1,wall.y,z1),p(x1,y,z1),p(x,y,z1),tint,u,0,.08,.76);
    plain.face(p(x,y,z),p(x1,y,z),p(x1,y,z1),p(x,y,z1),0xd39354);
    plain.face(p(x,wall.y,z1),p(x,wall.y,z),p(x,y,z),p(x,y,z1),0x714536);
    plain.face(p(x,wall.y,z+.002),p(x+.019,wall.y,z+.002),p(x+.019,y,z+.002),p(x,y,z+.002),0x754634);
  }
  for (const y of [.47,1.78]) pole(timber,p(2.76,y,-4.48),p(6.56,y,-4.48),.072,walnut);
  for (const z of [front,wall.z]) {
    pole(timber,p(2.48,2.17,z),p(6.82,2.17,z),.117,walnut,.105,9,0xdf9c5f);
    for (const side of [-1,1]) {
      const x=wall.x+side*wall.halfWidth;
      pole(timber,p(x,.26,z),p(x,2.32,z),.144,chestnut,.112,9);
      pole(timber,p(x,1.61,z),p(x-side*.59,2.19,z),.075,walnut,.089);
      binding(p(x,1.95,z),up,.136,4);
      binding(p(x,.57,z),up,.157,2);
      binding(p(x-side*.46,2.17,z),east,.134);
      pole(plain,p(x-.12,1.87,z+.08),p(x+.12,2.05,z+.09),.024,rope);
      obstacle(x,z,.15);
    }
  }
  for (const x of [2.59,4.65,6.71]) {
    pole(timber,p(x,2.07,-4.97),p(x,2.07,-2.23),.095,walnut,.105,8,0xdea669);
    pole(timber,p(x,2.06,ridge),p(x,3.25,ridge),.073,chestnut);
    for (const s of [-1,1]) {
      pole(timber,p(x,2.09,ridge+s*1.38),p(x,3.27,ridge-s*.07),.09,chestnut);
    }
  }

  // Four overlapping courses of thatch. The bound ridge lifts slightly at both ends.
  const roof=(x:number,d:number,s:number,h:number)=>p(x,cover.peak+.021*(x-wall.x)**2-cover.slope*d+h,ridge+s*d);
  for (const s of [-1,1]) {
    for (let i=0;i<8;i++) {
      const a=2.4+i*.5625,b=a+.5625;
      straw.face(roof(a,0,s,0),roof(b,0,s,0),roof(b,1.29,s,0),roof(a,1.29,s,0),0x855335,0,0,.17,.8);
    }
    for (let row=0;row<4;row++) {
      let x=2.31+rand()*.08;
      while (x<6.94) {
        const w=Math.min(7.01-x,.21+rand()*.18), u=rand()*.86;
        const start=.337*row-.037, end=.337*(row+1)+rand()*.075;
        const tint=pick(reeds), lift=.113+rand()*.042;
        let d=end, h=lift;
        for (let k=0;k<4;k++) {
          const a=x+w*k/4,b=a+w/4;
          const d1=end+rand()*.067-.035,h1=lift+(k<2?.022:0)+rand()*.02;
          const l=roof(a,d,s,h),r=roof(b,d1,s,h1);
          straw.face(roof(a,start,s,.029),roof(b,start,s,.029),r,l,tint,u+k*w/12,0,w/12,.74);
          straw.face(l,r,roof(b,d1+.034,s,.008),roof(a,d+.034,s,.008),tint,u+k*w/12,.74,w/12,.26);
          if (k===0) straw.face(roof(a,start,s,0),l,roof(a,d+.034,s,0),null,0xa66a38,u,0,.023,1);
          if (k===3) straw.face(roof(b,start,s,0),r,roof(b,d1+.034,s,0),null,0xa66a38,u,0,.023,1);
          if (row===3 && rand()<.55) {
            straw.face(l,r,roof(b-.022,d1+.085,s,-.043),roof(a+.012,d+.058,s,-.031),tint,u,.6,.024,.4);
          }
          d=d1; h=h1;
        }
        x+=w;
      }
    }
  }
  for (let i=0;i<7;i++) {
    const x=2.27+i*.68;
    const a=roof(x,0,1,.039), b=roof(x+.68,0,1,.039);
    pole(timber,a,b,.136,0xd19448,.141,10,0xedb25c);
    binding(a.clone().lerp(b,.5),east,.154,2);
  }
  for (const x of [2.61,6.69]) {
    for (const s of [-1,1]) {
      pole(timber,p(x+s*.036,2.79,ridge+s*.69),p(x+s*.036,3.63,ridge-s*.31),.066,walnut,.049,7,0xf1bd7a);
    }
    binding(p(x,3.38,ridge),east,.173);
  }

  // Tied dye-cloth and sage bundles hang from a bowed line across the right bay.
  function line(x:number) { return p(x,2.15-.23*(1-((x-5.52)/.94)**2),-2.465); }
  for (const x of [4.58,6.46]) pole(timber,p(x,2.15,front),p(x,2.15,-2.431),.036,chestnut,.041,6,rope);
  for (let i=0;i<10;i++) pole(plain,line(4.58+i*.188),line(4.58+(i+1)*.188),.019,rope);
  function fold(i:number,f:number) {
    const q=line(5.54+.061*i);
    q.z+=.027*Math.cos(i*1.6)+.043*f;
    q.y-=f*(.68+.08*Math.sin(i*Math.PI/10));
    return q;
  }
  for (let i=0;i<10;i++) {
    cloth.face(fold(i,0),fold(i+1,0),fold(i+1,1),fold(i,1),0xffffff,i/10,0,.1,1);
    if (i%2===0) {
      const tip=fold(i,1);
      pole(plain,tip,tip.clone().add(p(-.016,-.085,.015)),.014,rope,.027,5);
    }
  }
  for (const x of [4.78,5.03,5.29]) {
    const knot=line(x).add(p(0,-.108-rand()*.08,0));
    pole(plain,line(x),knot,.017,rope);
    for (let j=0;j<8;j++) {
      const angle=turn*j/8;
      const tip=knot.clone().add(p(.092*Math.cos(angle),-.19-rand()*.19,.079*Math.sin(angle)));
      const mid=knot.clone().lerp(tip,.62);
      const green=pick([0x839346,0xbdab50,0x648049,0x95a955]);
      pole(herbs,knot,mid,.012,green,.043,4);
      pole(herbs,mid,tip,.043,green,.008,4);
      if (j%3===1) pole(herbs,tip,tip.clone().add(p(0,-.069,0)),.037,x>5.1?0xe18142:0xe4bb66,.014,5);
    }
    binding(knot,up,.045,2);
  }

  // Pierced brass lantern. Only the glass goes into the emissive channel.
  const lamp=p(2.52,1.67,-2.245);
  const at=(dy:number)=>p(lamp.x,lamp.y+dy,lamp.z);
  pole(timber,p(2.85,2.13,front),at(.48),.056,walnut,.045);
  pole(metal,at(.24),at(.49),.02,bronze);
  pole(glass,at(-.16),at(.085),.099,0x92fff1,.145,8);
  pole(glass,at(.085),at(.153),.145,0x63ead8,.104,8);
  for (const [y,r,h,r1,c] of [[-.257,.025,.074,.107,bronze],[-.19,.136,.04,.128,gold],
    [.136,.184,.033,.188,iron],[.168,.186,.094,.055,bronze],[.259,.067,.04,.049,gold]] as const) {
    pole(metal,at(y),at(y+h),r,c,r1,8);
  }
  for (let i=0;i<5;i++) {
    const angle=turn*(i+.14)/5, dir=p(Math.cos(angle),0,Math.sin(angle));
    pole(metal,at(-.177).addScaledVector(dir,.113),at(.148).addScaledVector(dir,.164),.016,bronze,.019,5);
  }

  // Split billets and chopping block sit to one side of the entrance.
  for (let row=0;row<3;row++) for (let j=0;j<4-row;j++) {
    const split=row===2;
    const x=5.52+j*.217+row*.109,y=split ? .706 : .422+.178*row,z=-2.49+rand()*.12;
    const cut=p(x,y,z);
    pole(timber,p(x+.058,y,-3.22),cut,.116,pick(boards),.112,8,0xf3b974,split?Math.PI:turn);
    if (!split) endGrain(cut,p(0,0,1),.109);
  }
  for (const x of [5.63,6.08]) obstacle(x,-2.82,.394);
  const block=p(5.99,.76,-1.79);
  pole(timber,p(block.x,.27,block.z),block,.313,0x825034,.252,11,0xd89354);
  endGrain(block,up,.267);
  obstacle(block.x,block.z,.302);
  const axe=p(5.98,.94,-1.8), grip=p(6.53,1.41,-1.84);
  pole(timber,p(5.9,.87,-1.8),grip,.043,0xe5934d,.051);
  binding(grip.clone().lerp(axe,.15),grip.clone().sub(axe).normalize(),.057,4);
  for (const s of [-1,1]) {
    const z=axe.z+s*.053;
    metal.face(p(5.79,.79,z),p(6.02,.84,z),p(6.089,1.027,z),p(5.96,1.079,z),0x58626a);
    metal.face(p(5.79,.79,z),p(6.02,.84,z),p(6.047,.752,axe.z),p(5.758,.732,axe.z),0xd5d9ce);
  }
  for (const [x,y,x1,y1] of [[5.79,.79,5.96,1.079],[5.96,1.079,6.089,1.027],[6.089,1.027,6.02,.84]] as const) {
    metal.face(p(x,y,axe.z-.053),p(x,y,axe.z+.053),p(x1,y1,axe.z+.053),p(x1,y1,axe.z-.053),0x849498);
  }
  pole(metal,p(5.93,.884,-1.8),p(6.034,1.044,-1.8),.084,0x596069,.085,6);

  // The short rail turns away from the path, with room to walk round its end.
  let previous:Vector3|undefined;
  for (const [x,z,h] of [[6.91,-2.18,.87],[7.28,-1.21,.75],[7.91,-.52,.82]] as const) {
    const base=p(x,site.height(x,z),z);
    pole(timber,base.clone().add(p(0,-.098,0)),base.clone().add(p(.04,h,0)),.107,walnut,.084,7,0xdba169);
    binding(base.clone().add(p(.03,.598,0)),up,.107,2);
    obstacle(x,z,.112);
    if (previous) {
      for (const y of [.26,.58]) pole(timber,previous.clone().addScaledVector(up,y),base.clone().addScaledVector(up,y-.048),.063,chestnut,.049);
      for (const t of [.33,.66]) obstacle(previous.x+(x-previous.x)*t,previous.z+(z-previous.z)*t,.088);
    }
    previous=base;
  }

  // Slate and river cobbles ring a shallow bed of ash and crossed charred logs.
  const fire=p(4.45,.32,-1.3);
  obstacle(fire.x,fire.z,.612);
  pole(rocks,fire,fire.clone().addScaledVector(up,.031),.52,0x564139,.478,13);
  for (let i=0;i<12;i++) {
    const angle=turn*i/12, r=.497+rand()*.04;
    const foot=fire.clone().add(p(Math.cos(angle)*r,-.026,Math.sin(angle)*r));
    const size=.122+rand()*.045,h=.144+rand()*.077;
    const waist=foot.clone().add(p(.018,h*.69,-.005));
    const color=pick([0x716465,0x8d7e77,0xab9788,0x887875,0x8b8583]);
    pole(rocks,foot,waist,size*.84,color,size,6);
    pole(rocks,waist,foot.clone().add(p(-.023,h,.024)),size,color,size*.62,6);
  }
  for (let i=0;i<5;i++) {
    const a=turn*i/5,x=Math.cos(a),z=Math.sin(a);
    const tip=fire.clone().add(p(x*.41,.083,z*.41));
    pole(bark,tip,fire.clone().add(p(-x*.156,.183+.023*i,-z*.156)),.078,0x493332,.067,7,0x2e2529);
    pole(bark,tip.clone().add(p(-.107*x,.042,-.107*z)),tip.clone().add(p(-.24*x,.085,-.24*z)),.08,0xa4482b,.074,7);
  }
  timber.add(site,tags.timber,.16,fibres(false));
  straw.add(site,tags.roof,.22,fibres(true));
  plain.add(site,tags.timber,.14);
  cloth.add(site,tags.timber,.07,weaving());
  metal.add(site,tags.metal,.09);
  glass.add(site,tags.lantern,0);
  herbs.add(site,tags.leaves,.13);
  rocks.add(site,tags.rock,.28);
  bark.add(site,tags.bark,.26);
  return { wall, roof:cover, lamp, flame:fire.addScaledVector(up,.312) };
}
