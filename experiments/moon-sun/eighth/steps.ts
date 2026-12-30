import type { BufferGeometry } from 'three';
import { woodlandTag, type PixelLightFixture, type PixelWorld } from '@game-kit/plugin-pixel-world';
import type { ValleyShore } from '../../../packages/plugin-pixel-world/example/valley';
import { carving, type FlagGuide, type Point, type Relief } from './carving';

const slate = [0x657689,0x4d596a,0x88808a,0x646675,0x536e76,0x7e8187];
const verdigris = 0x43877b, bronze = 0xb55b2e, gold = 0xffbf57;
const degree = Math.PI/180;

// Wet flags keep the shared stone tag so they still receive live pond reflections.
export const dialTag = {
  wet:woodlandTag.stone, basalt:7, bed:8, rim:9, rail:10, patina:11,
  hour:12, minor:13, jewel:14, leaf:15, lip:16,
} as const;
const leafFold = [.17,.65,1.78,1.05];

// Offset from the standing mark: the flooded side lies beyond the stepped lip.
function polar(r:number, degrees:number):Point {
  const a=degrees*degree;
  return [4.14+r*Math.cos(a),-.46+r*Math.sin(a)];
}
function section(a:number,b:number,inside:number,outside:number):Point[] {
  return [polar(inside,a),polar(outside,a),polar(outside,b),polar(inside,b)];
}

// Optional source paths for a single-layer study. Ranges address emitted
// vertices, so shared materials and unrelated pieces need no new draw calls.
export interface PavingGuides {
  flag: FlagGuide;
  arc(from:number,to:number,top:Relief,project:typeof polar):void;
  bind(geometry:BufferGeometry):void;
  span(start:number,end:number,part:'bed'|'inner'|'outer'|'hour'|'half'|'minor'|'flute'):void;
}
export function paveSteps(world:PixelWorld, {masonry,water,terrain}: ValleyShore, fixtures:readonly PixelLightFixture[], guides?:PavingGuides) {
  const path=carving(0,guides?.flag);
  const dial=world.detail ? carving(dialTag.basalt) : path;
  const {flag,face,plate}=dial;
  const tag=world.detail ? dialTag : undefined;
  const nearby=(x:number,z:number)=>world.detail && (x-4.14)**2+(z+.46)**2<2.67**2;
  const level=water.position.y;
  // Cut off a different corner on each flag. The two sides of the path have
  // independent joints, with darker blocks running through the centre.
  function block(x:number,z:number,w:number,d:number,angle:number,y:number,i:number) {
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const nick=.11+(i*7%5)*.061;
    const rim:Point[]=[[-.455,-.5],[.5-nick,-.5],[.5,-.5+nick*.79],[.5,.36],[.38,.49],
      [-.29,.5],[-.5,.5-nick],[-.5,-.34]];
    for (const p of rim) {
      const u=p[0]*w,v=p[1]*d;
      p[0]=x+u*cos-v*sin; p[1]=z+u*sin+v*cos;
    }
    (nearby(x,z) ? dial : path).flag(rim,y,slate[i%slate.length]!,y-level+.17);
  }
  const approach = [
    [-.62,1.96,.73,.56,-.5],[-.33,1.3,.67,.42,-.35],[.08,1.68,.71,.57,-.39],
    [.35,.98,.78,.52,-.52],[.86,1.32,.9,.53,-.56],[1.01,.53,.76,.53,-.71],
    [1.48,.82,.79,.48,-.74],[1.37,.06,.48,.55,-.74],[1.94,.3,.58,.49,-.72],
    [1.89,-.35,.72,.55,-.51],[2.33,-.08,.46,.53,-.26],[2.37,-.82,.48,.36,-.26],
    [5.79,-1.05,.72,.59,-.28],[6.45,-1.55,.82,.47,-.42],[6.51,-1.07,.64,.46,-.4],
    [7.14,-1.75,.61,.56,-.32],[7.2,-1.29,.59,.32,-.25],[7.71,-1.81,.46,.59,-.17],
    [6.44,-.68,.72,.45,-.36],[6.06,-.35,.54,.46,-.21],[5.91,.02,.47,.31,-.17],
    [2.03,1.41,.46,.25,-.73],[1.63,1.65,.64,.36,-.6],[1.33,1.98,.38,.35,-.46],
    [.55,2.26,.66,.37,-.57],[.92,2.62,.52,.48,-.4],[.39,2.86,.62,.51,-.31],
    [.78,3.27,.77,.46,-.31],[.17,3.65,.68,.4,.22],[.89,3.88,.56,.46,.19],
    [.4,4.37,.79,.42,.17],[.23,4.82,.52,.36,-.06],[-.26,3.12,.39,.34,-.29],
    [1.49,2.31,.63,.4,-.21],[1.44,3.11,.51,.35,.26],[1.82,3.48,.76,.32,.13],
  ] as const;
  approach.forEach(([x,z,w,d,a],i)=>block(x,z,w,d,a,i===20?-.21:i===19?-.086:.033+(i%4)*.009,i));

  // Fan-shaped paving on two courses. The broken front descends into the pond.
  for (let i=0;i<20;i++) {
    const a=i*18;
    if (i===2 || i===3 || i===4 || i===6) continue;
    const height = i===1 ? -.105 : i===5 ? -.263 : i===7 ? -.084 : .048+(i%3)*.009;
    const r=1.84-(i*3%5)*.048;
    const rim = [polar(.98,a+.9),polar(r-.14,a+.5),polar(r,a+2.4),polar(r-.03,a+14.2),
      polar(r-.12,a+17.3),polar(1.06,a+17.1),polar(.965,a+14.3)];
    const socket=i===0 || i===1 || i===19;
    flag(rim,height,socket ? 0x38304a : slate[(i+3)%slate.length]!,height-level+.22,!socket);
  }
  // The recessed blue-black hub absorbs the spill. Only the bevels and
  // apron collect wet highlights, keeping the lamp legible against the tread.
  const basalt=[0x26223a,0x292839,0x463e4e,0x393349,0x2a3045];
  for (let i=0;i<10;i++) {
    const a=i*36;
    const rim=[polar(.39,a+2),polar(.91,a+1),polar(.946,a+14),polar(.93,a+31),polar(.78,a+35),polar(.39,a+34)];
    flag(rim,.044+(i%3)*.008,basalt[i%basalt.length]!, .58,false);
  }
  const hub=Array.from({length:12},(_,i)=>polar(.405,i*30));
  flag(hub,.052,0x30283c,.24,false);
  for (let i=0;i<8;i++) {
    const a=i*45;
    face([polar(.055,a-22),polar(.215,a-19),polar(i%2?.31:.57,a),polar(.22,a+18)],()=>.067,
      i%2 ? verdigris : bronze, i%2 ? tag?.patina : tag?.rail ?? woodlandTag.brass);
  }
  // One inlaid rail, fractured into sections. Each has a dark bed, patinated
  // shoulder and two fine turned rims. The outer ticks point at the same centre.
  function rail(from:number,to:number,top:Relief) {
    guides?.arc(from,to,top,polar);
    const ledge:Relief=(x,z)=>top(x,z)-.037;
    const n=Math.ceil((to-from)/7.5);
    for (let i=0;i<n;i++) {
      const a=from+(to-from)*i/n,b=from+(to-from)*(i+1)/n;
      const start=dial.count;
      plate(section(a,b,1.255,1.656),ledge,.15,0x372733,tag?.bed);
      face(section(a,b,1.292,1.61),(x,z)=>top(x,z)-.029,i%7===1 ? 0x386763 : 0x6e4435,tag?.bed);
      const inner=dial.count;
      plate(section(a,b,1.228,1.314),top,.070,i%5 ? bronze : verdigris,i%5 ? tag?.rail ?? woodlandTag.brass : tag?.patina);
      const outer=dial.count;
      plate(section(a,b,1.58,1.674),top,.078,i%7 ? gold : verdigris,i%7 ? tag?.rim ?? woodlandTag.brass : tag?.patina);
      guides?.span(start,inner,'bed');
      guides?.span(inner,outer,'inner');
      guides?.span(outer,dial.count,'outer');
    }
    for (let a=Math.ceil((from+1)/7.5)*7.5;a<to-1;a+=7.5) {
      const hour=a%30===0, half=a%15===0;
      const w=hour ? 1.9 : 1;
      const start=dial.count;
      face(section(a-w,a+w,hour?1.317:half?1.387:1.471,1.577),top,hour?0xffdf83:0xf3ab50,hour ? tag?.hour : tag?.minor);
      if (hour) {
        const diamond=[polar(1.065,a),polar(1.214,a-4.2),polar(1.329,a),polar(1.214,a+4.2)];
        plate(diamond,(x,z)=>top(x,z)+.013,.048,gold,tag?.hour ?? woodlandTag.brass);
        face([polar(1.157,a),polar(1.22,a-2),polar(1.275,a),polar(1.22,a+2)],(x,z)=>top(x,z)+.024,0x266267,tag?.jewel);
      }
      guides?.span(start,dial.count,hour ? 'hour' : half ? 'half' : 'minor');
    }
  }
  rail(162,229,()=>.118);
  rail(233,280,()=>.111);
  rail(284,339,()=>.116);
  rail(344,423,(_x,z)=>.131-.49*Math.max(0,z+.04));
  rail(108,155,(_x,z)=>.105-.54*Math.max(0,z-.18));

  // Fractures, water-polished short edges and moss creeping over the joints.
  function tuft(x:number,z:number,y:number,size:number,dir:number) {
    const local=nearby(x,z);
    for (let i=0;i<9;i++) {
      const a=dir+i*2.4, c=Math.cos(a),s=Math.sin(a),r=size*(1-i*.061);
      const u=x+r*c, v=z+r*s;
      const base:Point=[x,z],tip:Point=[u,v];
      const h:Relief=(px,pz)=>y+((px-x)*c+(pz-z)*s)*(.34+.24*(i%3));
      const wing:Point=[x+r*(.39*c-.204*s),z+r*(.39*s+.204*c)];
      const left:Point=[x+r*(.56*c+.165*s),z+r*(.56*s-.165*c)];
      const tint=i%3===1?0x95bb65:i%2?0x46785d:0x395958;
      if (local) dial.face([base,left,tip,wing],h,tint,dialTag.leaf,leafFold);
      else path.face([base,left,tip,wing],h,tint);
    }
  }
  for (const [x,z,y,s] of [[2.71,-.19,.102,.37],[2.53,-.4,.046,.21],[2.91,-1.37,.088,.29],
    [3.48,-1.79,.11,.24],[4.71,-1.59,.106,.23],[5.65,-1.03,.108,.25],[5.56,-.52,.11,.15],
    [1.19,1.53,.03,.38],[.53,.61,.017,.21],[2.21,.55,.014,.28],[6.58,-.84,.035,.23],
    [3.07,.32,.035,.33],[3.57,.35,.045,.15],[4.62,.39,.045,.16],[7.28,-1.15,.034,.31]] as const) {
    tuft(x,z,y,s,x*3);
  }
  for (const [a,b,r] of [[81,90,.837],[109,135,.82],[153,165,.89],
    [185,198,1.73],[227,230,1.2],[317,331,1.17],[343,353,.89]] as const) {
    face(section(a,b,r-.034,r),()=>.071,0x82b6bd,tag?.lip);
  }
  // Shelter the lamp bases with dark chips and sage. Short triangular flutes
  // follow the pitch of each octagonal shade, widening towards the eaves.
  for (const {id,light:{x,y,z}} of fixtures) {
    if (id==='ranger' || id==='dial') continue;
    if (id.startsWith('pond-')) {
      for (let j=0;j<8;j++) {
        const a=(j+.5)*Math.PI/4, c=Math.cos(a),s=Math.sin(a);
        const cap:Relief=(u,v)=>y+.599-((u-x)*c+(v-z)*s)*.864;
        const start=path.count;
        path.face([[x+.14*c,z+.14*s],[x+.37*c+.09*s,z+.37*s-.09*c],[x+.344*c,z+.344*s],
          [x+.37*c-.09*s,z+.37*s+.09*c]],cap,j%2?0x257174:0x427874);
        guides?.span(start,path.count,'flute');
      }
    }
    for (let j=0;j<8;j++) {
      const a=j*.69+x, r=(id.startsWith('pond-') ? .43 : .21)+.09*(j%3);
      const u=x+r*Math.cos(a),v=z+r*Math.sin(a),h=terrain.heightAt(u,v)!;
      if (h<0) continue;
      if (j%3===1) tuft(u,v,h+.046,j===1 ? .29 : .20,a);
      else block(u,v,.31+.07*(j%2),.21,a,h+.051+.018*(j%3),j+2);
    }
  }
  // A few patches of flowering wood sorrel along the approach. The flowers
  // share each patch's base and split into two pale lobes over a wine shadow.
  for (const [x,z,r] of [[-.12,2.16,.36],[.79,1.92,.26],[1.35,-.27,.28],[1.9,-.85,.22],
    [1.86,3.82,.48],[2.39,3.56,.28],[1.19,4.29,.36],[.61,4.93,.27],[1.91,-1.25,.4],
    [2.94,-1.46,.34],[7.34,-1.98,.32],[9.44,-1.28,.31],[10.04,-.72,.27]] as const) {
    const h=terrain.heightAt(x,z)!;
    if (h<0) continue;
    tuft(x,z,h+.021,r*1.22,x);
    for (let i=0;i<5;i++) {
      const a=i*2.4+z, u=x+Math.cos(a)*r*.73, v=z+Math.sin(a)*r*.61;
      if (terrain.heightAt(u,v) !== h) continue;
      tuft(u,v,h+.028,r*.54,a);
      if (i===3 || r<.30) continue;
      const k=h+r*(.37+.092*(i%3));
      path.plate([[u-.052,v],[u,v-.05],[u+.058,v],[u,v+.06]],()=>k,k-h,0xe57165,0,0x614052);
      path.face([[u-.06,v-.016],[u-.03,v-.067],[u+.039,v-.061],[u+.008,v+.01]],()=>k+.024,0xffcf96);
    }
  }
  // Use the same pond receiver as the original path, including its live
  // visibility tests. Instanced structures use Three's default white vertex.
  masonry.vertexColors=true;
  const paving=path.mesh(masonry);
  guides?.bind(paving.geometry);
  world.scene.add(paving);
  if (world.detail) world.detail.add(dial.mesh(masonry));
}
