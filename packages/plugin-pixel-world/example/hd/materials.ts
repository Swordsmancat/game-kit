// The coordinates on a rigidly skinned panel are bone-local. Stone and bark
// use rest positions in metres. No stroke follows the viewer or animation time.
export const materials=/* glsl */ `
float strokeNoise(vec2 q) {
  vec3 t=fract(q.xyx*vec3(.1031,.11369,.13787));
  t+=dot(t,t.yzx+19.19);
  return fract((t.x+t.y)*t.z);
}
vec3 brushwork(vec3 c,int r,vec3 n,vec3 p,vec3 cloth,float key) {
  if(r==P_stone) {
    // Long, broken lines of slate with a short pale return on the chipped edge.
    vec2 plane=abs(n.y)>.65 ? p.xz : vec2(abs(n.x)>abs(n.z)?p.z:p.x,p.y);
    float tilt=key<.5 ? -.43 : .34;
    vec2 q=vec2(plane.x-tilt*plane.y,plane.y+tilt*plane.x);
    q.y+=.036*floor(q.x*3.+key*9.);
    vec2 cell=q*vec2(2.8,4.6)+key*13.;
    float seed=strokeNoise(floor(cell));
    vec2 f=fract(cell);
    float ledge=step(.41,seed)*step(f.x,.42+.44*seed);
    float seam=ledge*step(f.y,.128);
    float lip=ledge*step(.128,f.y)*step(f.y,.245)*step(.27,f.x);
    return c*mix(vec3(1.),vec3(.51,.62,.78),seam)+lip*vec3(.078,.089,.104);
  }
  if(r==P_shade) {
    // On folded blue roofs leave the flat field dark. Only a ridge facing
    // the sky gets a cool reflection; the brass trim carries the warm accent.
    float ridge=step(.32,n.y)*step(.48,n.z-.37*n.x);
    return c*vec3(.73,.85,.94)+ridge*vec3(.012,.046,.049);
  }
  if(r==P_metal || r==P_copper || r==P_inlay) {
    // Turned brass: a narrow polish on alternating flutes, tarnished shoulders.
    float flute=r==P_copper || r==P_inlay ? atan(p.z+.46,p.x-4.14)*7.63944 : (p.x-p.z*.53)*4.1;
    float facet=fract(flute+key*.25);
    float bright=step(.78,facet)*step(-.15,n.y);
    float tarnish=step(facet,.24);
    vec3 shine=vec3(.40,.27,.084);
    return c*(1.-.39*tarnish)+shine*bright;
  }
  if(r==P_bark || r==P_post) {
    // Split a vertical groove at staggered heights; thicker trunks carry knots.
    float u=abs(n.x)>abs(n.z) ? p.z : p.x;
    float y=p.y+.31*key;
    float kink=.15*floor(2.7*sin(4.2*y+u*2.8));
    float stripe=u*10.+kink+key*35.;
    float seed=strokeNoise(vec2(floor(stripe),floor(y*1.45)));
    float dark=step(.55,seed)*step(fract(stripe),.29);
    float light=step(.41,seed)*step(.69,fract(stripe));
    return c*(1.-.58*dark)+vec3(.107,.052,.022)*light;
  }
  if(r==P_cloth || r==P_hood || r==P_trim) {
    // A triangular pleat and a running stitch just behind the turned hem.
    float across=cloth.x+.18*cloth.y;
    float ridge=abs(fract(across*5.2+key*3.)-.5);
    float fold=step(.38,ridge)*step(.02,-cloth.y+.15);
    if(r==P_hood) {
      float along=clamp((cloth.y+.45)*1.67,0.,1.);
      float a=abs(cloth.x+.07+.13*along);
      float b=abs(cloth.x-.12+.08*along);
      fold=max(step(a,.038*(1.-along)),step(b,.033*max(0.,1.-along*1.6)));
    }
    float seam=r==P_hood ? step(abs(cloth.y-.144),.018) : step(fract(cloth.y*4.7),.14);
    float stitch=seam*step(.43,fract((cloth.x+cloth.z)*10.));
    return c*mix(vec3(1.),vec3(.63,.46,.62),fold)+stitch*vec3(.32,.19,.082);
  }
  return c;
}`;
