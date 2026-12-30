import {grid} from '../twentieth/candidates';

// Work on the receiver plane in light space. Test whether the current side
// belongs to the dilation of a solid interior. A second, opposite core must
// be present before a small lobe is reassigned. Straight threads get a veto.
export const simplify=/* glsl */`${grid}
uniform sampler2D decisions,paintNormal;
uniform highp sampler2D solarDepth;
uniform mat4 solarMatrix;
uniform vec3 sun;
uniform float bias;
layout(location=0) out vec4 result;
bool vote(ivec2 cell,ivec2 delta,float z,vec2 slope){
  return texelFetch(solarDepth,cell+delta,0).r>=z+dot(slope,vec2(delta));
}
bool bitAt(uint row,int x){return (row&(1u<<uint(x)))!=0u;}
bool simplifyAt(ivec2 p,Sample a,bool lit){
  vec4 normal=texelFetch(paintNormal,p,0);
  vec3 n=normalize(normal.xyz*2.-1.);
  float cosine=dot(a.n,sun);
  if(normal.a>.6 || cosine<.3 || dot(n,sun)<.1)return lit;
  vec2 uv=(vec2(p)+.5)/vec2(textureSize(zMap,0));
  vec3 world=(toWorld*vec4(vec3(uv,a.z)*2.-1.,1.)).xyz;
  vec3 s=(solarMatrix*vec4(world+bias*(n+.4*sun),1.)).xyz*.5+.5;
  ivec2 size=textureSize(solarDepth,0),cell=ivec2(s.xy*vec2(size));
  if(s.z<0. || s.z>=1. || any(lessThan(cell,ivec2(5))) || any(greaterThanEqual(cell,size-5)))return lit;
  mat3 rows=transpose(mat3(solarMatrix));
  vec2 slope=-vec2(dot(rows[0],a.n)/dot(rows[0],rows[0]),dot(rows[1],a.n)/dot(rows[1],rows[1]))
    *dot(rows[2],sun)/(vec2(size)*cosine);
  // A boundary must be reachable from the centre. Reject flat interiors early.
  bool border=false;
  for(int j=0;j<8;j++){
    int k=j+(j>=4?1:0);
    ivec2 d=ivec2(k%3-1,k/3-1);
    if(vote(cell,2*d,s.z,slope)!=lit){border=true;break;}
  }
  if(!border)return lit;
  uint region[11];int own=0,local=0;
  for(int y=0;y<11;y++){
    uint row=0u;
    for(int x=0;x<11;x++){
      ivec2 d=ivec2(x-5,y-5);
      if(vote(cell,d,s.z,slope)==lit){
        row|=1u<<uint(x);own++;
        if(max(abs(d.x),abs(d.y))<=2)local++;
      }
    }
    region[y]=row;
  }
  if(local>=12 || own>=55 || !bitAt(region[5],5))return lit;
  // Three-pixel minimum interior. Reconstruct on both polarities; no
  // horizontal-first preference and no feedback from a previously edited cell.
  bool opposite=false;
  for(int y=1;y<=9;y++){
    uint full=region[y-1]&region[y]&region[y+1];
    uint empty=~(region[y-1]|region[y]|region[y+1]);
    uint keep=full&(full<<1u)&(full>>1u);
    if(abs(y-5)<=1 && (keep&112u)!=0u)return lit;
    if(abs(y-5)<=3 && ((empty&(empty<<1u)&(empty>>1u))&508u)!=0u)opposite=true;
  }
  if(!opposite)return lit;
  // Test both axes at slopes -1, -3/4, ... +1, including both rounding
  // phases of a stair step. A long thin slit or pole must not lose its centre.
  for(int axis=0;axis<2;axis++)for(int k=-4;k<=4;k++){
    int support=0;
    for(int j=-4;j<=4;j++){
      if(j==0)continue;
      int lo=(j*k+20)/4,hi=(j*k+23)/4;
      bool hit=axis==0?(bitAt(region[5+j],lo)||bitAt(region[5+j],hi)):
                       (bitAt(region[lo],5+j)||bitAt(region[hi],5+j));
      if(hit)support++;
    }
    if(support>=7)return lit;
  }
  return !lit;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  Sample a=readSample(p);
  result=texelFetch(decisions,p,0);
  if(a.id!=0)result.r=float(simplifyAt(p,a,result.r>.5));
}`;
export const shadowChanges=/* glsl */`
uniform sampler2D decisions,shaped,pigment;
layout(location=0) out vec4 paint;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  float diff=texelFetch(shaped,p,0).r-texelFetch(decisions,p,0).r;
  paint=vec4(diff>0.?vec3(255,205,60)/255.:diff<0.?vec3(175,105,255)/255.:
    vec3(.04+.23*texelFetch(pigment,p,0).g),1.);
}`;
