import {grid} from '../twentieth/candidates';
import {palette} from './regions';

// This pass runs before geometry resolve. The winner is a fine ray while
// the old ID, normal, depth, graph and clean palette are still registered.
export const reproject=/* glsl */`${grid}${palette}
uniform sampler2D selected,oldId,oldAxis,prior;
uniform highp sampler2D oldDepth,transforms;
uniform mat4 lastVP,lastWorld;
uniform bool advance;
layout(location=0) out vec4 predicted;
void main(){
  predicted=vec4(0.);
  ivec2 p=ivec2(gl_FragCoord.xy);
  int index=int(round(texelFetch(selected,p,0).r*255.));
  Sample s=readSample(ray(p,index));
  if(s.id==0 || (advance && s.id>=8388608))return;
  int row=(s.id&8388607)>>8;
  mat4 move=mat4(texelFetch(transforms,ivec2(0,row),0),texelFetch(transforms,ivec2(1,row),0),
                 texelFetch(transforms,ivec2(2,row),0),texelFetch(transforms,ivec2(3,row),0));
  if(move[3].w<.5)return;
  vec2 size=vec2(textureSize(oldId,0)),sub=vec2(offset(index))/3.;
  vec3 world=(toWorld*vec4((gl_FragCoord.xy+sub)/size*2.-1.,s.z*2.-1.,1.)).xyz;
  vec3 prev=(lastVP*move*vec4(world,1.)).xyz*.5+.5;
  vec2 xy=prev.xy*size-sub;
  if(any(lessThan(xy,vec2(1.))) || any(greaterThanEqual(xy,size-1.)) || distance(xy,gl_FragCoord.xy)>16.)return;
  ivec2 q=ivec2(xy);
  if(key(texelFetch(oldId,q,0).gba)!=s.id)return;
  vec4 plane=texelFetch(oldAxis,q,0);
  vec3 normal=normalize(mat3(move)*s.n),other=plane.rgb*2.-1.;
  if(dot(normal,other)<.965)return;
  vec2 delta=vec2(q)+.5+vec2(offset(int(round(plane.a*255.))))/3.-prev.xy*size;
  vec3 gap=mat3(lastWorld)*vec3(delta/size,texelFetch(oldDepth,q,0).r-prev.z)*2.*ppm;
  if(length(gap)>3. || max(abs(dot(gap,normal)),abs(dot(gap,other)))>.25)return;
  int mask=maskAt(q),support=0;
  vec4 old=texelFetch(prior,q,0);
  for(int d=0;d<4;d++)if(openTo(mask,d)&&keyOf(texelFetch(prior,q+dir[d],0))==keyOf(old))support++;
  if(support<2)return;
  // Store motion direction as well as the matched label. Never let a trailing
  // edge stay behind simply because the nearest old texel contains that tone.
  vec2 drift=xy-(vec2(q)+.5);
  int forbid=0;
  for(int d=0;d<4;d++){
    if(dot(drift,vec2(dir[d]))<.56*length(drift) || !openTo(mask,d) ||
       keyOf(texelFetch(prior,q+dir[d],0))!=keyOf(old))forbid|=1<<d;
  }
  predicted=vec4(float(forbid+1)/255.,old.gba);
}`;

// A previous label only breaks a tie between connected current swatches.
// The prior is always the previous *untracked* result, limiting feedback to
// one interval even during a prolonged drag.
export const stabilise=/* glsl */`${palette}
uniform sampler2D clean,projected;
layout(location=0) out vec4 result;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 here=texelFetch(clean,p,0),history=texelFetch(projected,p,0);
  int a=keyOf(here),b=keyOf(history),mask=maskAt(p);
  result=here;
  if(history.r==0. || a==b || mask==0)return;
  int forbid=int(round(history.r*255.))-1;
  vec4 alt=here;
  int own=0,votes=0,consensus=0;
  for(int d=0;d<4;d++)if(openTo(mask,d)){
    ivec2 q=p+dir[d];
    vec4 peer=texelFetch(clean,q,0),prev=texelFetch(projected,q,0);
    if(keyOf(peer)==a)own|=1<<d;
    if(keyOf(peer)==b && !openTo(forbid,d) && openTo(mask,d^1) &&
       keyOf(texelFetch(clean,p-dir[d],0))==a){alt=peer;votes++;}
    if(prev.r>0. && keyOf(prev)==b)consensus++;
  }
  if(votes==0 || consensus<2 || (own&3)==3 || (own&12)==12)return;
  vec4 raw=texelFetch(original,p,0);
  alt.r=raw.r;
  if(!nearTone(raw,alt) || abs(binOf(here).x-binOf(alt).x)>1)return;
  float target=raw.r*15.;
  float extra=abs(target-float(binOf(alt).x))-abs(target-float(binOf(here).x));
  if(extra<.34)result=alt;
}`;
