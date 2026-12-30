// Compare the two sides of an actual depth break. The contour walk follows
// both rising and falling steps, with either screen axis as the major axis.
export const stairs=/* glsl */ `
uniform int studyMask;
uniform float depthSpan, ppm;
bool keepFeature(int r) {
  return protectedMark(r) || r==P_face || r==P_lining || r==P_post || r==P_shade ||
    r==P_reed || r==P_grass;
}
bool accent(ivec2 p,ivec2 inward) {
  vec3 c=texelFetch(pigment,p,0).rgb;
  vec3 back=texelFetch(pigment,p+inward,0).rgb;
  vec3 luma=vec3(.24,.64,.12);
  vec4 axis=texelFetch(orientation,p,0);
  vec3 bend=axis.xyz-texelFetch(orientation,p+inward,0).xyz;
  return dot(c,luma)>.72 || abs(dot(c-back,luma))>.12 || axis.a>.45 || dot(bend,bend)>.028;
}
// h is the last cell on side a in the previous column. Stop on a corner,
// an opening, a thin return, or a third surface entering the run.
bool followEdge(ivec2 column,ivec2 n,ivec2 a,ivec2 b,inout int h) {
  ivec2 u=column+h*n;
  if(keyAt(u)==b) h--;
  else if(keyAt(u+n)==a) h++;
  u=column+h*n;
  return keyAt(u)==a && keyAt(u+n)==b && keyAt(u-n)==a && keyAt(u+2*n)==b;
}
void main() {
  ivec2 p=ivec2(gl_FragCoord.xy);
  if((studyMask & 4096)==0) {
    if((studyMask & 128)!=0) originalLines(); else copyCell(p);
    return;
  }
  ivec2 a=keyAt(p);
  if(keepFeature(a.x) || any(lessThan(p,ivec2(3))) || any(greaterThanEqual(p,textureSize(parts,0)-3))) {
    copyCell(p); return;
  }
  for(int i=0;i<4;i++) {
    ivec2 n=ivec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0);
    ivec2 q=p+n, b=keyAt(q), t=ivec2(-n.y,n.x);
    if(a==b || keepFeature(b.x)) continue;
    float gap=(texelFetch(depths,q,0).r-texelFetch(depths,p,0).r)*depthSpan*ppm;
    if(abs(gap)<1.25 || !structural(gap>0. ? a.x : b.x)) continue;
    if(keyAt(p-t)!=b && keyAt(p+t)!=b) continue;
    if(keyAt(p-n)!=a || keyAt(p-2*n)!=a || keyAt(q+n)!=b || keyAt(q+2*n)!=b) continue;
    if(accent(p,-n) || accent(q,n)) continue;
    int left=0,right=0,offset=0,excess=0,span=0;
    for(int k=1;k<=5;k++) {
      if(!followEdge(p-k*t,n,a,b,left) || !followEdge(p+k*t,n,a,b,right)) {
        break;
      }
      // A straight discretised edge has |left + right| <= 1 at every
      // distance, regardless of its slope. Only move an outlying turn
      // supported by several spans, never an ordinary alternating stair.
      int drift=left+right;
      if(drift>0 || drift< -3) { span=0; break; }
      span=k;
      offset+=drift;
      if(drift<=-2) excess++;
    }
    if(span>=3 && excess>=2 && offset<=-span-2) { copyCell(q); return; }
  }
  copyCell(p);
}`;
