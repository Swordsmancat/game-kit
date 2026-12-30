// The camera, reflected camera and the air pass all sample the same sunlight field.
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
float forwardGlow(vec3 ray){return pow(max(0.,dot(ray,sun)),4.);}
vec3 sky(vec3 ray){
  vec3 gold=mix(vec3(.78,.51,.31),vec3(2.6,1.8,.75),forwardGlow(ray));
  return mix(mix(gold,vec3(.67,.73,.74),rain),vec3(.128,.20,.35),night);
}
vec3 haze(vec3 c,vec3 ray,float dist){
  float a=max(0.,dist-9.);
  float f=1.-exp(-(.012+.022*rain)*a*(.44+.044*a)*mist);
  vec3 tint=mix(vec3(.255,.212,.198),vec3(1.17,.615,.185),forwardGlow(ray));
  tint=mix(mix(tint,vec3(.38,.46,.49),rain),vec3(.104,.146,.246),night);
  return mix(c,tint,f);
}
vec3 waterStop(vec3 p){return p.y<0.?mix(eye,p,eye.y/(eye.y-p.y)):p;}
vec3 shaftsTint(){return mix(vec3(1.,.666,.31),vec3(.121,.197,.344),night)*(1.-rain*.91);}
`;

export const scatter=air+/* glsl */ `
void main(){
  vec3 v=waterStop(world(unproject,st,texture(zMap,st).r))-eye;
  float depth=length(v);
  vec3 dir=v/depth;
  float nearD=4.2,span=max(0.,min(depth,34.)-nearD);
  vec3 src=(toSun*vec4(eye,1.)).xyz*.5+.5;
  vec3 ds=(toSun*vec4(dir,0.)).xyz*.5;
  float jitter=hash(gl_FragCoord.xy),sum=0.;
  for(int i=0;i<SAMPLES;i++){
    float d=nearD+span*(float(i)+jitter)/float(SAMPLES);
    vec3 p=eye+dir*d;
    float density=smoothstep(4.5,11.,d)*(1.-smoothstep(3.,9.,p.y));
    density*=.64+.78*noise(p.xz*.35+p.y*.16-vec2(time*.031,0.));
    sum+=openSky(src+ds*d)*density;
  }
  float beam=sum*span/float(SAMPLES);
  frag=vec4(beam*(.016+.095*forwardGlow(dir))*mist,depth,0.,1.);
}`;

export const grade=/* glsl */ `
in vec2 st;
out vec4 frag;
uniform sampler2D source,glow,zMap;
uniform float bloomGain,focus,aperture,night,rain;
uniform mat4 unproject;
uniform vec3 eye;
void main(){
  vec2 px=1./vec2(textureSize(source,0));
  vec4 p=unproject*vec4(st*2.-1.,texture(zMap,st).r*2.-1.,1.);
  float d=length(p.xyz/p.w-eye);
  float blur=(1.-smoothstep(.29,.62,d/focus))*aperture;
  vec3 c=texture(source,st).rgb;
  if(blur>.02){
    vec2 k=px*1.55*blur;
    vec3 near=.25*(texture(source,st+k).rgb+texture(source,st-k).rgb+texture(source,st+vec2(-k.x,k.y)).rgb+texture(source,st+vec2(k.x,-k.y)).rgb);
    c=mix(c,near,blur*.69);
  }
  c+=texture(glow,st).rgb*bloomGain*.44;
  vec2 edge=st*2.-1.;
  c*= (1.-.174*dot(edge,edge))*(1.+night*.07+.055*rain);
  vec3 over=max(c-.69,vec3(0.));
  c=min(c,vec3(.69))+over/(1.+2.87*over);
  frag=vec4(c,1.);
}`;
