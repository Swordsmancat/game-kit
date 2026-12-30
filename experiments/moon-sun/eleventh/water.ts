import type { ShaderMaterial } from 'three';
import { mask, splice } from './study';

// A Voronoi seed lives on the pond. Only the axis of its short brushstroke
// follows the camera. Units along the surface and across it are metres.
const water = /* glsl */ `
vec3 panelWater(vec3 p,vec2 axis,float slope) {
  vec2 pos=p.xz, right=vec2(axis.y,-axis.x);
  float t=phase*waves.x;
  float row=max(.0001,abs(dFdy(dot(pos,axis))));
  const float density=1.75;
  vec2 tile=floor(pos*density);
  float best=4., seed=0.;
  vec2 local=vec2(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
    vec2 id=tile+vec2(x,y);
    vec2 delta=pos*density-id-.13-.74*vec2(cell(id),cell(id+9.4));
    float d=dot(delta,delta);
    if(d<best){best=d;local=delta/density;seed=cell(id+4.7);}
  }
  float along=dot(local,axis), across=dot(local,right);
  float cycle=sin(t*(.74+seed*.48)+seed*39.);
  float reach=(.048+.157*seed)*max(0.,cycle+.27);
  float line=step(abs(along),row*.498)*step(abs(across),reach);
  float wake=step(abs(along-row*2.),row*.47)*step(abs(across+.087),reach*.46)*step(.63,seed);
  // Quantize a broad current into shoals. Sample the reflected bank in short
  // horizontal strips instead of dragging the whole reflection with the wind.
  float depth=bankAt(pos).r;
  float wind=waves.y;
  float pool=field(pos*vec2(.93,1.14)+.071*vec2(cos(t),sin(t)));
  float shelf=1.-smoothstep(.07,2.29,depth+.47*(pool-.5));
  float terrace=floor(.47+4.*shelf)/4.;
  vec3 c=mix(deepWater,shoals,.06+.89*terrace);
  float bankLight=step(.61,pool)+step(.8,pool)-step(pool,.34);
  c*=.94+.09*bankLight;
  // Broad gaps, narrow breaks and the occasional doublet. Phases are local
  // to a ripple, independent of the number of pixels in the reflection.
  float wave=along*(23.+12.*seed)+seed*17.-t*1.24;
  float curl=sin(wave)+.47*sin(2.4*wave+seed*9.)+.26*cos(wave*4.1-t*.31);
  float crest=.09+.28*step(-.16,curl)+.29*step(.68,curl)+.18*step(1.03,curl)+.15*line;
  float bend=.12*floor(6.*sin(wave*.78+seed*6.)+2.7*cos(wave*1.32));
  c+=pondSky*(.053*step(.81,curl)+.036*step(.58,pool))*step(.12,depth);
  if(pondReflection>0.) {
    vec2 mirror=pos+right*bend*(.18+.24*wind);
    vec4 top=bankAt(mirror-axis*slope*4.5);
    vec4 limb=bankAt(mirror-axis*slope*2.9);
    float canopy=max(smoothstep(3.4,5.4,top.b-pondLevel),.81*smoothstep(2.3,4.4,limb.b-pondLevel));
    vec3 tree=mix(vec3(.035,.185,.172),vec3(.71,.39,.16),max(top.a,limb.a));
    vec3 shadow=tree*(.24+.72*pondDay)+vec3(.015,.033,.086);
    c=mix(c,shadow,pondReflection*(.36+.36*waves.z)*floor(canopy*3.+.5)/3.);
  }
  // A broken lip follows the height map. Broad dark areas separate the glints.
  float lip=step(abs(depth-.083-.031*bend),.044)*step(.27,pool);
  c+=vec3(.33,.72,.70)*lip*(.33+.28*step(.7,pool));
  c+=pondSky*((.19+.30*seed)*line+.22*wake);
  float hit=0.;
  if(pondRain>0.) hit=rings(pos,pondRain);
  if(pondRain>1.) hit=max(hit,rings(pos+vec2(7.34,-3.82),pondRain-1.));
  if(pondReflection>0.) {
    // Reuse the real lamp's projected position, tint, falloff and incident-ray
    // occlusion. Band its intensity along each strip, preserving its hue.
    vec3 lamp=glints(p,axis,slope,crest,bend,hit)*pondReflection;
    float l=max(lamp.x,max(lamp.y,lamp.z));
    float steps=.055*step(.034,l)+.115*step(.105,l)+.19*step(.24,l)+.285*step(.46,l)+.35*step(.81,l);
    c+=lamp*(.18+.79*steps/max(.001,l))*(.58+.42*step(-.29,curl));
  }
  return c+vec3(.38,.63,.74)*hit*(.32+.68*min(1.,pondRain));
}`;

export function waterStudy(material:ShaderMaterial) {
  material.uniforms.studyMask=mask;
  material.defines.SURFACE_TAG=8;
  const source=splice(material.fragmentShader,'#define main paintBase','uniform int studyMask;\n#define main paintBase');
  const start='vec3 pondWater(vec3 p,vec2 axis,float slope) {';
  material.fragmentShader=splice(source,start,water+'\n'+start+'\n  if((studyMask & 2)!=0) return panelWater(p,axis,slope);');
}
