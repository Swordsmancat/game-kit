import {choices} from './candidates';

// Follow a pair of *surfaces*, not an object outline supplied by the scene.
// In a cross section, integrated signed coverage estimates the edge position
// even between two grid rows. A fitted path can only change a contested cell.
export const contour=/* glsl */`${choices}
uniform sampler2D links;
uniform int reach;
layout(location=0) out vec4 path;
struct Arc {float sum;float weighted;float second;float square;float last;float first;int length;};
Arc follow(Pair edge,ivec2 tangent,ivec2 normal,float center){
  Arc run=Arc(0.,0.,0.,0.,center,0.,0);
  float velocity=0.;
  ivec2 extent=textureSize(options,0)-1;
  for(int i=1;i<=reach;i++){
    int row=int(floor(run.last+velocity+.5));
    ivec2 q=edge.p+tangent*i+normal*row;
    if(any(lessThan(q,ivec2(1))) || any(greaterThanEqual(q,extent))) break;
    int mid=fraction(edge,q);
    if(mid==30) break;
    // Check both sides. Stop at a new sheet, a hole, or a reversed edge.
    int bottom=fraction(edge,q-normal),top=fraction(edge,q+normal);
    if(bottom==30 || top==30 || bottom<mid || top>mid || bottom-top<8) break;
    float h=float(row)+float(bottom+mid+top)/18.;
    float slope=h-run.last;
    if(abs(slope)>1.02 || (i>1 && abs(slope-velocity)>.69)) break;
    if(i<=3) run.first=(h-center)/float(i);
    if(i>3 && (abs(slope-run.first)>.66 || slope*run.first<-.08)) break;
    velocity=i==1?slope:mix(velocity,slope,.55);
    run.length=i;run.last=h;run.sum+=h;run.weighted+=h*float(i);run.second+=h*float(i*i);run.square+=h*h;
  }
  return run;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  ivec4 c=counts(p),info=ivec4(round(texelFetch(links,p,0)*255.));
  path=vec4(float(info.x),info.w>0?3.:0.,0.,0.)/255.;
  if(info.y==0 || info.w!=0 || c.w<2) return;
  Pair edge=pairAt(p,c);
  ivec2 t=info.y==1?ivec2(1,0):ivec2(0,1);
  ivec2 n=t.yx*(info.z==1?1:-1);
  float h=float(c.z-c.w)/18.;
  Arc a=follow(edge,-t,n,h),b=follow(edge,t,n,h);
  if(a.length<2 || b.length<2 || abs(a.first+b.first)>.36) return;
  // Fit the whole span in the orthogonal basis 1, u, u² - mean(u²),
  // where u is the distance to the span midpoint. This also works when
  // a junction truncates just one of the two walks.
  float count=float(a.length+b.length+1),mid=float(b.length-a.length)*.5;
  float variance=(count*count-1.)/12.;
  float fourth=(count*count-4.)*variance/15.;
  float avg=(a.sum+h+b.sum)/count,xy=(b.weighted-a.weighted)/count;
  float m=(xy-mid*avg)/variance;
  float bend=((a.second+b.second)/count-2.*mid*xy+(mid*mid-variance)*avg)/fourth;
  float residual=(a.square+b.square+h*h)/count-avg*avg-m*m*variance;
  if(bend*bend*fourth<.001) bend=0.;
  residual-=bend*bend*fourth;
  float intercept=avg-m*mid+bend*(mid*mid-variance);
  if(residual>.038 || abs(bend)>.061 || abs(intercept-h)>.285 || abs(m-2.*mid*bend)>1.02) return;
  bool swap=intercept<-.014 && c.w>=3;
  path=vec4(float(swap?c.y:c.x),float(swap?4:info.y),count,clamp(round(128.+intercept*180.),0.,255.))/255.;
}`;
