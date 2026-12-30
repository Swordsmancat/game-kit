import {palette} from './regions';

// Follow both banks of a two-colour step along its tangent. Compare the
// centre to the line through supported crossings on either side. Ambiguous
// junctions, ends and thin strands are not straightened.
export const tidy=/* glsl */`${palette}
uniform sampler2D groups;
layout(location=0) out vec4 result;
int tone(ivec2 p){return keyOf(texelFetch(groups,p,0));}
int retreat(ivec2 p,int n,int t,int a,int b){
  int score=0;
  for(int i=1;i<=3;i++){
    if(!openTo(maskAt(p),t))return -1;
    p+=dir[t];
    int mask=maskAt(p),k=tone(p);
    if(k==b && openTo(mask,n^1) && tone(p-dir[n])==a)score++;
    else if(k!=a || !openTo(mask,n) || tone(p+dir[n])!=b)return -1;
  }
  return score;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 start=texelFetch(groups,p,0),base=texelFetch(original,p,0);
  result=start;
  int mask=maskAt(p),a=keyOf(start);
  if(mask==0)return;
  int occupied=0,friendMask=0;
  for(int i=0;i<4;i++)if(openTo(mask,i)){
    occupied++;
    if(tone(p+dir[i])==a)friendMask|=1<<i;
  }
  if(occupied<3 || (friendMask&3)==3 || (friendMask&12)==12)return;
  for(int n=0;n<4;n++){
    if(!openTo(mask,n)||openTo(friendMask,n))continue;
    ivec2 q=p+dir[n];vec4 alt=texelFetch(groups,q,0);
    int b=keyOf(alt);
    if(!nearTone(base,texelFetch(original,q,0)))continue;
    alt.r=base.r;
    if(!nearTone(base,alt))continue;
    int t=2-(n&2);
    bool left=openTo(mask,t) && tone(p+dir[t])==b;
    bool right=openTo(mask,t+1) && tone(p+dir[t+1])==b;
    // An island or the tip of a lobe must be surrounded by the same bin.
    bool erase=left && right && (friendMask==0 || !openTo(maskAt(q),n) || tone(q+dir[n])==b);
    if(erase && friendMask==0){
      if(abs(binOf(alt).x-binOf(base).x)>1)return;
      // A diagonal strand can have no direct same-colour neighbour.
      for(int i=0;i<2;i++){
        if(openTo(mask,0) && openTo(mask,1) && openTo(maskAt(p+dir[0]),i+2) && openTo(maskAt(p+dir[1]),3-i) &&
          tone(p+dir[0]+dir[i+2])==a && tone(p+dir[1]+dir[3-i])==a)return;
      }
    }
    if(!erase && openTo(friendMask,n^1) && occupied==4){
      int l=retreat(p,n,t,a,b),r=retreat(p,n,t+1,a,b);
      erase=l>0 && r>0 && l+r>=4;
    }
    if(erase){result=texelFetch(groups,q,0);return;}
  }
}`;
