import {paths} from './paths';

// R multiplies the source stroke. G marks an eligible interior bank.
// B supplies the inward stroke floor. A identifies the outer bank and direction.
export const ribbon=/* glsl */`${paths}
layout(location=0) out vec4 line;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  Path path=trace(p);
  line=vec4(1.,0.,0.,0.);
  if(path.guard || depthAt(p)>=1.)return;
  if(path.mask==0){
    // A grazing receiver can have a large raw depth step even on a single
    // plane. Only mark a possible second row directly inside a real bank.
    float z=depthAt(p);
    for(int i=0;i<4;i++){
      ivec2 q=p+dirs[i],r=q+dirs[i];
      if(inside(r) && abs(gap(q,z))<1.4 && gap(r,z)>=2.85 && identity(q)==identity(p)){
        line.g+=float(1<<i)/255.;
      }
    }
    return;
  }
  ivec2 n=dirs[path.axis];
  vec3 diff=abs(texelFetch(pigment,p,0).rgb-texelFetch(pigment,p+n,0).rgb);
  float separate=smoothstep(.095,.38,max(diff.r,max(diff.g,diff.b)));
  float strength=smoothstep(3.,10.,float(path.span));
  float preserve=max(separate,strength);
  float fragile=1.-preserve;
  float scale=1.-fragile*.54;
  // Limit historical influence to a local reversal flanked by two banks.
  // A new silhouette, a regular stair and a stable short line keep their ink.
  bool unsettled=moving && path.age<3 && path.support>=2 && path.folds>0;
  if(path.folds>0){
    float discount=unsettled?.26:.14;
    scale*=1.-discount*float(min(2,path.folds))*(1.-separate);
  }
  line.r=scale;line.a=float(path.axis+1)/255.;
  // The symmetric six-sample sum estimates the intercept independently of
  // the slope. Keep a monotone staircase and an isolated intentional corner.
  if(unsettled || path.support<3 || path.span<8 || path.offsetSum> -4 || path.folds==0)return;
  ivec2 inner=p-n;
  if(!inside(inner) || !inside(inner-n) || hot(inner)>.6)return;
  Sample a=readSample(p),b=readSample(inner);
  if(relationAt(p,inner,a,b)!=0 || identity(inner-n)!=a.id || abs(gap(inner-n,a.z))>2.5)return;
  line=vec4(scale*.35,0.,.74,float(path.axis+1)/255.);
}`;

// A stroke can move inside its own continuous surface only. A thin feature
// or a second contour in the destination cell takes precedence.
export const rebuild=/* glsl */`
uniform sampler2D strokes;
uniform bool drawInk,inspectInk;
float rebuilt(float original){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 line=texelFetch(strokes,p,0);
  float strength=original*line.r;
  if(line.g>0.){
    float floorInk=0.;
    int eligible=int(round(line.g*255.));
    for(int i=0;i<4;i++){
      if((eligible&(1<<i))==0)continue;
      ivec2 n=i==0?ivec2(1,0):i==1?ivec2(-1,0):i==2?ivec2(0,1):ivec2(0,-1);
      ivec2 q=clamp(p+n,ivec2(0),textureSize(strokes,0)-1);
      vec4 candidate=texelFetch(strokes,q,0);
      if(int(round(candidate.a*255.))!=i+1)continue;
      strength=original*.48;
      floorInk=max(floorInk,candidate.b*texelFetch(decisions,q,0).b);
    }
    strength=max(strength,floorInk);
  }
  return strength;
}`;
