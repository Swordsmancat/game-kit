import {choices} from './candidates';

// The previous resolved G-buffer is still intact until the final pass. Test
// membership on both sides so that a newly revealed surface cannot borrow
// the contour of an unrelated object. Never accumulate colour or depth.
export const track=/* glsl */`${choices}
uniform sampler2D paths,lastId,lastNormal;
uniform highp sampler2D lastDepth,transforms;
uniform mat4 lastVP,lastWorld;
uniform bool reuse,advance;
layout(location=0) out vec4 decision;
mat4 motion(int id){
  int row=(id&8388607)>>8;
  return mat4(texelFetch(transforms,ivec2(0,row),0),texelFetch(transforms,ivec2(1,row),0),
              texelFetch(transforms,ivec2(2,row),0),texelFetch(transforms,ivec2(3,row),0));
}
// Compare old cell centres to the projected *same* centre on both sides.
// The selected sub-rays are only used to check the actual surface planes.
vec4 matchSheet(ivec2 p,int index,Sample s,ivec2 axis){
  if(s.id==0 || (advance && s.id>=8388608))return vec4(8.);
  mat4 transform=motion(s.id);
  if(transform[3].w<.5) return vec4(8.);
  vec2 extent=vec2(textureSize(lastId,0));
  vec2 sub=vec2(offset(index))/3.;
  vec3 world=(toWorld*vec4((vec2(p)+.5+sub)/extent*2.-1.,s.z*2.-1.,1.)).xyz;
  vec3 old=(lastVP*transform*vec4(world,1.)).xyz*.5+.5;
  vec2 at=old.xy*extent-sub;
  if(any(lessThan(at,vec2(1.)))||any(greaterThanEqual(at,extent-1.))||distance(at,vec2(p)+.5)>16.)return vec4(8.);
  vec3 normal=normalize(mat3(transform)*s.n);
  vec4 best=vec4(8.);
  for(int i=-1;i<=1;i++){
    ivec2 q=ivec2(at)+axis*i;
    if(key(texelFetch(lastId,q,0).gba)!=s.id) continue;
    vec4 shape=texelFetch(lastNormal,q,0);
    vec3 other=shape.xyz*2.-1.;
    if(dot(normal,other)<.96) continue;
    vec2 d=vec2(q)+.5-at;
    vec2 delta=d+vec2(offset(int(round(shape.a*255.))))/3.-sub;
    float dz=texelFetch(lastDepth,q,0).r-old.z;
    vec3 gap=mat3(lastWorld)*vec3(delta/extent,dz)*2.*ppm;
    if(length(gap)>3. || max(abs(dot(gap,normal)),abs(dot(gap,other)))>.29) continue;
    float cost=length(d);
    if(cost<best.x)best=vec4(cost,dot(d,vec2(axis)),at-vec2(p)-.5);
  }
  return best;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  ivec4 path=ivec4(round(texelFetch(paths,p,0)*255.));
  ivec4 c=counts(p);
  decision=vec4(float(path.x),0.,0.,0.)/255.;
  if(c.w==0) return;
  decision.g=1./255.;
  if(!reuse || c.z+c.w!=9 || path.y==3 || c.w<2)return;
  ivec2 v=facts(p).xy-4;
  ivec2 axis=abs(v.x)>abs(v.y)?ivec2(1,0):ivec2(0,1);
  if(dot(vec2(axis),vec2(v))<0.)axis=-axis;
  Pair edge=pairAt(p,c);
  vec4 a=matchSheet(p,c.x,edge.a,axis),b=matchSheet(p,c.y,edge.b,axis);
  if(max(a.x,b.x)>1.5 || distance(a.zw,b.zw)>.38 || abs(a.y-b.y-1.)>.38) return;
  decision.g=2./255.;
  bool oldB=b.x<a.x;
  bool newB=path.x==c.y;
  decision.b=float(oldB?2:1)/255.;
  // A long fitted run is a stronger constraint than a one-cell history.
  // Independent hysteresis on such cells breaks the step rhythm of the run.
  bool tie=c.w==4 && path.z<9 && (path.z==0 || abs(path.w-128)<11);
  // A negative back-projection along the incoming sheet means that the
  // candidate switch contradicts its motion. Never hold a leading edge
  // through a genuine translation. A tiny, reversible drift gets a deadband.
  vec2 drift=(a.zw+b.zw)*.5;
  float along=dot(drift,vec2(v))*(newB?-1.:1.);
  bool counter=along<-.01 || length(drift)<.075;
  if(tie && counter && oldB!=newB && abs(a.x-b.x)>.38){
    decision.r=float(oldB?c.y:c.x)/255.;decision.a=1.;
  }
}`;
