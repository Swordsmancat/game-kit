import type { ShaderMaterial } from 'three';
import { mask, splice } from '../eleventh/study';
import { createProof as twelfth } from '../twelfth/coverage';
import { stairs } from './stairs';
import { integrate } from './integrate';

// One R8 channel on the native scratch target records which rays can light
// the winning plane. Keep pigment, ink, emission and fixture ID unmodified.
const resolvePlane=/* glsl */ `
uniform int studyMask;
uniform mat4 toWorld;
uniform vec2 texel;
uniform float ppm, depthSpan;
layout(location=3) out float rays;
void main() {
  rays=0.;
  ivec2 p=ivec2(gl_FragCoord.xy);
  if((studyMask & 512)==0) {
    if((studyMask & 32)!=0) originalVote(); else copyCell(p);
    return;
  }
  vec4 ids[5], axes[5];
  float z[5];
  vec3 points[5], ns[5];
  ids[0]=texelFetch(parts,p,0);
  if(piece(ids[0]).x==P_rain) { copyCell(p); return; }
  axes[0]=texelFetch(orientation,p,0);
  z[0]=texelFetch(depths,p,0).r;
  points[0]=vec3(0.);
  ns[0]=normalize(axes[0].xyz*2.-1.);
  for(int j=1;j<=4;j++) {
    ivec2 c=corner(j-1), q=p*2+c;
    ids[j]=texelFetch(fineParts,q,0);
    axes[j]=texelFetch(fineOrientation,q,0);
    z[j]=texelFetch(fineDepths,q,0).r;
    ns[j]=normalize(axes[j].xyz*2.-1.);
    // Relative world points in grid units, including depth on oblique faces.
    points[j]=mat3(toWorld)*vec3((vec2(c)-.5)*texel,2.*(z[j]-z[0]))*ppm;
  }
  int winner=0, owners=0;
  float peak=-1.;
  for(int i=0;i<5;i++) {
    int role=piece(ids[i]).x;
    if(role==P_rain) continue;
    float area=0.;
    int group=0;
    for(int j=0;j<5;j++) {
      // The role, local piece, fixture and original ramp must all match.
      if(ids[i]!=ids[j] || dot(ns[i],ns[j])<.975) continue;
      if(abs(z[i]-z[j])*depthSpan*ppm>2.) continue;
      vec3 d=points[j]-points[i];
      if(max(abs(dot(d,ns[i])),abs(dot(d,ns[j])))>.16) continue;
      group|=1<<j;
      area+=j==0 ? 1.5 : 1.;
    }
    // The native ray already tested this plane. Never attach a neighbour
    // to it transitively through the intermediate normal on a bevel.
    if(i!=0 && (group & 1)!=0) continue;
    // A quarter-cell hit can keep a blade tip against a broad background.
    float priority=role==P_eyes || role==P_sword || role==P_glass ? 4.7 : rankPart(role);
    float score=area*priority;
    if(score>peak || (score==peak && winner!=0 && z[i]<z[winner])) {
      peak=score; winner=i; owners=group;
    }
    if(group==31) break;
  }
  // Keep the centre pigment whenever it is on the selected plane. In
  // particular, one-row water strokes retain their native sample footprint.
  info=ids[winner];
  normal=axes[winner];
  gl_FragDepth=z[winner];
  if(winner==0) base=texelFetch(pigment,p,0);
  else base=texelFetch(finePigment,p*2+corner(winner-1),0);
  rays=float(owners)/255.;
}`;

export function createProof(frame:Parameters<typeof twelfth>[0], target:Parameters<typeof twelfth>[1]) {
  const proof=twelfth(frame,target,{coverage:512,lines:4096});
  const {resolve,tidy}=proof;
  resolve.fragmentShader=splice(resolve.fragmentShader,'void main() {','void originalVote() {')+resolvePlane;
  tidy.fragmentShader=splice(tidy.fragmentShader,'void main() {','void originalLines() {')+stairs;
  function bindLight(light:ShaderMaterial) {
    const {toWorld,texel,depthSpan,ppm}=light.uniforms;
    Object.assign(resolve.uniforms,{studyMask:mask,toWorld,texel,depthSpan,ppm});
    Object.assign(tidy.uniforms,{studyMask:mask,depthSpan,ppm});
    Object.assign(light.uniforms,{
      ownedRays:{value:proof.coverage}, resolvedParts:tidy.uniforms.parts, resolvedDepths:tidy.uniforms.depths,
      fineOrientation:resolve.uniforms.fineOrientation, fineDepths:resolve.uniforms.fineDepths,
    });
    light.fragmentShader=integrate(light.fragmentShader);
  }
  return {...proof,bindLight};
}
