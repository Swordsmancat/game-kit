// Work on visible piece IDs, not brightness. Walk along an edge and inspect
// two cells either side before advancing or retracting a one-cell step.
export const regularize=/* glsl */ `
ivec2 keyAt(ivec2 p) {
  return piece(texelFetch(parts,clamp(p,ivec2(0),textureSize(parts,0)-1),0));
}
bool protectedMark(int r) {
  return r==P_eyes || r==P_sword || r==P_glass || r==P_trim || r==P_inlay || r==P_rain;
}
bool structural(int r) {
  return r==P_stone || r==P_metal || r==P_copper || r==P_shade || r==P_cloth || r==P_hood || r==P_leaves || r==P_bark || r==P_post;
}
void main() {
  ivec2 p=ivec2(gl_FragCoord.xy), here=keyAt(p);
  if(protectedMark(here.x) || here.x==P_face || here.x==P_lining) {copyCell(p); return;}
  for(int i=0;i<4;++i) {
    ivec2 n=ivec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0);
    ivec2 t=ivec2(-n.y,n.x);
    ivec2 q=p+n, other=keyAt(q);
    if(here==other || protectedMark(other.x) || other.x==P_face || other.x==P_lining) continue;
    if(here.x==other.x && (here.x==P_shade || here.x==P_copper)) continue;
    if(!structural(here.x) && !structural(other.x)) continue;
    // Never bridge the water with a foreground twig or pull the actor through a wall.
    if(keyAt(q+t)!=other || keyAt(q-t)!=other) continue;
    bool l=keyAt(p-t)==other, r=keyAt(p+t)==other;
    bool ll=keyAt(p-2*t)==other, rr=keyAt(p+2*t)==other;
    bool notch=l && r && (ll || rr);
    bool island=keyAt(p-n)==other && (l || r);
    // A singleton in a long 2:1 stair: shift the turn towards the short run.
    bool stair=(l!=r) && ((l && !ll && rr) || (r && !rr && ll));
    if(!notch && !island && !stair) continue;
    if(stair && keyAt(p-n)!=here) continue;
    if(keyAt(p-n)==here && !structural(other.x) && here.x!=P_leaves) continue;
    copyCell(q); return;
  }
  copyCell(p);
}`;
