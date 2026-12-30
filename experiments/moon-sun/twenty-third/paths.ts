import {relation} from '../twenty-second/geometry';

export const paths=/* glsl */`${relation}
uniform sampler2D paintNormal,ages;
uniform bool moving;
const ivec2 dirs[4]=ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));
bool inside(ivec2 p){return all(greaterThanEqual(p,ivec2(0))) && all(lessThan(p,textureSize(zMap,0)));}
float depthAt(ivec2 p){return texelFetch(zMap,p,0).r;}
float gap(ivec2 p,float z){return (depthAt(p)-z)*depthSpan*ppm;}
float hot(ivec2 p){return texelFetch(paintNormal,p,0).a;}
int identity(ivec2 p){return key(texelFetch(ids,p,0).gba);}
// Continue the same pair of surfaces rather than any nearby silhouette.
// The displacement from the tangent is carried over to the next row.
struct Walk {int lengthPx;int shift;int bends;int sum;};
Walk follow(ivec2 p,ivec2 n,ivec2 t,int front,int back){
  Walk w=Walk(0,0,0,0);
  int last=0;
  for(int i=1;i<=7;i++){
    bool found=false;
    for(int k=0;k<3;k++){
      int stepN=k==0?0:k==1?-1:1;
      ivec2 q=p+t*i+n*(w.shift+stepN);
      if(!inside(q) || !inside(q+n) || identity(q)!=front || identity(q+n)!=back)continue;
      if(gap(q+n,depthAt(q))<2.85)continue;
      if(stepN!=0){if(last*stepN<0)w.bends++;last=stepN;}
      w.shift+=stepN;w.lengthPx=i;
      if(i<=3)w.sum+=w.shift;
      found=true;break;
    }
    if(!found)break;
  }
  return w;
}
struct Path {int mask;int span;int age;bool guard;int folds;int axis;int offsetSum;int support;};
Path trace(ivec2 p){
  Path result=Path(0,0,0,false,0,0,0,0);
  Sample a=readSample(p);
  if(a.id==0)return result;
  for(int i=0;i<4;i++){
    ivec2 n=dirs[i],q=p+n;
    if(!inside(q) || gap(q,a.z)<2.85)continue;
    Sample b=readSample(q);
    if(b.id==0)continue;
    if(a.id==b.id && dot(a.n,b.n)>.86){
      vec2 delta=vec2(n)+sub(q)-sub(p);
      vec3 r=mat3(toWorld)*vec3(delta/vec2(textureSize(zMap,0)),b.z-a.z)*2.*ppm;
      if(max(abs(dot(a.n,r)),abs(dot(b.n,r)))<.26+.006*length(r))continue;
    }
    result.mask|=1<<i;
    ivec2 t=ivec2(-n.y,n.x);
    Walk u=follow(p,n,t,a.id,b.id),v=follow(p,n,-t,a.id,b.id);
    int span=1+u.lengthPx+v.lengthPx;
    int age=moving?int(round(texelFetch(ages,p,0)[i]*255.)):0;
    // Tie-break with the same axis on every frame. History can only change
    // confidence, never the orientation or the fitted path itself.
    if(span>result.span){
      result.span=span;result.age=age;result.axis=i;
      result.folds=u.bends+v.bends+int(u.sum*v.sum>0);
      result.offsetSum=u.sum+v.sum;result.support=min(u.lengthPx,v.lengthPx);
    }
    if(hot(q)>.6)result.guard=true;
  }
  result.guard=result.guard || (result.mask&3)==3 || (result.mask&12)==12 || hot(p)>.6;
  return result;
}`;
export const diagnostic=/* glsl */`${paths}
uniform int layer;
layout(location=0) out vec4 result;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  Path line=trace(p);
  vec3 colour=vec3(0.);
  if(line.span>0){
    if(layer==2)colour=line.guard?purple:line.span>=8?mint:gold;
    else colour=!moving?vec3(.55):line.age>=3?mint:line.age==2?gold:purple;
  }
  result=vec4(colour,1.);
}`;
