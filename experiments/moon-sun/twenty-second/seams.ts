import {relation} from './geometry';
import {solar} from './zones';

// Measure the continuation of the near bank in both tangent directions.
// Allow one-pixel stair steps and require a depth break of the same sign.
export const seam=/* glsl */`
const ivec2 dirs[4]=ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));
ivec2 safe(ivec2 p){return clamp(p,ivec2(0),textureSize(zMap,0)-1);}
float dz(ivec2 p,float z){return (texelFetch(zMap,safe(p),0).r-z)*depthSpan*ppm;}
float run(ivec2 p,ivec2 n,ivec2 t,Sample a){
  int shift=0;
  for(int j=1;j<=4;j++){
    bool found=false;
    for(int k=0;k<3;k++){
      int next=shift+(k==0?0:k==1?-1:1);
      ivec2 q=safe(p+t*j+n*next);
      Sample b=readSample(q);
      if(b.id!=a.id || abs(b.z-a.z)*depthSpan*ppm>2.+float(j)*1.6)continue;
      if(dz(q+n,b.z)<2.85)continue;
      shift=next;found=true;break;
    }
    if(!found)return float(j-1);
  }
  return 4.;
}
float similarity(ivec2 p,ivec2 q){
  if(texelFetch(paintNormal,q,0).a>.6)return 0.;
  vec3 d=abs(texelFetch(pigment,p,0).rgb-texelFetch(pigment,q,0).rgb);
  float distanceRGB=max(d.r,max(d.g,d.b));
  bool sameMaterial=texelFetch(ids,p,0).r==texelFetch(ids,q,0).r;
  return 1.-smoothstep(.045,sameMaterial?.31:.155,distanceRGB);
}
// No colour or geometry is shared across a seam. Only redundant incident
// darkening and strokes are attenuated. Always keep unsupported thin rods.
vec2 continuity(ivec2 p,Sample a,float emission){
  if(emission>.6)return vec2(1.);
  float inkWeight=0.,contact=0.;int nearMask=0;
  for(int i=0;i<4;i++){
    ivec2 n=dirs[i],t=ivec2(-n.y,n.x),q=safe(p+n);
    float jump=dz(q,a.z);
    Sample b=readSample(q);
    if(relationAt(p,q,a,b)==0)continue;
    if(jump>=2.85){
      nearMask|=1<<i;
      if(texelFetch(zMap,q,0).r>=1.){inkWeight=1.;continue;}
      float agree=similarity(p,q);
      if(agree==0.){inkWeight=1.;continue;}
      float span=run(p,n,t,a)+run(p,n,-t,a);
      float support=smoothstep(2.,6.,span);
      inkWeight=max(inkWeight,1.-.94*agree*(1.-support));
    }else if((jump< -1.8 && jump> -1.2*ppm) || (abs(jump)<2.85 && dot(a.n,b.n)<.9)){
      float agree=similarity(p,q);
      float depth=smoothstep(2.,12.,abs(jump));
      contact=max(contact,mix(.22,1.,max(1.-agree,depth)));
    }
  }
  if((nearMask&3)==3 || (nearMask&12)==12)inkWeight=1.;
  if(nearMask==0){
    // The optional second row of ink lies one texel inside the silhouette.
    inkWeight=1.;
    for(int i=0;i<4;i++){
      ivec2 q=safe(p+dirs[i]),r=safe(q+dirs[i]);
      if(abs(dz(q,a.z))<=1.4 && dz(r,a.z)>=9. && readSample(q).id==a.id)
        inkWeight=min(inkWeight,1.-.46*similarity(q,r));
    }
  }
  return vec2(inkWeight,contact==0.?1.:contact);
}`;

export const organise=/* glsl */`${relation}${solar}
uniform sampler2D paintNormal;
uniform bool lightOn,bridgeOn;
${seam}
layout(location=0) out vec4 decisions;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  Sample a=readSample(p);
  if(a.id==0){decisions=vec4(1.);return;}
  vec4 surface=texelFetch(paintNormal,p,0);
  vec2 sunTest=lightOn?visibility(p,a,normalize(surface.xyz*2.-1.),surface.a):vec2(1.);
  vec2 weights=bridgeOn?continuity(p,a,surface.a):vec2(1.);
  decisions=vec4(sunTest,weights);
}`;
export const inspect=/* glsl */`
uniform sampler2D decisions,pigment;
uniform highp sampler2D zMap;
uniform int probe;
layout(location=0) out vec4 result;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 data=texelFetch(decisions,p,0);
  vec3 rgb=vec3(.05+dot(texelFetch(pigment,p,0).rgb,vec3(.07,.16,.05)));
  if(probe==7)rgb=mix(vec3(.08,.17,.3),vec3(1.,.78,.36),data.x);
  else if(probe==8){
    if(data.w<1.)rgb=vec3(.68,.4,1.);
    if(data.z<1.)rgb=vec3(.14,.86,.78);
    if(data.w<1. && data.z<1.)rgb=vec3(1.,.79,.32);
  }else{
    if(data.z<1. || data.w<1.)rgb=vec3(.14,.86,.78);
    if(data.x!=data.y)rgb=data.x>.5?vec3(1.,.8,.2):vec3(.7,.42,1.);
  }
  result=vec4(texelFetch(zMap,p,0).r>=1.?vec3(0.):rgb,1.);
}`;
