import {grid} from '../twentieth/candidates';

export const relation=/* glsl */`${grid}
vec2 sub(ivec2 p){return vec2(offset(int(round(texelFetch(axisMap,p,0).w*255.))))/3.;}
// Values are independent of lighting and of the final palette. A depth jump
// alone is not proof of a silhouette on a grazing slope.
int relationAt(ivec2 p,ivec2 q,Sample a,Sample b){
  if(a.id==0 || b.id==0)return 5;
  bool deep=abs(a.z-b.z)*depthSpan*ppm>=2.85;
  if(a.id!=b.id)return deep?4:3;
  vec2 delta=vec2(q-p)+sub(q)-sub(p);
  vec3 gap=mat3(toWorld)*vec3(delta/vec2(textureSize(zMap,0)),b.z-a.z)*2.*ppm;
  if(dot(a.n,b.n)>=.94 && length(gap)<=4. && max(abs(dot(a.n,gap)),abs(dot(b.n,gap)))<=.26)return 0;
  return deep?2:1;
}`;
export const classify=/* glsl */`${relation}
uniform sampler2D paintNormal;
layout(location=0) out vec4 colour;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(ids,0);
  ivec2 r=min(size-1,p+ivec2(1,0)),d=max(ivec2(0),p-ivec2(0,1));
  Sample a=readSample(p);
  colour=vec4(vec2(relationAt(p,r,a,readSample(r)),relationAt(p,d,a,readSample(d)))*42./255.,
    float(a.id!=0 && texelFetch(paintNormal,p,0).a>.6),1.);
}`;
