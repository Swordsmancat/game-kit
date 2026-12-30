import {surface} from './samples';

export const grid=/* glsl */`${surface}
ivec2 offset(int i){return ivec2(i%3,i/3)-1;}
ivec2 ray(ivec2 p,int i){return p*3+1+offset(i);}
`;
// Keep the two largest distinct visible sheets. The centre and then the
// nearest-to-centre sample break equal-area ties, independent of draw order.
export const reduceSamples=/* glsl */`${grid}
layout(location=0) out vec4 choice;
layout(location=1) out vec4 shape;
const int order[9]=int[9](4,1,3,5,7,0,2,6,8);
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  Sample s[9];
  int left=511;
  for(int i=0;i<9;i++) s[i]=readSample(ray(p,i));
  int a=4,b=4,na=0,nb=0;
  ivec2 moment=ivec2(0);
  for(int k=0;k<9 && left!=0;k++){
    int i=order[k];
    if((left&(1<<i))==0) continue;
    int count=0,mask=0;
    ivec2 sum=ivec2(0);
    for(int j=0;j<9;j++) {
      if((left&(1<<j))==0 || !coplanar(s[i],s[j],offset(j)-offset(i))) continue;
      count++;mask|=1<<j;sum+=offset(j);
    }
    left&=~mask;
    if(count>na){b=a;nb=na;a=i;na=count;moment=sum;}
    else if(count>nb){b=i;nb=count;}
  }
  choice=vec4(a,b,na,nb)/255.;
  shape=vec4(vec2(moment+4),0.,0.)/255.;
}`;

export const choices=/* glsl */`${grid}
uniform sampler2D options,shapes;
ivec4 counts(ivec2 p){return ivec4(round(texelFetch(options,p,0)*255.));}
ivec4 facts(ivec2 p){return ivec4(round(texelFetch(shapes,p,0)*255.));}
struct Pair {ivec2 p;ivec4 c;Sample a;Sample b;};
Pair pairAt(ivec2 p,ivec4 c){return Pair(p,c,readSample(ray(p,c.x)),readSample(ray(p,c.y)));}
// Returns the signed fraction of A minus B, in ninths. A different sheet or a
// three-way junction terminates the walk instead of being fitted as a line.
int side(Pair edge,ivec2 q,int idx){
  ivec2 r=ray(q,idx);
  Sample test=readSample(r);
  if(coplanar(edge.a,test,r-ray(edge.p,edge.c.x))) return 1;
  if(coplanar(edge.b,test,r-ray(edge.p,edge.c.y))) return -1;
  return 0;
}
int fraction(Pair edge,ivec2 p){
  ivec4 c=counts(p);
  if(c.z+c.w<9) return 30;
  int a=side(edge,p,c.x);
  if(a==0) return 30;
  if(c.w>0 && side(edge,p,c.y)!=-a) return 30;
  return a*(c.z-c.w);
}
`;

export const connect=/* glsl */`${choices}
layout(location=0) out vec4 link;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  ivec4 c=counts(p);
  link=vec4(float(c.x),0.,0.,0.)/255.;
  if(c.w==0 || any(lessThan(p,ivec2(1))) || any(greaterThanEqual(p,textureSize(options,0)-1))) return;
  Pair edge=pairAt(p,c);
  ivec4 f=facts(p);
  // Broken junctions: retain the projected centre when there is no majority.
  if(c.z+c.w<9){if(c.z<=4)link.r=4./255.;return;}
  bool narrow=false,protect=false;
  if(c.w>=2 && all(greaterThanEqual(p,ivec2(2))) && all(lessThan(p,textureSize(options,0)-2))){
    for(int i=0;i<2;i++){
      ivec2 d=ivec2(1-i,i),n=d.yx;
      int outerL=fraction(edge,p-2*n),outerR=fraction(edge,p+2*n);
      // A thin feature can also be the current winner. In this case a
      // previous frame must not displace it and introduce a new hole.
      if(outerL==-9 && outerR==-9) protect=true;
      if(outerL!=9 || outerR!=9) continue;
      int lo=fraction(edge,p-n),hi=fraction(edge,p+n),here=c.z-c.w;
      if(lo==30 || hi==30 || lo<=here || hi<here) continue;
      int l=fraction(edge,p-d),r=fraction(edge,p+d);
      if(l==30 || r==30) continue;
      // A diagonal thread can leave through a corner. Require support in
      // both adjacent sections without allowing a U-turn at the contact.
      if(max(l,r)<=5 || (fraction(edge,p-d-n)<=5 && min(r,fraction(edge,p+d+n))<=5) ||
         (fraction(edge,p-d+n)<=5 && min(r,fraction(edge,p+d-n))<=5) ||
         (l<=5 && min(fraction(edge,p+d+n),fraction(edge,p+d-n))<=5)) narrow=true;
    }
  }
  int id=narrow && !protect ? c.y : c.x;
  ivec2 v=f.xy-4;
  int axis=abs(v.y)>=abs(v.x)?1:2;
  int positive=axis==1?v.y:v.x;
  if(positive==0) axis=0;
  link=vec4(float(id),float(axis),positive<0?1.:0.,narrow||protect?1.:0.)/255.;
}`;
