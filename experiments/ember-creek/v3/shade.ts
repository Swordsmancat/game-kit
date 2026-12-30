import { tags } from '../scene';
import { air } from './air';
import { brook } from './water';

const lighting=/* glsl */ `
uniform vec3 fire,torch,lantern,hero;
uniform vec4 wall,roof;
uniform vec2 eave;
uniform float wallTop,flamePower,torchPower;
uniform bool block;
float visibility(vec3 p,vec3 lamp){
  if(!block) return 1.;
  vec3 d=lamp-p;
  float visible=1.;
  if(abs(d.z)>.0001){
    float f=(wall.z-p.z)/d.z;
    if(f>.001 && f<1.){
      vec3 q=p+d*f;
      float edge=max(abs(q.x-wall.x)-wall.w,max(wall.y-q.y,q.y-wallTop));
      visible=smoothstep(-.045,.015,edge);
    }
  }
  for(int i=-1;i<=1;i+=2){
    float side=float(i), slope=roof.z*side;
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
      if(q.y<wallTop+.14 && f>.003) visible*=smoothstep(.093,.14,length(q.xz-post));
    }
  }
  return visible;
}
vec3 glow(vec3 p,vec3 n,vec3 lamp,vec3 power,float range){
  vec3 d=lamp-p;
  float d2=dot(d,d);
  if(d2>=range*range||power.r==0.) return vec3(0.);
  float fall=1.-d2/(range*range);
  float wrap=.26+.74*max(0.,dot(n,d)*inversesqrt(d2+.001));
  return power*visibility(p,lamp)*wrap*fall*fall/(.74+d2*.63);
}
vec3 coals(){return flamePower*vec3(3.18,1.53,.49);}
vec3 hand(){return torchPower*vec3(1.33,.609,.168);}
vec3 spill(vec3 p,vec3 n){
  vec3 c=glow(p,n,fire,coals(),5.2)+glow(p,n,torch,hand(),2.94)+glow(p,n,lantern,vec3(.095,1.14,1.16),2.14);
  // Warm, broad bounce from the threshold. Keep it off the back of the wall.
  if(flamePower>0. && p.z>wall.z && p.z<eave.x+.6 && abs(p.x-wall.x)<2.47){
    vec3 foot=vec3(fire.x,.49,eave.x-.51);
    float bounce=smoothstep(0.,.4,p.z-wall.z+.33)*(1.-smoothstep(eave.x-.1,eave.x+.6,p.z));
    c+=bounce*glow(p,n,foot,vec3(1.22,.49,.114)*flamePower,4.9);
  }
  return c;
}
vec3 highlight(vec3 p,vec3 ray,vec3 lamp,vec3 power){
  vec3 d=lamp-p;
  float f=max(0.,dot(normalize(d),ray));
  if(f<.79 || power.r==0.) return vec3(0.);
  return power*pow(f,41.)*visibility(p,lamp)/(1.+dot(d,d)*.28);
}
vec3 reflectedLamps(vec3 p,vec3 ray){
  return highlight(p,ray,fire,coals())+highlight(p,ray,torch,hand())+highlight(p,ray,lantern,vec3(.14,.67,.65));
}`;

export const shade=air+lighting+/* glsl */ `
uniform sampler2D baseMap,normalMap,kindMap,shaftMap;
uniform vec3 cameraRight;
uniform bool rays;
`+brook+/* glsl */ `
vec2 beams(float d){
  vec2 texel=1./vec2(textureSize(shaftMap,0));
  float weight=0.;vec2 sum=vec2(0.);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec3 sampleAir=texture(shaftMap,st+vec2(i,j)*texel).rgb;
    float k=1./(1.+abs(sampleAir.y-d)*16.+.45*float(i*i+j*j));
    sum+=k*sampleAir.xz;weight+=k;
  }
  return sum/weight;
}
vec3 finishMaterial(vec3 c,vec3 p,vec3 n,int tag){
  vec3 q=floor(p*39.)/39.;
  if(tag==${tags.rock}){
    vec2 uv=q.xz+vec2(.39,.72)*q.y;
    float m=noise(uv*6.5)+noise(uv*24.)*.32;
    float seam=abs(fract(.65*uv.x+1.5*uv.y+noise(uv*3.5)*.88)-.5);
    c*=.79+.4*m-.31*(1.-smoothstep(.003,.034,seam));
    c=mix(c,vec3(.32,.384,.165)*(.55+.65*m),smoothstep(.83,1.12,m+.23*n.y)*smoothstep(.02,.31,p.y));
  } else if(tag==${tags.ground}){
    float packed=noise(q.xz*2.2)+.55*noise(q.xz*11.4);
    c*=.78+.26*packed+.07*step(.89,hash(q.xz));
    c=mix(c,vec3(.257,.28,.137),.54*smoothstep(.95,1.25,packed));
    vec2 gravel=q.xz*vec2(6.,8.);
    vec2 stone=floor(gravel);
    vec2 offset=fract(gravel)-.5+.38*(vec2(hash(stone),hash(stone.yx))-.5);
    float chip=length(offset*vec2(1.,1.27));
    if(chip<.28 && hash(stone+73.)>.8 && n.y>.72){
      c*=chip>.21?.58:1.15;
      if(chip<.21)c+=vec3(.11,.093,.088)*(.83-.62*sign(offset.y));
    }
  } else if(tag==${tags.bark}) {
    vec2 grain=vec2(q.x+q.z*.71,q.y);
    float marks=noise(grain*vec2(12.,3.));
    c*=.81+.35*marks;
    c=mix(c,vec3(.236,.277,.124),smoothstep(.64,.89,marks+.13*noise(grain*17.))*(1.-smoothstep(0.,1.44,p.y)));
  } else if(tag==${tags.roof}){
    float ridge=q.x*17.+.38*sin(4.*q.y+q.x*4.);
    c*=.74+.44*hash(vec2(floor(ridge),floor(q.z*3.)))+.15*step(.67,fract(ridge));
  }
  return c;
}
void main(){
  float z=texture(zMap,st).r;
  vec3 bed=world(unproject,st,z),p=waterStop(bed);
  float dist=length(p-eye);
  vec3 ray=(p-eye)/dist;
  vec3 c;
  if(z>=.99999)c=sky(ray);
  else if(bed.y<0.){
    c=water(p,bed,texture(baseMap,st).rgb,ray,solar(p,vec3(0.,1.,0.)));
  }else{
    vec4 normal=texture(normalMap,st);
    vec3 n=normalize(normal.xyz*2.-1.);
    int tag=int(texture(kindMap,st).r*255.+.5);
    bool person=tag==${tags.person}, grass=tag==${tags.grass}, leaf=tag==${tags.leaves};
    vec3 base=finishMaterial(texture(baseMap,st).rgb,p,n,tag);
    float sunlit=solar(p,n);
    float ndl=dot(n,sun);
    float key=.13+.87*max(0.,ndl);
    vec3 amb=mix(vec3(.26,.375,.49),vec3(.124,.17,.298),night)+vec3(.08,.104,.12)*rain;
    vec3 warm=mix(vec3(1.58,.854,.325),vec3(.184,.28,.42),night);
    // Leave the track beneath the canopy in shadow. The opening continues upstream.
    float opening=smoothstep(-1.2,1.73,1.48-p.x-.65*p.z);
    float direct=sunlit*(1.-rain*.94)*(.13+.87*opening);
    c=base*amb*(.83+.17*n.y)+vec3(.024,.032,.04);
    if(grass||leaf||tag==${tags.petals}){
      float tip=smoothstep(.15,.73,base.g)*(.46+.54*max(0.,-ndl));
      key=.24+.5*abs(ndl);
      c+=vec3(.49,.32,.097)*tip*direct*(1.-night);
      if(leaf)c*=.89+.17*n.y;
    }else if(person){
      // Let the character cross the same light pools as the bank. Only the
      // upward and sunward edges receive the extra rim, never the whole sprite.
      vec2 cell=1./vec2(textureSize(kindMap,0));
      vec2 axis=vec2(dot(sun,cameraRight),sun.y);
      float other=texture(kindMap,st+sign(axis)*cell).r*255.;
      float rim=step(.6,abs(other-float(tag)));
      float shoulder=smoothstep(.18,.72,p.y-hero.y);
      c+=base*vec3(.48,.356,.299)*(.78+.49*shoulder)*(1.-night*.55);
      c+=rim*(.51*shoulder+direct)*vec3(1.04,.627,.24)*(1.-night*.86)*(1.-rain*.68);
      key=.37;
    }else if(tag==${tags.timber}||tag==${tags.bark}){
      c*=.71+.29*smoothstep(.13,.84,p.y);
      if(tag==${tags.bark} && distance(p.xz,fire.xz)<.39 && p.y<fire.y){
        float ember=noise(floor(p.xz*56.)*.42+time*.29);
        c+=coals()*smoothstep(.31,.86,ember)*(.48+.23*sin(time*4.+p.x*36.));
      }
    }
    c+=base*warm*direct*key;
    c+=spill(p,n)*(base*.86+.143)*(person?.66:1.);
    if(tag==${tags.ground}||tag==${tags.rock}){
      float damp=max(wet,(1.-smoothstep(.0,.19,p.y))*.8);
      float pool=damp*smoothstep(.34,.74,noise(p.xz*2.)+.19*noise(p.xz*13.))*smoothstep(.75,1.,n.y);
      c*=1.-.18*damp;
      vec3 bounce=reflect(ray,normalize(n+vec3(0.,0.,flow(p.xz)*.076)));
      c+=(pool+.18*damp)*(.49*direct*warm*pow(max(0.,dot(bounce,sun)),12.)+.62*reflectedLamps(p,bounce)+vec3(.05,.073,.076));
      if(wet>0. && flamePower>0. && tag==${tags.ground} && pool>0.){
        // The flame is tall. Broken pools can reflect its upper half much
        // closer to the fire than the image of the coals at ground level.
        vec3 high=fire+vec3(.055*sin(8.*time),.85+.093*sin(11.*time),0.);
        c+=pool*wet*.41*highlight(p,bounce,high,coals());
      }
    }
    if(tag==${tags.lantern}) c+=vec3(.155,1.53,1.39)*normal.a;
    else c=mix(c,base*1.13,normal.a);
    if(!person){
      vec2 offset=(p.xz-hero.xz)*vec2(1.,1.47);
      c*=1.-.69*exp(-dot(offset,offset)*10.)*(1.-smoothstep(0.,.25,abs(hero.y-p.y)));
      if(grass||leaf||tag==${tags.bark})c*=.14+.86*smoothstep(2.85,6.1,dist);
    }
  }
  if(z<.99999)c=haze(c,ray,dist);
  if(rays){
    vec2 air=beams(dist);
    c=mix(c,mix(vec3(.42,.59,.67),vec3(.11,.18,.27),night),1.-exp(-air.y));
    c+=air.x*shaftsTint();
  }
  frag=vec4(c,1.);
}`;
