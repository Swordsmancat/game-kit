import { tags } from './scene';

export const screen = /* glsl */ `
out vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`;

// Both views use the same world-space shadow lookup. Distance along a perspective
// ray is not linear in the depth buffer, so unproject each end before integration.
const space = /* glsl */ `
in vec2 st;
out vec4 frag;
uniform sampler2D zMap, shadowMapSun;
uniform mat4 unproject, toSun;
uniform vec3 eye,sun;
uniform float time, night, rain, wet, mist, reference;
vec3 pointAt(mat4 m,vec2 uv,float z){
  vec4 p=m*vec4(uv*2.-1.,z*2.-1.,1.);
  return p.xyz/p.w;
}
float hash(vec2 q){
  vec3 a=fract(q.xyx*vec3(.1031,.11369,.13787));
  a+=dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z);
}
float shadow(vec3 uv){
  if(max(abs(uv.x-.5),abs(uv.y-.5))>.499) return .45;
  return step(uv.z,texture(shadowMapSun,uv.xy).r);
}
float sunAt(vec3 p,vec3 n){
  vec3 s=(toSun*vec4(p+.023*n+.022*sun,1.)).xyz*.5+.5;
  vec3 d=vec3(.47/vec2(textureSize(shadowMapSun,0)),0.);
  return .25*(shadow(s+d)+shadow(s-d)+shadow(s+vec3(d.x,-d.y,0.))+shadow(s+vec3(-d.x,d.y,0.)));
}
float forwardScatter(vec3 ray){
  float alignment=dot(ray,sun);
  float modern=.35+1.65*pow(max(0.,alignment),6.);
  return mix(modern,1.-.45*abs(alignment),reference);
}
vec3 sky(vec3 ray){
  float glow=pow(max(0.,dot(sun,ray)),5.);
  vec3 dusk=mix(vec3(.39,.46,.46),vec3(1.73,1.02,.36),glow);
  return mix(mix(dusk,vec3(.54,.68,.74),rain),vec3(.11,.19,.36),night);
}
vec3 air(vec3 color,vec3 ray,float dist){
  float a=max(0.,dist-7.);
  float f=1.-exp(-(.012+.021*rain)*a*(.4+.041*a)*mist);
  vec3 farTint=mix(vec3(.23,.21,.23),vec3(.98,.51,.235),.48*forwardScatter(ray));
  farTint=mix(farTint,vec3(.32,.52,.56),reference);
  farTint=mix(mix(farTint,vec3(.38,.49,.55),rain),vec3(.095,.138,.25),night);
  return mix(color,farTint,f);
}`;

export const shafts=space+/* glsl */ `
void main(){
  vec3 ray=pointAt(unproject,st,texture(zMap,st).r)-eye;
  float len=length(ray);
  ray/=len;
  float start=3.2, span=max(0.,min(len,33.)-start);
  vec3 ds=(toSun*vec4(ray,0.)).xyz*.5;
  vec3 src=(toSun*vec4(eye,1.)).xyz*.5+.5;
  float jitter=hash(gl_FragCoord.xy), light=0.;
  for(int i=0;i<36;i++){
    float d=start+span*(float(i)+jitter)/36.;
    float y=eye.y+ray.y*d;
    float haze=(1.-smoothstep(2.5,9.,y)) * smoothstep(3.,10.,d);
    light+=shadow(src+ds*d)*haze;
  }
  frag=vec4(light*span/36.*.068*forwardScatter(ray),len,0.,1.);
}`;

export const lighting=space+/* glsl */ `
uniform sampler2D baseMap,normalMap,kindMap,shaftMap,mirrorMap,mirrorZ;
uniform mat4 unmirror;
uniform vec3 mirroredEye, hero, fire, torch, lantern;
uniform vec4 wall,roof;
uniform vec2 eave;
uniform float wallTop, flamePower, torchPower, rays, wallShadow;
float blockage(vec3 p,vec3 src){
  if(wallShadow==0.) return 1.;
  vec3 d=src-p;
  float pass=1.;
  if(abs(d.z)>.0001){
    float f=(wall.z-p.z)/d.z;
    if(f>.001 && f<1.){
      vec3 q=p+d*f;
      float edge=max(abs(q.x-wall.x)-wall.w,max(wall.y-q.y,q.y-wallTop));
      pass=smoothstep(-.045,.015,edge);
    }
  }
  // The two sloped planes and four uprights come from the lodge framing.
  for(int i=-1;i<=1;i+=2){
    float side=float(i);
    float slope=roof.z*side;
    float denom=d.y+slope*d.z;
    if(abs(denom)>.0001){
      float f=(roof.y-p.y-slope*(p.z-roof.x))/denom;
      vec3 q=p+f*d;
      float run=side*(q.z-roof.x);
      if(f>.0001 && f<1. && run>=0. && run<=roof.w && abs(q.x-wall.x)<eave.y) return 0.;
    }
    for(int j=0;j<2;j++){
      vec2 post=vec2(wall.x+side*wall.w,j==0?wall.z:eave.x);
      float f=clamp(dot(post-p.xz,d.xz)/max(.0001,dot(d.xz,d.xz)),0.,1.);
      vec3 q=p+d*f;
      if(q.y<wallTop+.14 && f>.003) pass*=smoothstep(.093,.14,length(q.xz-post));
    }
  }
  return pass;
}
vec3 bulb(vec3 p,vec3 n,vec3 source,vec3 color,float radius){
  vec3 d=source-p;
  float d2=dot(d,d);
  if(d2>=radius*radius) return vec3(0.);
  float falloff=1.-d2/(radius*radius);
  float face=.24+.76*max(dot(n,d)*inversesqrt(d2+.0001),0.);
  return color*blockage(p,source)*face*falloff*falloff/(.57+.75*d2);
}
vec3 hearth(){return vec3(2.4,.91,.27)*flamePower;}
vec3 hand(){return vec3(1.55,.66,.19)*torchPower;}
vec3 aqua(){return vec3(.095,.82,.74);}
vec3 spill(vec3 p,vec3 n){
  return bulb(p,n,fire,hearth(),4.4)+bulb(p,n,torch,hand(),3.1)+bulb(p,n,lantern,aqua(),2.25);
}
float ripple(vec2 p){
  vec2 q=floor(p*vec2(12.,30.));
  float t=floor(time*12.)/12.;
  float r=sin(q.y*.49+cos(q.x*.33+t)+t*3.)*.48+sin(q.x*.41+q.y*.96-t*2.6)*.36+hash(q)*.42;
  if(rain>.01){
    vec2 tile=p*2.3;
    float phase=fract(t*1.4+hash(floor(tile)));
    float circle=length(fract(tile)-.5);
    r+=rain*(1.-phase)*(1.-smoothstep(0.,.045,abs(circle-.49*phase)))*1.8;
  }
  return r;
}
vec3 streak(vec3 p,vec3 reflection,vec3 lamp,vec3 glow){
  vec3 d=lamp-p;
  float k=max(0.,dot(normalize(d),reflection));
  if(k<.84) return vec3(0.);
  return glow*pow(k,65.)*blockage(p,lamp)/(1.+dot(d,d)*.24);
}
vec3 brook(vec3 p,vec3 ray,float sunlit){
  float r=ripple(p.xz), j=ripple(p.zx+3.);
  vec3 n=normalize(vec3(.062*j,1.,.115*r));
  vec3 reflection=reflect(ray,n);
  vec2 uv=clamp(vec2(1.-st.x,st.y)+vec2(j*.005,r*.025),.001,.999);
  float z=texture(mirrorZ,uv).r;
  vec3 q=pointAt(unmirror,uv,z);
  vec3 refl;
  if(z>.99999) refl=sky(reflection);
  else {
    float open=sunAt(q,sun);
    refl=texture(mirrorMap,uv).rgb*(vec3(.24,.32,.36)+open*vec3(.61,.38,.13)*(1.-rain))*(1.-.78*night);
    refl=air(refl,reflection,length(q-mirroredEye));
  }
  float glint=pow(max(0.,dot(reflection,sun)),54.)*sunlit;
  float fresnel=pow(1.-abs(dot(n,ray)),2.);
  vec3 bed=vec3(.067,.154,.173)*(1.-night*.58)*(.84+.36*r);
  vec3 water=mix(bed,refl,.26+.73*fresnel);
  water+=vec3(1.,.64,.28)*(1.-night)*(1.-rain)*(glint*(.56+1.6*step(.61,r))+.07*sunlit);
  water+=streak(p,reflection,torch,hand())+streak(p,reflection,fire,hearth())+streak(p,reflection,lantern,aqua());
  float d=length(p.xz-hero.xz);
  float arc=fract(d*2.2-time*.97);
  if(hero.y<.02 && d<1.16 && arc<.064) water+=.23*(1.-d*.86);
  return water;
}
// Give silhouettes lighter weight than the receiving surface when upsampling fog.
float beams(float depth){
  vec2 pixel=1./vec2(textureSize(shaftMap,0));
  float weight=0.,sum=0.;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
    vec2 a=texture(shaftMap,st+vec2(i,j)*pixel).rg;
    float k=1./(1.+abs(a.y-depth)*6.+.55*float(i*i+j*j));
    sum+=k*a.x;weight+=k;
  }
  return sum/weight;
}
void main(){
  float z=texture(zMap,st).r;
  vec3 p=pointAt(unproject,st,z);
  float dist=length(p-eye);
  vec3 ray=(p-eye)/dist;
  vec3 color;
  if(z>=.99999) color=sky(ray);
  else {
    vec3 base=texture(baseMap,st).rgb;
    vec4 normals=texture(normalMap,st);
    vec3 n=normalize(normals.xyz*2.-1.);
    int tag=int(texture(kindMap,st).r*255.+.5);
    bool grass=tag==${tags.grass}, leaf=tag==${tags.leaves}, person=tag==${tags.person};
    bool floorMat=tag==${tags.rock}||tag==${tags.ground};
    float direct=sunAt(p,n);
    if(tag==${tags.water}) color=brook(p,ray,direct);
    else {
      float ndl=dot(n,sun);
      float key=.13+.87*max(ndl,0.);
      float skyLight=.78+.22*n.y;
      vec3 ambient=mix(vec3(.31,.395,.455),vec3(.155,.205,.345),night);
      ambient+=rain*vec3(.08,.113,.13);
      vec3 warm=mix(vec3(1.33,.82,.34),vec3(.2,.31,.49),night);
      float power=direct*(1.-.91*rain);
      color=base*ambient*skyLight+vec3(.021,.024,.041);
      if(tag==${tags.timber} || tag==${tags.bark}) color*=.68+.32*smoothstep(.25,.9,p.y);
      if(leaf||grass){
        float transmission=smoothstep(.14,.71,base.g)*(.47+.53*max(0.,-ndl));
        key=.36+.5*abs(ndl);
        color+=vec3(.52,.29,.044)*transmission*power*(1.-night);
      }
      if(person) {
        color+=base*vec3(.48,.36,.28)*(1.-.51*night);
        key=.34;
      }
      color+=base*warm*(key*power);
      color+=spill(p,n)*(base*.89+.125)*(person?.65:1.);
      if(floorMat){
        float damp=max(wet,(1.-smoothstep(0.,.16,p.y))*.8);
        color*=1.-.22*damp;
        vec3 bounce=reflect(ray,normalize(n+vec3(0.,0.,ripple(p.xz)*.12)));
        color+=damp*(.28*power*warm*pow(max(0.,dot(bounce,sun)),14.)+streak(p,bounce,torch,hand())*.42+streak(p,bounce,fire,hearth())*.52);
      }
      if(tag==${tags.lantern}) color+=vec3(.21,1.14,1.03)*normals.a;
      else color=mix(color,base*1.15,normals.a);
    }
    if(!person){
      vec2 offset=(p.xz-hero.xz)*vec2(1.,1.52);
      color*=1.-.67*exp(-dot(offset,offset)*12.)*(1.-smoothstep(.0,.31,abs(hero.y-p.y)));
    }
    color=air(color,ray,dist);
  }
  float volume=rays>0.?beams(dist)*(1.-rain*.89)*mist:0.;
  color+=mix(vec3(1.,.612,.236),vec3(.126,.2,.36),night)*volume;
  frag=vec4(color,1.);
}`;

export const bloom = /* glsl */ `
in vec2 st;
out vec4 frag;
uniform sampler2D source;
uniform vec2 stepSize;
uniform bool threshold;
vec3 tap(float d){
  vec3 rgb=texture(source,st+d*stepSize).rgb;
  return threshold ? max(rgb-.61,vec3(0.)) : rgb;
}
void main(){
  vec3 value=.2*tap(0.);
  for(int i=1;i<=4;i++) value+=(tap(float(i))+tap(-float(i)))*(.2-.04*float(i));
  frag=vec4(value,1.);
}`;
export const finish=/* glsl */ `
in vec2 st;
out vec4 frag;
uniform sampler2D source, glow;
uniform float bloomGain;
void main(){
  vec3 color=texture(source,st).rgb+.54*texture(glow,st).rgb*bloomGain;
  vec2 d=st*2.-1.;
  color*=1.-.23*dot(d,d);
  vec3 shoulder=max(color-.72,vec3(0.));
  color=min(color,vec3(.72))+shoulder/(1.+3.*shoulder);
  frag=vec4(color,1.);
}`;
