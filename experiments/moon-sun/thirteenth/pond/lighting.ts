import { createLighting as previous } from '../../twelfth/lighting';
import { splice } from '../../eleventh/study';
import { pigment, swatches } from '../ink';
export { pixelOutput } from '../../twelfth/lighting';

// Deciding the painted surfaces here replaces their old woodland shading. In
// particular, the wet tread and the lamp glass must never receive spill twice.
const bank=/* glsl */ `
${pigment}
${swatches(['rock','sand','pine','leaf','iron','cedar','copper'],true)}
vec3 bankPaint(ivec2 piece,vec3 p,vec3 n,vec3 base,float glow,float direct,int tag) {
  int r=piece.x;
  float id=float(piece.y);
  if(r==P_water) return base;
  if(r==P_glass) {
    vec3 dark=ink_sand(2.6+1.3*n.y+.63*n.z,daylight);
    return mix(dark,bGlass(n)*base*(255./128.),min(1.,glow*1.45))/255.;
  }
  bool foliage=r==P_leaves || r==P_grass || r==P_reed || r==P_ground;
  bool paving=r==P_stone && tag==1 && n.y>.52;
  bool wet=paving && glow>.995;
  bool full=(studyMask & 1024)!=0;
  float facing=bFace(n,sun,id)-.41*(1.-daylight);
  float shadow=1.-direct/max(.16,dot(n,sun));
  shadow=clamp(shadow,0.,1.);
  vec3 ink;
  if(paving) {
    float level=bStone(p.xz,shadow)+.36*bPattern(id,1.)+.92*float(n.y<.97);
    ink=ink_rock(level,daylight);
  } else if(foliage) {
    float band;
    if(r==P_leaves) {
      float brush=base.r*255.;
      band=.71*brush+.83*step(.3,n.y)+1.44*direct+.65*float(tag==4)-.59*shadow;
    } else {
      band=1.1+1.9*n.y+1.96*direct+.73*bPattern(id,83.)-1.14*shadow;
      if(r==P_ground) band-=.6;
    }
    ink=(r==P_leaves && tag!=4) || r==P_ground ? ink_pine(band,daylight) : ink_leaf(band,daylight);
  } else {
    float band=facing-1.33*shadow;
    if(r==P_shade) ink=ink_pine(band-(full ? 1.55 : 0.),daylight);
    else if(r==P_post) ink=ink_iron(band,daylight);
    else if(r==P_bark) ink=ink_cedar(band-1.15,daylight);
    else if(r==P_metal || r==P_copper) ink=ink_copper(band+.65,daylight);
    else ink=ink_rock(band-.66,daylight);
  }
  // Different sizes of fixtures in the grove: normalize the distance by
  // each authored radius. The same light gain feeds glass and reflected ink.
  vec3 color=vec3(0.);
  float energy=0.;
  for(int i=0;i<MAX_BULBS;++i){
    if(i>=count) break;
    vec3 delta=bulbs[i].xyz-p;
    float radius=bulbs[i].w;
    float iMax=max(max(tints[i].r,tints[i].g),tints[i].b);
    if(iMax<=0. || dot(delta,delta)>radius*radius) continue;
    float spill=paving ? bBounce(length(delta.xz)*3.07/radius) : bSpill(length(delta)*4.84/radius);
    if(full) {
      // Seen from above, the conical shell hides its own bulb. Exterior
      // faces only receive the soft edge of an incident beam from below.
      float incidence=dot(n,delta)*inversesqrt(max(.001,dot(delta,delta)));
      float soft=smoothstep(-.15,.58,incidence);
      if(r==P_shade) spill*=.045+.955*soft;
      else if(r==P_post || r==P_bark) spill*=.16+.55*soft;
      else if(paving) spill*=.82;
      else spill*=.29+.67*soft;
    }
    float strength=spill*iMax;
    vec3 hue=tints[i].rgb/iMax;
    energy+=strength;
    color+=strength*hue;
  }
  if(energy>0.) {
    vec3 hue=color/energy;
    vec3 lamp=(paving ? vec3(239,149,71) : vec3(255,162,69))*min(vec3(1.),hue/vec3(1.,.49,.20));
    float gain=paving ? min(energy,.75) : roundEven(9.*min(1.,energy))/9.;
    ink=bMix(ink,lamp,gain*(foliage ? .37 : paving ? 1. : .91));
    if(full && (r==P_metal || r==P_copper)) {
      float edge=step(.63,n.y)*step(.44,base.r)*step(.14,energy);
      ink=bMix(ink,vec3(255,215,141)*min(vec3(1.),hue/vec3(1.,.52,.19)),edge*.84);
    }
  }
  if(wet) {
    RainField rain=bRain(vec2(p.x-p.z,(p.x+p.z)*.5)*(16./sqrt(2.)));
    float aperture;
    vec3 film=bWet(ink,p.xz,rain,aperture);
    ink=bMix(ink,film,1.-.7*daylight);
    float light=max(max(base.r,base.g),base.b);
    vec3 glint=bFragments(ink,min(1.,1.65*light*aperture),rain.swell);
    ink+=min(vec3(1.),base/max(.001,light)/vec3(1.,.5,.24))*(glint-ink);
  }
  return ink/255.;
}
`;

export function createLighting(...args:Parameters<typeof previous>) {
  const pass=previous(...args);
  const light=pass.light;
  const shader=splice(light.fragmentShader,'void main() {',bank+'\nvoid main() {');
  const anchor='float direct = cut(ndl*lit);';
  light.fragmentShader=splice(shader,anchor,anchor+`
    if((studyMask & 512)!=0){
      ivec2 part=paperAt(at);
      int r=part.x;
      bool fixture=r==P_glass || r==P_shade || r==P_post || r==P_stone || r==P_metal || r==P_copper;
      bool grove=r==P_water || r==P_leaves || r==P_grass || r==P_reed || r==P_bark || r==P_ground;
      if((fixture && (kind!=7 || r==P_glass)) || (grove && (studyMask & 1024)!=0)) {
        vec3 color=bankPaint(part,p,n,texture2D(surfaces,at).rgb,norm.a,direct,kind);
        gl_FragColor=vec4(aerial(color,(z-.5)*depthSpan),1.);
        return;
      }
    }`);
  return pass;
}
