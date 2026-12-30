import {grid} from '../twentieth/candidates';

// One byte per oriented near-to-far pair. A zero is not an edge, a one
// starts a track. The previous resolved geometry still exists at this step.
export const accumulate=/* glsl */`${grid}
uniform sampler2D selected,oldId,oldAxis,ages;
uniform highp sampler2D oldDepth,transforms;
uniform mat4 lastVP,lastWorld;
uniform bool reuse,advance;
layout(location=0) out vec4 age;
struct Projection{vec3 pixel;vec3 normal;};
bool project(ivec2 p,int choice,Sample s,vec2 size,out Projection result){
  if(s.id==0 || (advance && s.id>=8388608))return false;
  int y=(s.id&8388607)>>8;
  mat4 move=mat4(texelFetch(transforms,ivec2(0,y),0),texelFetch(transforms,ivec2(1,y),0),
                 texelFetch(transforms,ivec2(2,y),0),texelFetch(transforms,ivec2(3,y),0));
  if(move[3].w<.5)return false;
  vec2 centre=vec2(p)+.5+vec2(offset(choice))/3.;
  vec4 world=toWorld*vec4(centre/size*2.-1.,s.z*2.-1.,1.);
  vec3 prev=(lastVP*move*world).xyz*.5+.5;
  result=Projection(vec3(prev.xy*size,prev.z),normalize(mat3(move)*s.n));
  return distance(centre,result.pixel.xy)<16. && all(greaterThanEqual(result.pixel.xy,vec2(1.))) && all(lessThan(result.pixel.xy,size-1.));
}
bool aligned(ivec2 p,int id,Projection a,vec2 size){
  if(key(texelFetch(oldId,p,0).gba)!=id)return false;
  vec4 plane=texelFetch(oldAxis,p,0);
  vec3 n=plane.rgb*2.-1.;
  if(dot(a.normal,n)<.93)return false;
  vec2 delta=vec2(p)+.5+vec2(offset(int(round(plane.w*255.))))/3.-a.pixel.xy;
  if(dot(delta,delta)>2.56)return false;
  vec3 gap=mat3(lastWorld)*vec3(delta/size,texelFetch(oldDepth,p,0).r-a.pixel.z)*2.*ppm;
  return dot(gap,gap)<12.25 && max(abs(dot(gap,a.normal)),abs(dot(gap,n)))<.34;
}
int choiceAt(ivec2 p){return int(round(texelFetch(selected,p,0).r*255.));}
const ivec2 dirs[4]=ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));
void main(){
  vec4 lengths=vec4(0.);
  ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(selected,0);
  int first=choiceAt(p);
  ivec2 nearRay=ray(p,first);
  float z=texelFetch(zMap,nearRay,0).r;
  if(z>=1.){age=lengths;return;}
  for(int d=0;d<4;d++){
    ivec2 n=dirs[d],q=clamp(p+n,ivec2(0),size-1);
    int other=choiceAt(q);
    ivec2 farRay=ray(q,other);
    float depth=texelFetch(zMap,farRay,0).r;
    if((depth-z)*depthSpan*ppm<2.85 || depth>=1.)continue;
    Sample a=readSample(nearRay),b=readSample(farRay);
    if(coplanar(a,b,farRay-nearRay))continue;
    lengths[d]=1./255.;
    if(!reuse)continue;
    Projection left,right;
    if(!project(p,first,a,vec2(size),left) || !project(q,other,b,vec2(size),right))continue;
    ivec2 centre=ivec2((left.pixel.xy+right.pixel.xy-vec2(n))*.5);
    for(int i=0;i<5;i++){
      ivec2 old=centre+(i==0?ivec2(0):dirs[i-1]);
      if(any(lessThan(min(old,old+n),ivec2(0))) || any(greaterThanEqual(max(old,old+n),size)))continue;
      float last=texelFetch(ages,old,0)[d];
      if(last==0. || !aligned(old,a.id,left,vec2(size)) || !aligned(old+n,b.id,right,vec2(size)))continue;
      lengths[d]=min(8./255.,last+1./255.);break;
    }
  }
  age=lengths;
}`;
