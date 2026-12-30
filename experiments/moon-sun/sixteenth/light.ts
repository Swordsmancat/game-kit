import type { ShaderMaterial } from 'three';
import { splice } from '../eleventh/study';
import { options } from './study';

const treatment=/* glsl */ `
${options}
bool vegetation(ivec2 part) {
  return part.x==P_grass || part.x==P_leaves || (part.x==P_reed && part.y>192);
}
// Limit the keyline to the near side. Even a one-cell gap to the water or a
// stem remains open, whereas two folds of the same tuft share their pigment.
vec3 plantRim(vec3 c,ivec2 part,float z) {
  float rim=0.;
  for(int i=0;i<4;i++) {
    vec2 q=at+texel*vec2(i==0?-1.:i==1?1.:0.,i==2?-1.:i==3?1.:0.);
    ivec2 other=paperAt(q);
    if(other.x==P_rain || other==part) continue;
    float gap=(texture2D(depths,q).r-z)*depthSpan*ppm;
    if(gap<1.65) continue;
    float weight=other.x==part.x?.18:other.x==P_ground?.12:.50;
    rim=max(rim,weight);
  }
  vec3 dark=mix(vec3(.029,.064,.096),c*.51,.69);
  return mix(c,dark,rim*(1.-.6*smoothstep(.36,.81,valueOf(c))));
}
// One truncated signed-distance smoothing step over a cross on the same
// receiver. d=±.5 at a transition, ±1.5 in a uniform run. Only a narrow
// opening or spur can reverse the centre sign. Never filter the final RGB.
float broadShadow(vec3 p, vec3 n, float z, ivec2 receiver, float centre) {
  bool canopy=receiver.x==P_leaves && (studyMask&G_tone)!=0;
  if((studyMask&G_shadow)==0 || (!canopy && (n.y<.79 || (receiver.x!=P_ground && receiver.x!=P_stone)))) return centre;
  vec3 inset=canopy ? sun*max(.039,2.8*bias) : bias*(n+.4*sun);
  vec3 s=(solarMatrix*vec4(p+inset,1.)).xyz*.5+.5;
  float metre=2./length(vec3(solarMatrix[0].z,solarMatrix[1].z,solarMatrix[2].z));
  float gap=(s.z-texture2D(solarDepth,s.xy).r)*metre;
  if(!canopy && centre==0. && gap<.48) return centre;
  float d=centre-.5;
  float distanceSum=2.*d;
  int same=0;
  for(int i=0;i<4;i++) {
    vec2 stepUV=texel*vec2(i==0?-1.:i==1?1.:0.,i==2?-1.:i==3?1.:0.);
    vec2 q=at+stepUV;
    if(paperAt(q)!=receiver || dot(texture2D(normals,q).xyz*2.-1.,n)<.975) return centre;
    float depth=texture2D(depths,q).r;
    vec3 v=mat3(toWorld)*vec3(stepUV,depth-z)*2.;
    if(canopy ? abs(depth-z)*depthSpan*ppm>4. : abs(dot(n,v))*ppm>.43) return centre;
    vec3 ds=mat3(solarMatrix)*v*.5;
    vec3 a=s+ds,b=a+ds;
    float blocker=(a.z-texture2D(solarDepth,a.xy).r)*metre;
    if(!canopy && blocker>0. && blocker<.48) return centre;
    float nearSign=step(blocker,0.)-.5;
    float farSign=step(b.z,texture2D(solarDepth,b.xy).r)-.5;
    if(nearSign==d) same++;
    if(same>=3) return centre;
    distanceSum+=nearSign*(nearSign==farSign?3.:1.);
  }
  return distanceSum==0. ? centre : step(0.,distanceSum);
}
`;

export function stylize(light:ShaderMaterial) {
  let s=splice(light.fragmentShader,'void main() {',treatment+'\nvoid main() {');
  const start='int kind=kindAt(at);';
  s=splice(s,start,`${start}
  ivec2 patchId=paperAt(at);
  bool leafEdge=(studyMask&G_edge)!=0 && vegetation(patchId);
  bool sharedTone=(studyMask&G_tone)!=0 && vegetation(patchId);`);
  s=splice(s,'if((area==0 ||','if(!sharedTone && (area==0 ||');
  const sun='float lit = visibleSun(p + bias*(n + .4*sun)) * transmission(p);';
  s=splice(s,sun,`float rawSun=visibleSun(p + bias*(n + .4*sun));
  if(sharedTone) rawSun=visibleSun(p+sun*max(.039,2.8*bias));
  float openSun=broadShadow(p,n,z,patchId,rawSun);
  float lit = openSun * transmission(p);`);
  const fill='vec3 fill = mix';
  s=splice(s,fill,`if(openSun!=rawSun) direct=cut(ndl*lit);
  if(sharedTone) {
    // A plane keeps the same family of values across the group. Preserve
    // local lamp colour, cast shadows, contact and the three-quarter turn.
    // Thin tilted leaves cannot use their shared lighting axis as a geometric
    // shadow bias. Sample beyond the blade, still below overhanging branches.
    if(patchId.x==P_leaves) {
      float incidence=mix(.39,.76,step(.81,n.y));
      direct=cut((.78*incidence+.22*ndl)*lit*step(.0,n.y));
    } else direct=cut(ndl*lit*.69);
  }
  ${fill}`);
  s=splice(s,'if(owns) crease=0.;',`if(owns || leafEdge) crease=0.;
  if(leafEdge) occlusion*=.32;`);
  s=splice(s,'if(!owns && !selectedEdge)','if(!leafEdge && !owns && !selectedEdge)');
  s=splice(s,'if(!owns && selectedEdge &&','if(!leafEdge && !owns && selectedEdge &&');
  const panel='if((studyMask & 64)!=0) rgb=panelColor(rgb,base.rgb,lampLight,piece,n);';
  s=splice(s,panel,`${panel}
      if(sharedTone) {
        float plane=step(.62,n.y);
        float crest=piece.x==P_leaves ? plane : .5;
        vec3 shade=mix(vec3(.043,.113,.19),vec3(.095,.245,.199),daylight);
        vec3 green=mix(vec3(.14,.315,.36),vec3(.253,.49,.324),daylight);
        vec3 sunward=mix(vec3(.32,.54,.55),vec3(.716,.815,.369),daylight);
        vec3 field=mix(shade,green,clamp(.19+.41*plane+direct*.4,0.,1.));
        field=mix(field,sunward,smoothstep(.35,.79,direct)*(.49+.51*base.g));
        field*=.73+.47*base.g+.13*crest;
        rgb=mix(rgb,field,(piece.x==P_leaves?.59:.53)*(1.-smoothstep(.04,.32,valueOf(lampLight))));
      }
      `);
  light.fragmentShader=splice(s,'if(owns) rgb=structureEdge',`if(leafEdge) rgb=plantRim(rgb,piece,z);
      else if(owns) rgb=structureEdge`);
}
