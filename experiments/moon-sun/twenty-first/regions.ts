import {grid} from '../twentieth/candidates';

// The graph carries two separate tests. Geometry is measured even when the
// paint or light difference is too great to let a colour vote across it.
export const palette=/* glsl */`
uniform sampler2D original,edges;
const ivec2 dir[4]=ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));
int maskAt(ivec2 p){return int(round(texelFetch(edges,p,0).g*255.));}
bool openTo(int mask,int d){return (mask&(1<<d))!=0;}
// Same quantisation as the final OKLab palette in nineteenth/compose.ts.
// Return an existing texel, never an average of palette entries.
ivec3 binOf(vec4 v){return ivec3(round(vec3(v.a*255.,(v.gb-128./255.)*28.)));}
int keyOf(vec4 v){ivec3 c=binOf(v);return 1+c.x+32*(c.y+16)+1024*(c.z+16);}
bool nearTone(vec4 a,vec4 b){
  ivec3 d=abs(binOf(a)-binOf(b));
  return d.x<=2 && max(d.y,d.z)<=2 && d.y+d.z<=2 && abs(a.r-b.r)<.145;
}
`;
export const link=/* glsl */`${grid}${palette}
uniform sampler2D paintNormal;
layout(location=0) out vec4 graph;
vec2 sub(ivec2 p){return vec2(offset(int(round(texelFetch(axisMap,p,0).w*255.))))/3.;}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(zMap,0);
  graph=vec4(0.);
  Sample a=readSample(p);
  float emission=texelFetch(paintNormal,p,0).a;
  if(a.id==0 || emission>.6)return;
  vec3 paint=texelFetch(pigment,p,0).rgb;
  vec4 mainTone=texelFetch(original,p,0);
  int span=0,passable=0;
  for(int i=0;i<4;i++){
    ivec2 q=p+dir[i];
    if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,size)))continue;
    Sample b=readSample(q);
    if(a.id!=b.id || dot(a.n,b.n)<.94 || texelFetch(paintNormal,q,0).a>.6)continue;
    vec2 stepXY=vec2(dir[i])+sub(q)-sub(p);
    vec3 gap=mat3(toWorld)*vec3(stepXY/vec2(size),b.z-a.z)*2.*ppm;
    if(length(gap)>4. || max(abs(dot(gap,a.n)),abs(dot(gap,b.n)))>.26)continue;
    span|=1<<i;
    vec3 d=abs(paint-texelFetch(pigment,q,0).rgb);
    if(max(d.r,max(d.g,d.b))>.18 || texelFetch(ids,p,0).r!=texelFetch(ids,q,0).r ||
       abs(emission-texelFetch(paintNormal,q,0).a)>.08)continue;
    if(nearTone(mainTone,texelFetch(original,q,0)))passable|=1<<i;
  }
  graph=vec4(float(span)/255.,float(passable)/255.,1.,1.);
}`;

// Bounded connected neighbourhood. Each ballot follows a vertical run then
// a horizontal run. A broken link terminates the walk, including at cutouts.
// Eight spokes of a square are not sufficient to detect a two-cell island.
export const collect=/* glsl */`${palette}
uniform sampler2D rows;
uniform bool vertical;
layout(location=0) out vec4 cluster;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 base=texelFetch(original,p,0);
  int mask=maskAt(p);
  cluster=base;
  if(mask==0){cluster.r=1./255.;return;}
  // Each row nominates one observed swatch. Its vote counts only pixels that
  // actually carry that swatch. Ties go to the original centre, then nearer rows.
  int bins[10],mass[10];vec4 tones[10];
  bins[0]=keyOf(base);mass[0]=vertical?0:1;tones[0]=base;
  int count=1,area=0;
  ivec2 q=p;
  for(int i=vertical?0:1;i<=8;i++){
    if(i!=0){
      int axis=(vertical?2:0)+(i>4?1:0);
      if(i==5)q=p;
      if(!openTo(maskAt(q),axis)){if(i>4)break;i=4;continue;}
      q+=dir[axis];
    }
    vec4 v=vertical?texelFetch(rows,q,0):texelFetch(original,q,0);
    int amount=vertical?int(round(v.r*255.)):1;
    if(vertical)v.r=texelFetch(original,q,0).r;
    if(!nearTone(base,v))continue;
    int k=keyOf(v),slot=count;
    for(int j=0;j<count;j++)if(bins[j]==k){slot=j;break;}
    if(slot==count){bins[count]=k;mass[count]=0;tones[count]=v;count++;}
    mass[slot]+=amount;area+=amount;
  }
  int best=0;
  for(int j=1;j<count;j++)if(mass[j]>mass[best])best=j;
  if(vertical && best!=0){
    // A distant majority cannot punch a hole into a different region. Require
    // direct contact, and reduce the local perimeter (cardinal + diagonal).
    int stay=0,join=0,straight=0,diagonal=0;
    for(int d=0;d<4;d++)if(openTo(mask,d)){
      ivec2 a=p+dir[d];int k=keyOf(texelFetch(original,a,0));
      if(k==bins[0]){stay+=2;straight|=1<<d;}
      if(k==bins[best])join+=2;
      if(d>=2)continue;
      for(int t=2;t<4;t++)if(openTo(maskAt(a),t)){
        int b=keyOf(texelFetch(original,a+dir[t],0));
        if(b==bins[0]){stay++;diagonal|=1<<(2*d+t-2);}
        if(b==bins[best])join++;
      }
    }
    bool strand=(straight&3)==3 || (straight&12)==12 || (diagonal&9)==9 || (diagonal&6)==6;
    bool high=abs(binOf(tones[best]).x-binOf(base).x)>1;
    if(strand || join<5 || join<=stay || mass[best]<4 || mass[best]*2<area ||
       (high && (join<8 || stay==0)))best=0;
  }
  cluster=tones[best];cluster.r=float(mass[best])/255.;
}`;
