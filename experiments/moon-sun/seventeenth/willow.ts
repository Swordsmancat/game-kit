import { BufferAttribute, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3,
  type BufferGeometry } from 'three';
import { role } from '../twelfth/roles';
import { foliage, painted, type Pond } from './study';

// A brush is attached to a rest point of a real branch. Round the centre once,
// then evaluate all of its overlapping lobes on the same native grid.
const vertex=/* glsl */ `
in vec4 knot, cut, pose, link;
uniform float phase, amplitude, ppm;
flat out vec4 brush, basis;
flat out vec3 origin, stem;
out vec2 offset;
vec3 moveKnot(vec4 anchor) {
  vec3 p=anchor.xyz;
  float gust=dot(p.xz,vec2(.86,.63))-phase*2.3;
  float bend=anchor.w*amplitude*(.32+.60*sin(gust)+.24*sin(gust*1.9+p.y+phase));
  return p+vec3(bend,0.,bend*.38);
}
void main() {
  vec3 p=moveKnot(knot);
  vec4 centre=projectionMatrix*viewMatrix*vec4(p,1.);
  vec2 pixel=vec2(projectionMatrix[0][0],projectionMatrix[1][1])/ppm;
  centre.xy=(floor(centre.xy/pixel)+.5)*pixel;
  vec2 radius=max(vec2(1.),floor(cut.xy*ppm+.5));
  vec3 axis=mat3(viewMatrix)*vec3(pose.x,0.,pose.y);
  float slope=-.16*axis.x;
  vec2 size=ceil(radius*1.36+abs(slope)*radius.yx+1.);
  stem=vec3(0.);
  if(cut.w<0.) {
    vec3 tip=moveKnot(link);
    vec4 q=projectionMatrix*viewMatrix*vec4(tip,1.);
    stem.xy=floor(q.xy/pixel)+.5-centre.xy/pixel;
    stem.z=(mat3(viewMatrix)*(tip-p)).z*ppm;
    size=ceil(abs(stem.xy)*.5+radius.x+1.);
  }
  offset=position.xy*size+.5*stem.xy;
  gl_Position=centre+vec4(offset*pixel,0.,0.);
  brush=vec4(radius,cut.zw);
  basis=vec4(pose.xy,slope,pose.z);
  origin=p;
}`;

const fragment=/* glsl */ `
flat in vec4 brush, basis;
flat in vec3 origin, stem;
in vec2 offset;
uniform vec4 focusFoot[4];
uniform vec3 focusTip[4];
uniform int focusCount;
uniform float depthSpan,ppm;
uniform vec3 leaves[6];
layout(location=0) out vec4 pigment;
layout(location=1) out vec4 axis;
layout(location=2) out vec4 id;
float distanceTo(vec3 p,vec3 a,vec3 b) {
  vec3 v=b-a,d=p-a;
  d-=v*clamp(dot(d.xy,v.xy)/max(.0001,dot(v.xy,v.xy)),0.,1.);
  return d.z>.14 ? length(d.xy) : 100.;
}
bool oval(vec2 p,vec2 c,vec2 r) {
  vec2 q=(p-c)/r;
  return dot(q,q)<=1.;
}
void main() {
  vec2 p=floor(offset+.5);
  bool pendant=brush.w<0.;
  float seed=brush.z;
  float tier=abs(brush.w);
  float height=0.;
  if(pendant) {
    // Project both ends of the same stem. Even at grazing angles every
    // folded pair has a spine that reaches the next pair's first pixel.
    float t=clamp(dot(p,stem.xy)/max(1.,dot(stem.xy,stem.xy)),0.,1.);
    vec2 delta=p-stem.xy*t;
    float u=dot(delta,vec2(-stem.y,stem.x))/max(1.,length(stem.xy));
    bool spine=dot(delta,delta)<=.78;
    // A long, folded lance droops away from the stem. The shorter blade
    // breaks off earlier, leaving a notch before the next pair.
    float across=(seed>.5 ? -u:u)/brush.x;
    float longLeaf=min(3.7*t,1.27*(1.-t));
    float shortLeaf=min(3.1*(t-.08),1.52*(.59+.18*seed-t));
    bool blade=abs(across-.43*t)<.60*longLeaf;
    bool spur=abs(across+.73*t)<.61*shortLeaf;
    if(!spine && !blade && !spur) discard;
    tier+=spur || (blade && across>.31 && t<.52) ? .83 : -.18;
    height=stem.z*t;
  } else {
    p.y-=basis.z*p.x;
    p/=brush.xy;
    if(seed>.5) p.x=-p.x;
    // A shaded skirt, asymmetric scallops, two overlapping sun plates and
    // broken pairs of highlights. The rim belongs to the clump, not each dab.
    float s=fract(seed*7.13);
    bool core=oval(p,vec2(0.,-.04),vec2(.92,.89));
    bool left=oval(p,vec2(-.64,.03),vec2(.49,.51+.14*s));
    bool right=oval(p,vec2(.63,-.09),vec2(.46,.50));
    bool base=oval(p,vec2(.35,-.53),vec2(.48,.40+.12*seed)) || oval(p,vec2(-.4,-.55),vec2(.41,.37));
    bool ridge=oval(p,vec2(-.28,.43),vec2(.51,.57)) || oval(p,vec2(.32,.48),vec2(.45,.42+.12*s));
    bool lip=oval(p,vec2(-.81,.36),vec2(.28,.26)) || oval(p,vec2(.76,.31),vec2(.24,.30));
    if(!(core||left||right||base||ridge||lip)) discard;
    bool face=oval(p,vec2(-.4,.38),vec2(.62,.56)) || oval(p,vec2(.28,.49),vec2(.58,.60)) ||
      oval(p,vec2(.72,.06),vec2(.35,.30)) || oval(p,vec2(-.12,.09),vec2(.45,.42));
    tier+=face ? .58 : (p.y<-.4 ? -.86 : -.37);
    if(brush.x>=7. && tier>1.9) {
      bool streak=oval(p,vec2(.04-.26*s,.69),vec2(.24,.105)) || oval(p,vec2(.29-.23*s,.63),vec2(.13,.082));
      if(streak || (lip && p.y>.35 && seed<.53)) tier+=.93;
    }
    height=brush.x*(.26+.24*max(0.,1.-dot(p,p)));
  }
  vec3 local=vec3(offset,height)/ppm;
  for(int i=0;i<focusCount;i++) {
    vec4 foot=focusFoot[i];
    vec3 delta=mat3(viewMatrix)*(origin-foot.xyz)+local;
    vec3 up=viewMatrix[1].xyz;
    float d=distanceTo(delta,.12*up,1.53*up)-.72;
    if(foot.w>.5) d=min(d,distanceTo(delta,.79*up,mat3(viewMatrix)*(focusTip[i]-foot.xyz))-.37);
    if(d<.11+.27*seed) discard;
  }
  int stepId=clamp(int(tier+.5),0,5);
  pigment=vec4(leaves[stepId]/255.,.16);
  vec3 n=normalize(vec3(basis.x,(-.28+.38*float(stepId)),basis.y));
  axis=vec4(n*.5+.5,0.);
  id=vec4(3.,${role.leaves}.,basis.w,${painted+foliage}.)/255.;
  gl_FragDepth=gl_FragCoord.z-height/(ppm*depthSpan);
}`;

// Use the original indexed fan and the folded pendant spines, including their
// planted scale and sway. Only the flooded willow has this nine-fork layout.
export function willow(pond:Pond,g:BufferGeometry,source:ShaderMaterial,labels:Uint8Array) {
  const pos=g.getAttribute('position'),sway=g.getAttribute('sway'),mask=g.getAttribute('crownMask');
  const part=g.getAttribute('brushPart'),normal=g.getAttribute('normal'),group=g.getAttribute('plantGroup');
  const site=pond.grove.trees.find(t=>t.x>=5 && t.x<=11 && t.z>=4 && t.z<6)!;
  let start=0;
  while(start<pos.count) {
    if(mask.getX(start) && !mask.getX(start-1) && Math.hypot(pos.getX(start)-site.x,pos.getZ(start)-site.z)<.65) break;
    start++;
  }
  const knots:number[]=[],cuts:number[]=[],poses:number[]=[],links:number[]=[];
  const point=new Vector3(),pole=new Vector3(),rim=new Vector3(),drift=new Vector3();
  let fork=0;
  for(let i=start;i<pos.count && mask.getX(i);) {
    if(part.getX(i)!==role.leaves || normal.getY(i)>-.999) {i++; continue;}
    const b=i++, crest=b+1;
    const dx=-group.getZ(b),dz=-group.getW(b),id=group.getX(b);
    const len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len;
    const width=(pos.getY(crest)-pos.getY(b))/1.01;
    const weight=sway.getX(crest);
    const bias=pos.getY(crest)-(site.scale??1)*3;
    const light=2.75+Math.max(-.4,Math.min(.62,bias*.48))-.41*ux;
    pole.fromBufferAttribute(pos,crest);
    let count=0;
    function dab(p:Vector3,w:number,h:number,level:number,wind:number,tip?:Vector3,tipWind=0) {
      const seed=(id*.381966+count++*.618034)%1;
      knots.push(p.x,p.y,p.z,wind);
      cuts.push(w,h,seed,level);
      poses.push(ux,uz,id,0);
      if(tip) links.push(tip.x,tip.y,tip.z,tipWind);
      else links.push(0,0,0,0);
    }
    dab(point.copy(pole).setY(pole.y-.37*width),width*.68,width*.47,light-.24,weight);
    // Follow the contour order, not screen order. A pendant joins a lobe
    // placed exactly at its root even after a complete camera orbit.
    while(i<pos.count && part.getY(i)===part.getY(b)) i++;
    const marginEnd=i;
    for(let j=b+2;j<marginEnd;j+=2) {
      const order=(j-b-2)/2;
      if(order%2 && order!==9 && order!==13) continue;
      rim.fromBufferAttribute(pos,j);
      const size=width*(.234+.121*((order*7+fork*3)%11)/10);
      point.copy(rim).lerp(pole,.17);
      dab(point,size,size*.65,light-.88+.25*Math.cos(order*1.73),sway.getX(j));
      if(order%4===0 || order===6 || order===13) {
        point.fromBufferAttribute(pos,j+1).lerp(pole,.17);
        dab(point,size*1.08,size*.74,light+.47+.35*Math.cos(order+fork),weight+.06);
      }
    }
    while(i<pos.count && mask.getX(i) && group.getX(i)===id) {
      const first=i;
      while(i<pos.count && part.getY(i)===part.getY(first)) i++;
      if(normal.getY(first)>.59) continue; // Shoulder sprays are now on the ridge.
      const length=pos.getY(first)-pos.getY(i-1);
      const segments=Math.max(2,Math.ceil(length/.315));
      // Recover the original lateral bow from the pendant's two end points
      // and the .28 forward / .16 sideways run in eighth/willow.ts.
      point.fromBufferAttribute(pos,first);
      pole.fromBufferAttribute(pos,i-1);
      const runX=pole.x-point.x,runZ=pole.z-point.z;
      drift.set(.28*runX-.16*runZ,0,.16*runX+.28*runZ).multiplyScalar(.31/(.28**2+.16**2));
      let t=0;
      for(let k=0;k<segments;k++) {
        const next=k+1===segments?1:(k+1+.157*Math.sin(k*2.12+id))/segments;
        rim.fromBufferAttribute(pos,first).lerp(pole,next).addScaledVector(drift,next*(1.-next));
        const size=(1.-t*.6)*Math.min(.132,width*.24);
        if(!k) dab(point,size*1.23,size*.87,light-.83,sway.getX(first));
        dab(point,size,0,-(1.44+.32*Math.cos(k+id)+.21*t),sway.getX(first)+.42*t,rim,sway.getX(first)+.42*next);
        point.copy(rim);
        t=next;
      }
    }
    labels.fill(foliage,b,i);
    ++fork;
  }
  if(fork!==9) throw new Error(`Expected nine boughs on the flooded willow, found ${fork}`);
  return leafMesh(source,{knots,cuts,poses,links},summer);
}

export const summer=[0x182e32,0x22463b,0x295d4a,0x427c5e,0x7a9657,0xb8cd66] as const;
export type LeafRamp=readonly [number,number,number,number,number,number];
export function leafMesh(source:ShaderMaterial, marks:{knots:number[];cuts:number[];poses:number[];links:number[]},ramp:LeafRamp) {
  const {knots,cuts,poses,links}=marks;
  const leaves=ramp.map(c=>new Vector3(c>>16,(c>>8)&255,c&255));
  const geometry=new InstancedBufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));
  geometry.setIndex([0,1,2,0,2,3]);
  for(const [key,data] of [['knot',knots],['cut',cuts],['pose',poses],['link',links]] as const) {
    geometry.setAttribute(key,new InstancedBufferAttribute(new Float32Array(data),4));
  }
  geometry.instanceCount=knots.length/4;
  const {phase,amplitude,focusCount,focusFoot,focusTip}=source.uniforms;
  const material=new ShaderMaterial({glslVersion:GLSL3,vertexShader:vertex,fragmentShader:fragment,
    uniforms:{phase:phase!,amplitude:amplitude!,focusCount:focusCount!,focusFoot:focusFoot!,focusTip:focusTip!,ppm:{value:1},depthSpan:{value:1},leaves:{value:leaves}}});
  return new Mesh(geometry,material);
}
