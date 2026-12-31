const bank = /* glsl */ `
uniform sampler2D pondMap;
uniform vec4 pondRegion;
uniform float pondLevel;
vec4 bankAt(vec2 p) {
  vec2 uv=(p-pondRegion.xy)/pondRegion.zw;
  if(any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) return vec4(4.,-1e20,-1e20,0.);
  return textureLod(pondMap,uv,0.);
}`;

const reflections = /* glsl */ `
uniform bool pondEnabled, pickPass;
uniform float pondRain, pondWet, pondReflection, pondDay, pondStone;
uniform vec3 deepWater, shoals, pondSky, waves; // speed, chop, clarity
uniform int sourceCount;
uniform vec3 sourcePos[POND_LIGHTS], sourceRGB[POND_LIGHTS];
#if POND_BOXES > 0
  uniform vec3 boxMin[POND_BOXES], boxMax[POND_BOXES];
#endif
float cell(vec2 p) { return hash(vec3(p,.74)); }
float field(vec2 p) {
  vec2 f=fract(p), i=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(cell(i),cell(i+vec2(1,0)),f.x),mix(cell(i+vec2(0,1)),cell(i+1.),f.x),f.y);
}
// Only test the incident ray for candidate streaks. The ordinary depth buffer
// handles the return ray to the camera, independently of halo visibility.
bool blocked(vec3 p,vec3 source) {
  vec3 d=source-p;
  #if POND_BOXES > 0
    vec3 inv=1./mix(vec3(.000001),d,greaterThan(abs(d),vec3(.000001)));
    for(int i=0;i<POND_BOXES;i++) {
      vec3 u=(boxMin[i]-p)*inv,v=(boxMax[i]-p)*inv;
      vec3 a=min(u,v),b=max(u,v);
      if(max(.001,max(a.x,max(a.y,a.z)))<min(.999,min(b.x,min(b.y,b.z)))) return true;
    }
  #endif
  for(int i=1;i<32;i++) {
    vec3 q=p+d*(float(i)/32.);
    if(bankAt(q.xz).g>q.y+.014) return true;
  }
  return false;
}
vec3 glints(vec3 p,vec2 axis,float slope,float crest,float bend,float impact) {
  vec2 across=vec2(axis.y,-axis.x);
  vec3 light=vec3(0.);
  for(int j=0;j<sourceCount;j++) {
    vec3 source=sourcePos[j];
    float h=source.y-p.y;
    if(h<=0.) continue;
    vec2 offset=p.xz-source.xz;
    float along=dot(offset,axis), side=dot(offset,across);
    // Project the mirror image onto the receiver's actual height.
    float center=h*slope, gap=abs(along-center);
    if(along<.01 || abs(side)>.96) continue;
    #ifdef WATER
      float wind=waves.y;
      float reach=(.58+.51*center)*(.71+.55*wind);
      float dx=abs(side+(.06+.24*wind)*bend*(1.+impact));
      if(gap>reach*1.44 || dx>.9 || blocked(p,source)) continue;
      float core=1.-smoothstep(.055,.66+.18*wind,gap);
      float tail=1.-smoothstep(.18,1.44,gap/reach);
      float gleam=1.-smoothstep(.055,.16+.18*wind+.24*crest,dx);
      float mark=.21+.34*step(.32,crest)+.51*step(.59,crest);
      float streak=(.38*core+.69*tail*tail)*gleam*mark;
      float hot=step(dx,.12+.065*crest)*step(.58,crest)*(.4*tail+.65*core);
      float aura=(1.-smoothstep(.08,.89,dx))*tail*.24;
      light+=sourceRGB[j]*(1.-.72*impact)*(.53*aura+.64*streak+vec3(.34,.58,.93)*hot);
    #else
      float dist=gap/(.44+.42*center);
      float dx=abs(side+(crest-.5)*.17);
      if(dist>=1. || dx>.76 || blocked(p,source)) continue;
      float streak=(1.-smoothstep(.069,.23,dx))*(1.-dist*dist);
      float hot=step(dx,.104)*step(.68,crest);
      float aura=(1.-dist*dist)*(1.-dx*1.14)*.16;
      light+=sourceRGB[j]*(aura+streak*(mix(.095,.57,step(.509,crest))+hot*vec3(.31,.59,.95)));
    #endif
  }
  return light;
}`;

// Pull the glint sideways across a narrow trough, then catch some sky on the
// lip. Disturbance is confined to the two expanding fronts, even without rain.
export const contactWaves = /* glsl */ `
  for(int i=0;i<pondContactCount;i++) {
    vec4 eventData=pondContacts[i];
    float age=phase-eventData.z;
    if(age<0. || age>=1.25) continue;
    vec2 d=pos-eventData.xy;
    float r=length(d), front=r-(.09+age*(2.06-.55*age));
    if(front>.09 || front<-.36) continue;
    float power=eventData.w*(1.-smoothstep(.09,1.25,age));
    float lip1=1.-smoothstep(.016,.062,abs(front));
    float lip2=1.-smoothstep(.009,.044,abs(front+.26));
    float trough=1.-smoothstep(.039,.145,abs(front+.09));
    float foam=(lip1+.46*lip2)*power;
    float cut=trough*power;
    bend+=(foam-2.3*cut)*(dot(d,vec2(axis.y,-axis.x))/max(.06,r)+.59*curl);
    hit=max(hit,max(foam,cut));
    c*=1.-.37*cut;
    c+=vec3(.44,.73,.77)*foam*(.49+.35*step(.39,crest));
  }`;

export const pondReflections = bank + reflections;
export const rainRings = /* glsl */ `
float rings(vec2 p,float strength) {
  // Each expanding ring stays within its world tile until the last crest.
  vec2 tile=floor(p*.74);
  float clock=phase*1.13+cell(tile);
  vec2 seed=tile+floor(clock)*vec2(31.,17.);
  if(cell(seed+.43)>strength) return 0.;
  vec2 at=(tile+.32+.36*vec2(cell(seed+8.),cell(seed+3.)))/.74;
  float age=fract(clock), r=length(p-at), edge=r-.38*sqrt(age);
  float outer=1.-smoothstep(.012,.047,abs(edge));
  float inner=1.-smoothstep(.011,.037,abs(edge+.113));
  return (outer+.45*inner+.91*step(r,.054)*step(age,.1))*(1.-age)*(.41+.59*cell(seed+6.));
}`;

const water = (contacts: number) => /* glsl */ `
#ifdef WATER${contacts ? `
uniform int pondContactCount;
uniform vec4 pondContacts[${contacts}];` : ''}
${rainRings}
uniform float pondShoreLevel;
#ifdef QUADRATIC_SHORE
uniform vec3 shoreProfile; // horizontal width, vertical depth, high-water Y
uniform vec2 shoreScale;
float bankFraction(float y) {
  return sqrt(max(0.,1.+(y-shoreProfile.z)/shoreProfile.y));
}
#endif
float bedSample(vec2 uv,float center) {
  float y=textureLod(pondMap,uv,0.).g;
  return y < -1e19 ? center : y;
}
float shoreDistance(vec2 pos,vec4 bed) {
  // The baked chamfer is exact for the original view. Only moving water
  // needs the extra taps, sampled at the map's actual X/Z resolution.
  if(pondLevel==pondShoreLevel) return bed.r;
  if(bed.g>=pondLevel) return 0.;
  if(bed.g < -1e19) return 4.;
  vec2 uv=(pos-pondRegion.xy)/pondRegion.zw;
  vec2 texel=1./vec2(textureSize(pondMap,0));
  vec2 dx=vec2(texel.x,0.), dz=vec2(0.,texel.y);
  vec2 grade=vec2(bedSample(uv+dx,bed.g)-bedSample(uv-dx,bed.g),
                  bedSample(uv+dz,bed.g)-bedSample(uv-dz,bed.g))/(2.*texel*pondRegion.zw);
  float steepness=length(grade);
  #ifdef QUADRATIC_SHORE
    if(pondLevel<=shoreProfile.z && pondLevel>shoreProfile.z-shoreProfile.y) {
      float scale=steepness>.0001 ? length(grade*shoreScale)/steepness : 1.;
      float span=shoreProfile.x*scale;
      float surface=bankFraction(pondLevel), bottom=bankFraction(bed.g);
      float nearEdge=span*(surface-bottom);
      // The flat bed has no unique inverse. Shift the previous contour in
      // the deep pool, preserving saturated distances far from the bank.
      float retreat=span*(bankFraction(pondShoreLevel)-surface);
      float pool=bed.r>=4. ? 4. : max(0.,bed.r-retreat);
      return mix(pool,nearEdge,smoothstep(.01,.18,bottom));
    }
  #endif
  // Approximate an arbitrary bank by its local tangent. On a terrace use
  // the mean slope to the previous shore when that shore was in range.
  float depth=pondLevel-bed.g;
  if(steepness<.0001 && bed.r>0. && bed.r<4.) steepness=(pondShoreLevel-bed.g)/bed.r;
  return min(4.,depth/max(.0001,steepness));
}
#ifdef RIVER
uniform sampler2D riverMap;
uniform float riverDepth;
// Short, staggered strokes. Advect the pattern, never the light sources,
// bed or shoreline. Both phases sample the same rest coordinates at reset.
vec3 currentStrokes(vec2 p) {
  float bank=field(p*vec2(.94,1.52));
  p.y+=.27*bank+.055*sin(2.62*p.x+bank*4.);
  float ripple=field(p*vec2(2.17,11.4));
  float fine=field(p*vec2(3.76,23.)+vec2(0.,1.81*ripple));
  return vec3(bank,ripple,fine);
}
vec3 riverWater(vec3 p,vec2 axis,float slope,float edge,float depth) {
  vec2 pos=p.xz;
  vec4 stream=textureLod(riverMap,(pos-pondRegion.xy)/pondRegion.zw,0.);
  if(depth<=0.) stream.b=0.;
  vec2 velocity=(stream.rg*255.-128.)/63.5*smoothstep(.0,.32,depth);
  float wind=waves.y, clarity=waves.z;
  vec2 q=pos+wind*vec2(.06,.12)*sin(1.69*pos.y+1.36*pos.x+phase*waves.x);
  float a=fract(phase*.5+.13*field(pos*.66)), b=fract(a+.5);
  vec3 marks=mix(currentStrokes(q-velocity*2.*(a-.5)),currentStrokes(q-velocity*2.*(b-.5)),abs(a*2.-1.));
  float flow=marks.x, comb=marks.y, curl=marks.z*2.-1.;
  float crest=clamp(.24*flow+.76*comb+.16*curl,0.,1.);
  float bend=clamp((comb-.5)*1.52+.37*curl+.32*(flow-.5),-1.,1.);
  float shallows=1.-smoothstep(.04,1.02,depth+.1*(field(pos*1.45)-.5));
  vec3 mid=mix(deepWater,shoals,.43)*vec3(.79,1.04,.98);
  vec3 c=mix(deepWater*vec3(.81,.88,.96),mid,smoothstep(.02,.53,shallows));
  c=mix(c,shoals*vec3(1.12,.95,.87),smoothstep(.47,.99,shallows));
  c*=.89+.075*floor(flow*3.)+.043*floor(crest*3.);
  if (shallows>.12) {
    vec2 peb=pos*vec2(3.7,5.1)+.054*bend;
    float grain=cell(floor(peb));
    float chip=length((fract(peb)-.5)*vec2(.76,1.13));
    float sand=step(chip,.17+.24*grain)*step(.36,grain);
    c+=shallows*clarity*sand*mix(vec3(-.11,-.14,-.09),vec3(.28,.18,.05),step(.71,grain));
  }
  float hit=0.;
  if(pondRain>0.) hit=rings(pos,pondRain);
  if(pondRain>1.) hit=max(hit,rings(pos+vec2(7.34,-3.82),pondRain-1.));${contacts ? contactWaves : ''}
  float shade=0.;
  if (pondReflection>0.) {
    vec2 broken=pos+vec2(.23,-.32)*bend*(.55+wind);
    vec4 crown=bankAt(broken-axis*slope*3.92);
    vec4 low=bankAt(broken-axis*slope*2.55);
    float high=smoothstep(3.16,4.9,crown.b-pondLevel);
    float lower=smoothstep(2.1,3.68,low.b-pondLevel);
    shade=max(high,.85*lower);
    vec3 leaves=mix(vec3(.027,.156,.168),vec3(.42,.25,.145),high>lower ? crown.a : low.a);
    vec3 reflected=leaves*(.28+.72*pondDay)+vec3(.017,.037,.085)+.06*step(.64,crest);
    c=mix(c,reflected,min(.83,pondReflection*shade*(.36+.36*clarity)));
    float foot=textureLod(riverMap,(broken-axis*min(.57,.27*slope)-pondRegion.xy)/pondRegion.zw,0.).a;
    c*=1.-min(.56,pondReflection*(.4*foot+.27*stream.a));
  }
  float run=smoothstep(.08,.72,length(velocity));
  float streak=smoothstep(.66,.83,comb+.13*curl)*(.095+.13*run);
  vec3 sky=mix(vec3(.45,.86,.89),pondSky,.31);
  c+=sky*(streak+.29*step(.83,crest)*step(.52,flow))*(1.-.66*shade)*(1.-.48*shallows);
  float lip=1.-smoothstep(.013,.083,abs(edge-.084-.061*bend));
  float latch=step(.43,comb+.15*curl)*(.25+.55*step(.34,flow));
  float foam=stream.b*(.57+.78*step(.37,crest))+.45*stream.b*step(.69,marks.z);
  c+=vec3(.52,.81,.78)*min(1.,foam+.59*lip*latch)*(.55+.45*pondDay);
  if(pondReflection>0.) c+=glints(p,axis,slope,crest,bend,hit)*pondReflection;
  return c+vec3(.38,.63,.74)*hit*(.32+.68*min(1.,pondRain));
}
#endif
vec3 pondWater(vec3 p,vec2 axis,float slope) {
  vec2 pos=p.xz;
  vec4 bed=bankAt(pos);
  float edge=shoreDistance(pos,bed);
  #ifdef RIVER
    if (riverDepth>0.) return riverWater(p,axis,slope,edge,max(0.,pondLevel-bed.g)/riverDepth);
  #endif
  float t=phase*waves.x, wind=waves.y, clarity=waves.z;
  // Still water has no bulk transport. Wavelets displace a stationary bed.
  vec2 q=pos;
  q.y+=wind*(.16*sin(1.7*pos.x+t)+.12*cos(2.1*pos.y-1.3*t));
  float flow=field(q*vec2(.89,1.32));
  float comb=field(q*vec2(1.71,8.38)+vec2(.16*t,2.02*flow));
  float curl=sin(q.y*13.5+q.x*1.74+flow*4.1);
  float bend=clamp((comb-.5)*1.37+.47*curl+.28*(flow-.5),-1.,1.);
  float crest=clamp(.24*flow+.69*comb+.15*curl,0.,1.);
  float shallow=1.-smoothstep(.12,2.24,edge+.38*(flow-.5));
  vec3 c=mix(deepWater,shoals,.055+.86*shallow);
  c*=.78+.105*floor(flow*3.)+(.047+.057*wind)*floor(crest*3.);
  if(shallow>.03) {
    vec2 peb=pos*vec2(3.3,4.2)+.115*bend;
    float grain=cell(floor(peb));
    float chip=length((fract(peb)-.5)*vec2(.81,1.17));
    float sand=step(chip,.21+.19*grain)*step(.35,grain);
    c+=shallow*clarity*sand*mix(vec3(-.064,-.092,-.067),vec3(.18,.145,.066),step(.73,grain));
  }
  if(pondReflection>0.) {
    vec2 broken=pos+vec2(.21,-.39)*bend*(.48+wind);
    vec4 crown=bankAt(broken-axis*slope*4.5);
    vec4 bough=bankAt(broken-axis*slope*2.9);
    float reach=max(smoothstep(3.4,5.4,crown.b-pondLevel),.81*smoothstep(2.3,4.4,bough.b-pondLevel));
    vec3 green=mix(vec3(.035,.19,.18),vec3(.114,.37,.24),step(.55,crest));
    vec3 leaves=mix(green,vec3(.74,.39,.165),max(crown.a,bough.a));
    vec3 reflected=leaves*(.25+.75*pondDay)+vec3(.01,.026,.091);
    c=mix(c,reflected,min(1.,pondReflection*reach*(.28+.39*clarity)));
  }
  c+=pondSky*(.14+.23*pondDay)*step(.846,crest);
  c+=pondSky*.34*step(.946,crest)*step(.54,flow);
  float lip=1.-smoothstep(.023,.11,abs(edge-.083-.075*bend));
  c+=vec3(.42,.76,.69)*.54*lip*(.28+.72*step(.35,crest));
  float hit=0.;
  if(pondRain>0.) hit=rings(pos,pondRain);
  if(pondRain>1.) hit=max(hit,rings(pos+vec2(7.34,-3.82),pondRain-1.));${contacts ? contactWaves : ''}
  if(pondReflection>0.) c+=glints(p,axis,slope,crest,bend,hit)*pondReflection;
  return c+vec3(.38,.63,.74)*hit*(.32+.68*min(1.,pondRain));
}
#endif`;

// Keep paint's alpha, category, cutouts, skinning and solar pass intact. Alpha
// doubles as the emitter ID during picking, including on non-emitting surfaces.
export function pondShader(paint: string, lights: number, boxes: number, contacts = 0) {
  return /* glsl */ `
#define main paintBase
${paint}
#undef main
#define POND_LIGHTS ${lights}
#define POND_BOXES ${boxes}
${pondReflections}
${water(contacts)}
void main(){
  paintBase();
  if(!pondEnabled || solarPass || pickPass) return;
  vec3 p=restPoint;
  #ifndef WATER
    if(pondWet<=0. || tag!=pondStone || surfaceNormal.y<=.52 || p.y<=pondLevel) return;
    if(any(lessThan(p.xz,pondRegion.xy)) || any(greaterThan(p.xz,pondRegion.xy+pondRegion.zw))) return;
  #endif
  vec2 axis=vec2(-viewMatrix[2].x,viewMatrix[0].x);
  float slope=length(vec2(viewMatrix[0].z,viewMatrix[2].z))/max(.001,viewMatrix[1].z);
  #ifdef WATER
    base.rgb=pondWater(p,axis,slope);
    directions.a=.72+.23*(1.-pondDay);
  #else
    float film=field(p.xz*vec2(1.53,2.36))*.74+.26*field(p.xz*vec2(4.7,12.7));
    float puddle=smoothstep(.475,.536,film+.12*max(0.,pondWet-1.));
    float crest=field(p.xz*vec2(2.86,11.2));
    vec3 glaze=mix(vec3(.24,.53,.91),pondSky,.18+.24*pondDay);
    vec3 gleam=glints(p,axis,slope,crest,0.,0.);
    float glint=step(.71,film)+step(.784,crest)*puddle;
    vec3 shine=glaze*(.56+.2*puddle+.21*glint);
    vec3 stone=mix(base.rgb*vec3(.63,.72,.82),shine,.72*puddle);
    base.rgb=mix(base.rgb,stone,min(1.,pondWet))+gleam*(.21+.95*puddle)*pondWet;
    float glowWet=.42*puddle+.16*glint+.72*max(max(gleam.r,gleam.g),gleam.b);
    directions.a=mix(directions.a,glowWet,min(1.,pondWet));
  #endif
}`;
}

export const rainVertex = /* glsl */ `
in vec4 dropSeed;
uniform float phase;
uniform bool pickPass,solarPass;
uniform vec4 pondRegion;
uniform vec2 rainRange;
out vec3 dropPoint;
out float strength;
void main(){
  if(solarPass || pickPass) { gl_Position=vec4(2.,2.,2.,1.); return; }
  float age=fract(phase*(1.13+dropSeed.w*.69)+dropSeed.z);
  vec2 pos=pondRegion.xy+dropSeed.xy*pondRegion.zw;
  float center=mix(rainRange.y,rainRange.x,age);
  float y=center+position.y*(.21+.33*dropSeed.w);
  pos.x=pondRegion.x+mod(pos.x-pondRegion.x+.205*(center-rainRange.x),pondRegion.z)+.205*(y-center);
  vec3 p=vec3(pos.x,y,pos.y)+vec3(viewMatrix[0].x,0.,viewMatrix[2].x)*position.x*.04;
  dropPoint=p;
  strength=(.28+.55*dropSeed.w)*(.77-.43*position.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

export const rainFragment = /* glsl */ `
${bank}
in vec3 dropPoint;
in float strength;
uniform vec2 rainRange;
layout(location=0) out vec4 base;
layout(location=1) out vec4 directions;
#ifdef SURFACE_TAGS
  layout(location=2) out float category;
#endif
void main(){
  if(dropPoint.y<rainRange.x || dropPoint.y>rainRange.y || dropPoint.y<bankAt(dropPoint.xz).g) discard;
  if(any(lessThan(dropPoint.xz,pondRegion.xy)) || any(greaterThan(dropPoint.xz,pondRegion.xy+pondRegion.zw))) discard;
  base=vec4(vec3(.69,.87,1.)*strength,0.);
  directions=vec4(.5,1.,.5,.92);
  #ifdef SURFACE_TAGS
    category=0.;
  #endif
}`;
