import { InstancedBufferAttribute, InstancedMesh, Mesh, PlaneGeometry, Vector4, type IUniform, type ShaderMaterial } from 'three';
import { type PixelLight, type PixelWorld } from '@game-kit/plugin-pixel-world';
import { eaves, pier } from './bridge';
import { stream } from './palette';
import { flow } from './flow';

export type Weather = 'sun' | 'rain' | 'after' | 'night';
const mood = {
  sun:   {day:.95,rays:.26,wind:.97,water:0x237e91,edge:0x51d5b7,sky:0xfff6bf,bulb:.34,flow:new Vector4(.34,.48,.94,0)},
  rain:  {day:.39,rays:.036,wind:1.71,water:0x24557a,edge:0x3c958f,sky:0xa9dee0,bulb:.75,flow:new Vector4(.61,1,.26,0)},
  after: {day:.74,rays:.22,wind:.59,water:0x226290,edge:0x45c59e,sky:0xffdf8c,bulb:.84,flow:new Vector4(.21,.26,.73,.073)},
  night: {day:0,rays:.15,wind:1.23,water:0x101e50,edge:0x13717a,sky:0x63c3ce,bulb:1,flow:new Vector4(.43,.77,.14,0)},
};
const core = (bank:string) => /* glsl */ `
uniform float rain, wet, reflectPower, day, level;
uniform bool blockRays;
uniform vec3 river, shoals, sky;
uniform vec4 sources[SOURCES];
uniform vec4 streamState; // wave speed, chop, transparency, residual drizzle
float cell(vec2 p) { return hash(vec3(p,.74)); }
float field(vec2 p) {
  vec2 f=fract(p), i=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(cell(i),cell(i+vec2(1,0)),f.x),mix(cell(i+vec2(0,1)),cell(i+1.),f.x),f.y);
}
#ifdef DECK
uniform vec4 eaves, pierBox, treads[STEPS];
float boxSDF(vec2 p,vec2 size) {
  vec2 q=abs(p)-size;
  return length(max(q,0.))+min(max(q.x,q.y),0.);
}
bool hits(vec3 p,vec3 inv,vec3 lo,vec3 hi) {
  vec3 l=(lo-p)*inv,h=(hi-p)*inv;
  vec3 a=min(l,h), b=max(l,h);
  return max(max(a.x,a.y),max(.0015,a.z)) < min(min(b.x,b.y),min(.999,b.z));
}
// Trace the source-to-surface leg. The ordinary depth test handles the return
// leg to the eye. Piers and the treads use their actual construction dimensions.
bool blocked(vec3 p,vec3 source) {
  vec3 d=source-p;
  vec3 inv=1./mix(vec3(.000001),d,greaterThan(abs(d),vec3(.000001)));
  for (int i=-1;i<=1;i+=2) {
    vec3 local=p-vec3(pierBox.x*float(i),0,0);
    if (hits(local,inv,vec3(-pierBox.y,-.18,-pierBox.w),pierBox.yzw)) return true;
  }
  if (p.z*source.z>0. && min(abs(p.z),abs(source.z))>1.83) return false;
  if (!hits(p,inv,vec3(-6.75,-.18,-1.81),vec3(6.75,2.34,1.81))) return false;
  for (int i=0;i<STEPS;i++) {
    vec4 slab=treads[i];
    if(hits(p,inv,vec3(slab.xy,-1.62),vec3(slab.zw,1.62))) return true;
  }
  return false;
}
#else
${bank}
#endif
${flow}
#ifdef DECK
// Recreate the first print under the same lens for the live wipe.
float splash(vec2 p) {
  vec2 tile=floor(p*.81);
  float t=phase*1.32+cell(tile);
  vec2 q=tile+floor(t)*vec2(41.,19.);
  vec2 center=(tile+.31+.38*vec2(cell(q+.3),cell(q+2.)))/.81;
  if (abs(center.y)<1.85) return 0.;
  float age=fract(t), r=length(p-center),delta=abs(r-.37*sqrt(age));
  float ring=1.-smoothstep(.016,.046,delta);
  return (ring+.84*step(r,.061)*step(age,.1))*(1.-age)*(.28+.72*cell(q+6.));
}
#endif
vec3 glints(vec3 p,vec2 axis,float slope,float crest,bool water) {
  vec2 across=vec2(axis.y,-axis.x);
  vec3 light=vec3(0.);
  for (int j=0;j<SOURCES;j++) {
    vec4 src=sources[j];
    float h=src.y-p.y;
    if(h<.045 || src.w==0.) continue;
    vec2 offset=p.xz-src.xz;
    float along=dot(offset,axis), side=dot(offset,across);
    float center=h*slope;
    float dist=abs(along-center)/(water?.92+.96*center:.44+.42*center);
    if(dist>=1. || along<.01 || abs(side)>(water?1.07:.76)) continue;
    float width=water?.2+.51*crest:.23;
    float dx=abs(side+(crest-.5)*(water?.73:.17));
    if (blockRays && blocked(p,src.xyz)) continue;
    float k=max(0.,1.-dist*dist)*src.w;
    float streak=(1.-smoothstep(width*.3,width,dx))*k;
    float hotspot=step(dx,width*.45)*step(.68,crest);
    light+=vec3(.74,.29,.057)*k*max(0.,1.-dx*1.14)*.39;
    light+=streak*mix(vec3(.21,.051,.015),vec3(1.12,.574,.114),step(.509,crest));
    light+=hotspot*streak*vec3(.54,.66,.47);
  }
  return light*reflectPower;
}
void main(){
  paintBase();
  if(solarPass) return;
  vec3 p=restPoint;
  vec3 eye=vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
  vec2 axis=normalize(eye.xz);
  float slope=length(eye.xz)/eye.y;
#ifdef WATER
#ifdef DECK
  if (!firstPrint) {
#endif
    base=vec4(streamWater(p,axis,slope),.13);
    directions.a=.72+.23*(1.-day);
    return;
#ifdef DECK
  }
  vec2 uv=vec2(dot(p.xz,vec2(axis.y,-axis.x)),dot(p.xz,axis));
  float t=floor(phase*15.)/15.;
  float s=sign(p.x);
  float bank=6.63+clamp((abs(p.z)-2.)*.5,0.,1.)*(.68*cos(p.z*1.24+s)+.39*sin(p.z*.79-2.*s)-.5);
  float d=min(bank-abs(p.x),boxSDF(vec2(abs(p.x)-pierBox.x,p.z),pierBox.yw));
  float flow=field(p.xz*vec2(.64,.98)+vec2(.11*t,.27*t));
  float shallows=1.-smoothstep(.05,2.76,d+.61*flow-.37);
  vec2 waves=p.xz*vec2(1.86,9.7)+vec2(.39*t,t*1.52);
  float chop=field(waves)+.21*sin(18.*p.z+4.*p.x-4.7*t)+.1*cos(p.z*24.+t*2.);
  float crest=clamp(chop*.43+field(uv*vec2(1.18,10.31)-vec2(.6*t,t*1.3))*.64,0.,1.);
  vec3 c=mix(river,shoals,.12+.78*shallows);
  c*=.67+.13*floor(flow*4.)+.108*floor(3.*chop);
  // Broken ink beneath the span, with a coarser, displaced reflected soffit.
  vec2 q=p.xz-axis*(1.37*slope+.54*(chop-.5));
  float ghost=(1.-smoothstep(1.34,2.34,abs(q.y)))*step(abs(q.x),6.68);
  c*=1.-.24*ghost*reflectPower-.35*(1.-smoothstep(1.54,2.15,abs(p.z)));
  c+=sky*step(.9,chop)*(.15+.22*step(.5,flow));
  c+=sky*step(1.115,chop)*.49;
  c+=vec3(.55,.93,.84)*(1.-smoothstep(.01,.113,abs(d-.18*flow-.027*sin(p.z*12.+3.*t))))*.71;
  if(rain>0.) c+=vec3(.44,.71,.78)*splash(p.xz)*rain;
  c+=glints(p,axis,slope,crest,true);
  base=vec4(c,.13);
  directions.a=.72+.23*(1.-day);
#endif
#else
  if(wet==0.) return;
#ifdef DECK
  if(surfaceNormal.y<.98 || boxSDF(p.xz-eaves.xy,eaves.zw)<=0.) return;
#else
  if(!wetStone(p)) return;
#endif
  float film=field(p.xz*vec2(1.53,2.36))*.74+.26*field(p.xz*vec2(4.7,12.7));
  float puddle=smoothstep(.475,.536,film);
  float crest=field(p.xz*vec2(2.86,11.2));
  vec3 glaze=mix(vec3(.24,.53,.91),sky,.18+.24*day);
  vec3 gleam=glints(p,axis,slope,crest,false);
  float glint=step(.71,film)+step(.784,crest)*puddle;
  vec3 shine=glaze*(.56+.2*puddle+.21*glint);
  base.rgb=mix(base.rgb*vec3(.63,.72,.82),shine,.72*puddle)+gleam*(.21+.95*puddle);
  directions.a=.42*puddle+.16*glint+.72*gleam.r;
#endif
}`;

function shower(world:PixelWorld,level:IUniform<number>,deck:boolean) {
  // Camera-facing slivers are actual geometry. Near drops can cross the ranger,
  // far ones disappear behind the roof, and none cast a solar shadow.
  const rng=stream(3124), count=1440;
  const mat=world.paint({ink:0,emissive:.79,doubleSided:true});
  mat.vertexShader=/* glsl */ `
    in vec4 drop;
    uniform float phase;
    out vec3 dropPoint;
    out float strength;
    void main(){
      float age=fract(phase*(1.13+drop.w*.69)+drop.z);
      vec3 p=vec3(drop.x,9.*(1.-age),drop.y);
#ifndef DECK
      p.y-=1.;
#endif
      p.y+=position.y*(.21+.33*drop.w);
      p.x+=.205*p.y;
      p+=vec3(viewMatrix[0].x,0.,viewMatrix[2].x)*position.x*.04;
      dropPoint=p;
      strength=(.28+.55*drop.w)*(.77-.43*position.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`;
  mat.fragmentShader=/* glsl */ `
    in vec3 dropPoint;
    in float strength;
    uniform bool solarPass;
    uniform vec4 eaves;
    uniform float level;
    layout(location=0) out vec4 base;
    layout(location=1) out vec4 directions;
    layout(location=2) out float category;
    void main(){
      vec3 p=dropPoint;
      if(solarPass || p.y<level) discard;
#ifdef DECK
      if(abs(p.z)<1.83 && p.y<.84+.135*max(0.,11.-max(0.,round(abs(p.x)*2.)-1.))) discard;
      if(p.y<3.63 && all(lessThan(abs(p.xz-eaves.xy),eaves.zw))) discard;
#endif
      base=vec4(vec3(.69,.87,1.)*strength,0.);
      directions=vec4(.5,1.,.5,.92);
      category=0.;
    }`;
  mat.uniforms.level=level;
  if(deck) {
    mat.defines.DECK=1;
    mat.uniforms.eaves={value:eaves};
  }
  const geometry=new PlaneGeometry();
  geometry.setAttribute('drop',new InstancedBufferAttribute(Float32Array.from({length:count*4},(_,i)=>i%4<2?rng()*32-16:rng()),4));
  const rain=new InstancedMesh(geometry,mat,count);
  rain.frustumCulled=false;
  world.scene.add(rain);
  return rain;
}

export function current(world:PixelWorld, paving:ShaderMaterial, glass:ShaderMaterial, lamps:PixelLight[], hand:PixelLight, steps:Vector4[]) {
  const water=world.paint({water:true,ink:.15});
  const surface=new Mesh(new PlaneGeometry(18,30).rotateX(-Math.PI/2),water);
  world.scene.add(surface);
  const effects=waterEffects(world,surface,paving,glass,lamps,hand,{steps});
  const uniforms=Object.assign(effects.uniforms,{
    eaves:water.uniforms.eaves!,pierBox:water.uniforms.pierBox!,treads:water.uniforms.treads!,
  });
  return {...effects,uniforms};
}

type Layout = {steps:Vector4[]} | {
  bank:string; uniforms:Record<string,IUniform>; mood:typeof mood;
};

export function waterEffects(world:PixelWorld, surface:Mesh<PlaneGeometry,ShaderMaterial>, paving:ShaderMaterial,
  glass:ShaderMaterial, lamps:PixelLight[], hand:PixelLight, layout:Layout) {
  const deck='steps' in layout, water=surface.material;
  const weatherArt=deck?mood:layout.mood;
  const all=[...lamps,hand], solo=[hand];
  const strength=lamps.map(l=>l.intensity);
  const level={value:surface.position.y};
  const drops=shower(world,level,deck);
  const hex=(value:number)=>new Vector4((value>>16)/255,((value>>8)&255)/255,(value&255)/255,0);
  const palettes=Object.values(weatherArt).map(m=>({m,river:hex(m.water),shoals:hex(m.edge),sky:hex(m.sky)}));
  const uniforms={
    level, sources:{value:all.map(()=>new Vector4())},day:{value:0},wet:{value:0},rain:{value:0},
    reflectPower:{value:1},blockRays:{value:true},river:{value:hex(0)},shoals:{value:hex(0)},sky:{value:hex(0)},
    streamState:{value:weatherArt.night.flow},firstPrint:{value:false},
  };
  const geometry=deck?{
    eaves:{value:eaves},pierBox:{value:new Vector4(pier.offset,pier.width/2,pier.height,pier.length/2)},
    treads:{value:layout.steps},
  }:layout.uniforms;
  const shader=core(deck?'':layout.bank);
  for(const material of [water,paving]) {
    Object.assign(material.uniforms,uniforms,geometry);
    material.defines.SOURCES=all.length;
    if(deck) {
      material.defines.DECK=1;
      material.defines.STEPS=layout.steps.length;
    }
    material.fragmentShader=`#define main paintBase\n${material.fragmentShader}\n#undef main\n${shader}`;
  }
  function light(weather:Weather, enabled:boolean, reflections:boolean, wet:boolean, first=false) {
    level.value=surface.position.y;
    const m=weatherArt[weather], colors=palettes.find(p=>p.m===m)!;
    const sky=world.lighting;
    sky.sun.set(-.93,.81+.42*m.day,.51-m.day*1.09);
    sky.wind=m.wind;
    sky.daylight=m.day;
    sky.rays=m.rays;
    sky.lights=enabled?all:solo;
    drops.visible=weather==='rain' || weather==='night';
    uniforms.rain.value=drops.visible?1:0;
    uniforms.firstPrint.value=first;
    uniforms.streamState.value=m.flow;
    uniforms.day.value=m.day;
    uniforms.wet.value=wet&&weather!=='sun'?1:0;
    uniforms.reflectPower.value=reflections?1:0;
    uniforms.river.value=colors.river;
    uniforms.shoals.value=colors.shoals;
    uniforms.sky.value=colors.sky;
    glass.uniforms.glow!.value=enabled?1:0;
    glass.uniforms.tint!.value.setHex(enabled?0xffffff:0x687181);
    for(let i=0;i<all.length;i++) {
      const b=all[i]!;
      if(b!==hand) b.intensity=m.bulb*strength[i]!;
      uniforms.sources.value[i]!.set(b.x,b.y,b.z,b===hand?.76:enabled?m.bulb:0);
    }
  }
  return {light,surface,uniforms,drops};
}
