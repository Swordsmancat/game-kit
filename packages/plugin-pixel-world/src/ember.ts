import { woodlandTag as tag } from './woodlandRamp';

// Dusk in display RGB. Ground texture stays in metres, the actor's rim is one logical texel.
export const emberSurface = /* glsl */ `
uniform float brassHighlight;
float grainAt(vec2 cell) {
  vec3 v=fract(cell.xyx*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);
  return fract((v.x+v.y)*v.z);
}
float mottling(vec2 p) {
  vec2 v=floor(p), u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(grainAt(v),grainAt(v+vec2(1,0)),u.x),mix(grainAt(v+vec2(0,1)),grainAt(v+1.),u.x),u.y);
}
vec3 emberMaterial(int tag, vec3 base, vec3 p, vec3 n, float direct, float sky, float crease) {
  float day=smoothstep(.0,.76,daylight);
  vec3 key=sunTint*mix(vec3(.13,.26,.61),vec3(.98,.74,.51),day);
  vec3 ambient=skyTint*mix(.24,.59,day)*(.69+.31*sky);
  vec3 shade=vec3(.019,.026,.04)+base*ambient;
  if(tag==${tag.actor}) {
    vec3 right=normalize(vec3(toCamera.z,0.,-toCamera.x)+vec3(.00001,0.,0.));
    vec2 offset=sign(vec2(dot(right,sun),sun.y))*texel;
    float other=texture2D(surfaceTags,at+offset).r*255.;
    float rim=step(.6,abs(other-float(tag)))*step(texture2D(depths,at).r,texture2D(depths,at+offset).r);
    return shade+base*(vec3(.44,.31,.24)*(.52+.48*day)+key*direct*.4)+rim*key*(.17+.39*direct);
  }
  if(tag==${tag.leaf} || tag==${tag.tip} || tag==${tag.meadow}) {
    bool leaf=tag!=${tag.meadow};
    float trans=0.;
    if(tag==${tag.tip}) trans=max(0.,-dot(n,sun))*visibleSun(p+sun*2.*bias)*transmission(p);
    vec3 moss=base*vec3(.61,.56,.69);
    float fleck=mottling(p.xz*3.2+p.y*.8);
    float tip=smoothstep(.44,.86,base.g)*(.27+.73*fleck);
    vec3 cool=vec3(.024,.039,.061)+moss*ambient*(leaf?.72:.97)*(.79+.38*fleck);
    vec3 gold=moss*vec3(1.23,1.06,.83)+tip*vec3(.39,.31,.14);
    return cool+key*gold*(direct*(.44+.56*fleck)+trans*.79);
  }
  if(tag==${tag.stone}) {
    vec2 q=p.xz+vec2(.39,.72)*p.y;
    float m=mottling(q*5.4);
    float seam=abs(fract(.65*q.x+1.5*q.y+m*.68)-.5);
    float chip=.73+.32*m-.31*(1.-smoothstep(.004,.036,seam));
    vec3 rock=mix(base,vec3(.34,.38,.18),smoothstep(.84,1.16,m+.19*n.y));
    return (rock*(ambient+key*direct)+.07*crease*key*step(.18,direct))*chip;
  }
  if(tag==${tag.brass} || tag==${tag.brassRing}) {
    float shine=tag==${tag.brassRing} ? brassHighlight : 1.;
    float glint=smoothstep(.93,.995,dot(n,normalize(sun+toCamera)));
    float strip=smoothstep(.61,.88,reflect(-toCamera,n).y);
    return shade+key*(base*direct+.38*shine*(strip*.36+glint+crease*direct));
  }
  return shade+base*key*direct;
}
vec3 emberAir(vec3 c, vec3 p, float depth, int tag) {
  // Signed distance from the focal plane keeps a moving subject out of the fog.
  float d=max(0.,depth-.79);
  float low=(1.-smoothstep(.2,2.6,p.y))*smoothstep(.3,4.8,d);
  float mist=1.-exp(-d*(.019+.006*d)-low*(.10+.25*mottling(p.xz*vec2(.45,.21)-vec2(phase*.049,0.))));
  float toward=pow(max(0.,-dot(toCamera,sun)),4.);
  vec3 veil=mix(vec3(.103,.149,.245),vec3(.35,.455,.50),daylight);
  veil+=sunTint*toward*daylight*.86;
  float front=tag==${tag.actor} ? 1. : mix(.33,1.,smoothstep(-5.6,-1.2,depth));
  return mix(front*c,veil,mist);
}`;

// Compress lamp cores before storing in the 8-bit lighting target. No floating-point buffers.
export const emberFinish = /* glsl */ `
  if(tag==${tag.water}) {
    // Preserve reflected sparks while cooling the bed and the ambient sky colours.
    float spark=smoothstep(.61,.97,max(base.r,max(base.g,base.b)));
    rgb*=mix(vec3(.48,.47,.53),vec3(.93),spark);
  }
  rgb=emberAir(rgb,p,(z-.5)*depthSpan,tag);
  vec3 peaks=max(rgb-.63,vec3(0.));
  rgb=min(rgb,vec3(.63))+peaks/(1.+2.66*peaks);`;

export const emberGrade = /* glsl */ `
  vec2 edge=at*2.-1.;
  rgb*=1.-.165*dot(edge,edge);
  float value=dot(rgb,vec3(.22,.71,.07));
  float accent=smoothstep(.085,.43,rgb.r-rgb.g)+smoothstep(.11,.32,rgb.g-rgb.r)*smoothstep(.21,.6,rgb.b);
  rgb=mix(vec3(value),rgb,.73+.25*accent);
  rgb*=mix(vec3(.76,.92,1.07),vec3(1.08,1.,.92),smoothstep(.08,.58,value));
  rgb=vec3(.012,.023,.037)+rgb*smoothstep(-.13,.24,value)*1.12;`;
