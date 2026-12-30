// The sun map is shared by lit surfaces, air and the reflected view.
export const air=/* glsl */ `
in vec2 st;
out vec4 frag;
uniform sampler2D zMap,solarDepth;
uniform mat4 unproject,toSun;
uniform vec3 eye,sun;
uniform float time,night,rain,wet,mist;
float hash(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
  a+=dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
  vec2 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(cell),hash(cell+vec2(1,0)),f.x),mix(hash(cell+vec2(0,1)),hash(cell+1.),f.x),f.y);
}
vec3 world(mat4 m,vec2 uv,float z){
  vec4 q=m*vec4(uv*2.-1.,z*2.-1.,1.);
  return q.xyz/q.w;
}
float openSky(vec3 u){
  float rim=max(abs(u.x-.5),abs(u.y-.5));
  return mix(step(u.z,texture(solarDepth,u.xy).r),.32,smoothstep(.46,.50,rim));
}
float solar(vec3 p,vec3 n){
  vec3 u=.5*(toSun*vec4(p+.021*n+.029*sun,1.)).xyz+.5;
  vec3 d=vec3(.55/vec2(textureSize(solarDepth,0)),0.);
  return .25*(openSky(u+d)+openSky(u-d)+openSky(u+vec3(d.x,-d.y,0.))+openSky(u+vec3(-d.x,d.y,0.)));
}
float forwardGlow(vec3 ray){return pow(max(0.,dot(ray,sun)),9.);}
vec3 sky(vec3 ray){
  float gap=smoothstep(-.39,.14,ray.y);
  vec3 gold=mix(vec3(.49,.61,.67),vec3(3.7,2.19,.85),gap*forwardGlow(ray));
  return mix(mix(gold,vec3(.59,.66,.7),rain),vec3(.095,.153,.26),night);
}
vec3 haze(vec3 c,vec3 ray,float dist){
  float a=max(0.,dist-6.);
  float f=1.-exp(-(.029+.037*rain)*a*(.34+.06*a)*mist);
  float warmth=forwardGlow(ray)*smoothstep(-.18,.045,ray.y);
  vec3 tint=mix(vec3(.29,.416,.48),vec3(1.86,.94,.34),warmth);
  tint=mix(mix(tint,vec3(.38,.46,.49),rain),vec3(.112,.161,.248),night);
  return mix(c,tint,f);
}
vec3 waterStop(vec3 p){return p.y<0.?mix(eye,p,eye.y/(eye.y-p.y)):p;}
vec3 shaftsTint(){return mix(vec3(1.22,.734,.33),vec3(.104,.19,.322),night)*(1.-rain*.9);}
`;

export const scatter=air+/* glsl */ `
void main(){
  vec3 v=waterStop(world(unproject,st,texture(zMap,st).r))-eye;
  float depth=length(v);
  vec3 dir=v/depth;
  float nearD=1.9,span=max(0.,min(depth,32.)-nearD);
  vec3 src=(toSun*vec4(eye,1.)).xyz*.5+.5;
  vec3 ds=(toSun*vec4(dir,0.)).xyz*.5;
  float jitter=hash(gl_FragCoord.xy),sum=0.,low=0.;
  for(int i=0;i<SAMPLES;i++){
    float d=nearD+span*(float(i)+jitter)/float(SAMPLES);
    vec3 p=eye+dir*d;
    float wisps=noise(p.xz*vec2(.69,.38)+p.y*.6-vec2(time*.056,0.));
    float density=smoothstep(3.,8.,d)*(1.-smoothstep(3.,8.,p.y))*(.55+.91*wisps);
    // A shallow shelf of mist gathers just upstream, with a gap at the fire.
    vec3 q=(p-vec3(1.62,.68,-.82))*vec3(.405,1.1,.83);
    float bank=max(0.,1.-dot(q,q)*.62);
    float valley=smoothstep(2.,6.,-p.z)*(1.-smoothstep(.35,2.1,p.y));
    float fog=(bank*bank*2.37+.24*valley)*(.39+.98*wisps);
    float lit=openSky(src+ds*d);
    low+=fog*(.81+.19*lit);
    sum+=lit*(density+fog*.84);
  }
  float scale=span/float(SAMPLES)*mist;
  frag=vec4(sum*scale*(.019+.18*forwardGlow(dir)),depth,low*scale*.23,1.);
}`;

export const grade=/* glsl */ `
in vec2 st;
out vec4 frag;
uniform sampler2D source,glow,zMap;
uniform float bloomGain,focus,aperture,night,rain,time;
uniform mat4 unproject;
uniform vec3 eye;
void main(){
  vec2 px=1./vec2(textureSize(source,0));
  vec4 p=unproject*vec4(st*2.-1.,texture(zMap,st).r*2.-1.,1.);
  float d=length(p.xyz/p.w-eye);
  float near=1.-smoothstep(.27,.74,d/focus);
  float blur=(near+.38*smoothstep(1.28,2.22,d/focus))*aperture;
  vec3 c=texture(source,st).rgb;
  if(blur>.02){
    vec2 k=px*blur*3.4;
    vec3 taps=texture(source,st+k).rgb+texture(source,st-k).rgb;
    taps+=texture(source,st+vec2(-k.x,k.y)).rgb+texture(source,st+vec2(k.x,-k.y)).rgb;
    taps+=texture(source,st+vec2(k.x,0)).rgb+texture(source,st-vec2(k.x,0)).rgb;
    taps+=texture(source,st+vec2(0,k.y)).rgb+texture(source,st-vec2(0,k.y)).rgb;
    c=mix(c,taps*.125,smoothstep(.0,.87,blur)*.93);
  }
  c+=texture(glow,st).rgb*bloomGain*.33;
  vec2 edge=st*2.-1.;
  c*= (1.-.205*dot(edge,edge))*(1.+night*.08+.06*rain);
  float luma=dot(c,vec3(.22,.71,.07));
  float accent=smoothstep(.085,.43,c.r-c.g)+smoothstep(.11,.32,c.g-c.r)*smoothstep(.21,.6,c.b);
  c=mix(vec3(luma),c,.74+.22*accent);
  c*=mix(vec3(.72,.92,1.08),vec3(1.08,1.,.91),smoothstep(.08,.58,luma));
  c=vec3(.012,.023,.037)+c*smoothstep(-.115,.23,luma)*1.12;
  vec3 highlights=max(c-.64,vec3(0.));
  c=min(c,vec3(.64))+highlights/(1.+2.79*highlights);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy+floor(time*18.),vec2(.06711,.00584))));
  frag=vec4(c+(grain-.5)*.014,1.);
}`;
