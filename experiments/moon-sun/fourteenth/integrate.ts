import { splice } from '../eleventh/study';

const sources=/* glsl */ `
uniform sampler2D ownedRays, resolvedParts, fineOrientation;
uniform highp sampler2D resolvedDepths, fineDepths;
// A stair correction copies one complete axial neighbour. Follow the same
// source (including its depth) before consulting the pre-correction ray set.
ivec2 sourceCell(ivec2 p,float z) {
  vec4 id=texelFetch(surfaceTags,p,0);
  if(texelFetch(resolvedParts,p,0)==id) return p;
  for(int i=0;i<4;i++) {
    ivec2 q=p+ivec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0);
    if(texelFetch(resolvedParts,q,0)==id && texelFetch(resolvedDepths,q,0).r==z) return q;
  }
  return p;
}
`;

// Integrate irradiance before applying the original bands. Keep a single
// surface colour, ambient occlusion, rim and halo at display resolution.
const gather=/* glsl */ `
  vec3 rayPoint[4],rayNormal[4];
  float weight=1.5;
  if(owners>1) {
      weight=(owners & 1)!=0 ? 1.5 : 0.;
      float irradiance=ndl*lit*weight;
      float skyLevel=(n.y*.5+.5)*weight;
      for(int k=0;k<4;k++) {
        if((owners & (2<<k))==0) continue;
        ivec2 q=cell*2+ivec2(k%2,k/2);
        vec2 uv=(vec2(q)+.5)*(.5*texel);
        float depth=texelFetch(fineDepths,q,0).r;
        vec3 point=(toWorld*vec4(vec3(uv,depth)*2.-1.,1.)).xyz;
        vec3 axis=normalize(texelFetch(fineOrientation,q,0).xyz*2.-1.);
        rayPoint[k]=point;
        rayNormal[k]=axis;
        float incidence=dot(axis,sun);
        if(incidence>0.) irradiance+=incidence*visibleSun(point+bias*(axis+.4*sun))*transmission(point);
        skyLevel+=axis.y*.5+.5;
        weight+=1.;
      }
      direct=cut(irradiance/weight);
      sky=cut(skyLevel/weight);
  }`;

const bulbs=/* glsl */ `
    if(owners>1 && d2<(bulbs[j].w+3./ppm)*(bulbs[j].w+3./ppm)) {
      float power=falloff*falloff*(.18+.82*facing)*((owners & 1)!=0 ? 1.5 : 0.);
      for(int k=0;k<4;k++) {
        if((owners & (2<<k))==0) continue;
        vec3 delta=bulbs[j].xyz-rayPoint[k];
        float dist2=dot(delta,delta);
        float fade=max(0.,1.-dist2/(bulbs[j].w*bulbs[j].w));
        float cosine=max(0.,dot(rayNormal[k],delta)*inversesqrt(max(dist2,.0001)));
        power+=fade*fade*(.18+.82*cosine);
      }
      amount=cut(power/weight);
    }`;

export function integrate(source:string) {
  const start=splice(source,'void main() {',sources+'\nvoid main() {');
  const incidence='float ndl = max(dot(n,sun),0.);';
  const point=splice(start,incidence,`
  int owners=1;
  ivec2 cell=ivec2(gl_FragCoord.xy);
  if((studyMask & 512)!=0) {
    cell=sourceCell(cell,z);
    owners=int(texelFetch(ownedRays,cell,0).r*255.+.5);
    if(cell!=ivec2(gl_FragCoord.xy)) p=(toWorld*vec4(vec3((vec2(cell)+.5)*texel,z)*2.-1.,1.)).xyz;
  }
  ${incidence}`);
  const sky='float sky = cut(n.y*.5+.5);';
  const sun=splice(point,sky,sky+(source.includes('* transmission(p)') ? gather : splice(gather,'*transmission(point)','')));
  const amount='float amount = cut(falloff*falloff*(.18+.82*facing));';
  return splice(sun,amount,amount+bulbs);
}
