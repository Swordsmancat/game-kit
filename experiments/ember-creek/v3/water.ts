export const brook=/* glsl */ `
uniform sampler2D mirrorMap,mirrorZ;
uniform mat4 unmirror;
uniform vec3 reflectedEye;
uniform vec4 steps[6];
uniform bool reflecting;

float flow(vec2 p){
  // Measure cross-stream distance along the same bends as the bank.
  float x=p.x+1.15-1.22*sin(.39*p.y+.5)+.45*cos(.67*p.y);
  vec2 tile=floor(vec2(x,p.y)*vec2(12.,33.));
  float clock=floor(time*14.)/14.;
  float r=sin(tile.y*.38+sin(tile.x*.31-clock*.64)-clock*3.7)*.52+
    sin(tile.x*.32+tile.y*.87-clock*2.6)*.37+hash(tile)*.26;
  if(rain>.01){
    vec2 cell=p*2.12;
    float age=fract(clock*1.86+hash(floor(cell)));
    r+=(1.-smoothstep(.01,.058,abs(length(fract(cell)-.5)-.46*age)))*rain*(1.-age)*1.52;
  }
  return r;
}
float waves(vec2 p){
  float rim=0.;
  for(int i=0;i<6;i++){
    float t=time-steps[i].z;
    if(t<0.||t>1.66) continue;
    float d=length(p-steps[i].xy-vec2(0.,.10*t));
    float r=.062+.85*t-.18*t*t;
    float crest=1.-smoothstep(.008,.031,abs(d-r));
    float wake=1.-smoothstep(.003,.022,abs(d-r*.73));
    rim+=(crest+.44*wake)*(1.-smoothstep(.12,1.48,t))*(steps[i].w==0.?.88:.72);
  }
  return rim;
}
// Reflect the glass below the plane and project that ray onto y=0. The thin
// horizontal streaks follow world-space facets even when the light is out of frame.
vec3 lampImage(vec3 p,float r,float j,float crest){
  vec2 span=lantern.xz-eye.xz;
  vec2 center=eye.xz+span*(eye.y/(eye.y+lantern.y));
  vec2 axis=span*inversesqrt(max(.001,dot(span,span)));
  vec2 q=p.xz-center;
  float along=dot(q,axis),across=dot(q,vec2(axis.y,-axis.x));
  float d2=dot(q,q);
  if(d2>2.6)return vec3(0.);
  float broken=0.;
  for(int i=0;i<6;i++){
    float t=time-steps[i].z;
    if(t<0.||t>1.38)continue;
    float d=distance(steps[i].xy,p.xz);
    broken+=smoothstep(-.045,.12,t*1.76-d)*(1.-smoothstep(.3,1.35,t));
  }
  float line=hash(vec2(floor(along*48.),floor(across*4.)));
  across+=.046*r+.018*j+.031*(line-.5)+broken*((line-.5)*.55+.23*j)+crest*.12;
  along+=.103*r+.08*j+.47*crest;
  float glow=exp(-18.*across*across-3.9*along*along);
  float core=(1.-smoothstep(.052,.108,abs(across)))*(1.-smoothstep(.082,.61,abs(along)));
  float gleam=core*(.08+1.24*line)+glow*.29;
  float power=gleam*(1.-.87*min(1.,broken))*(1.-.62*rain);
  return vec3(.10,1.32,1.26)*power*visibility(p,lantern);
}
vec3 mirrored(vec2 uv,vec3 ray){
  float z=texture(mirrorZ,uv).r;
  if(z>.99999)return sky(ray);
  vec3 q=world(unmirror,uv,z);
  float dist=length(q-reflectedEye);
  float sunlit=solar(q,sun);
  vec3 c=texture(mirrorMap,uv).rgb;
  c*=vec3(.23,.305,.325)+sunlit*vec3(.61,.44,.16)*(1.-rain);
  c=haze(c*(1.-.73*night),ray,dist);
  if(!rays)return c;
  // Include the light visible through the gap, integrated from the surface to
  // its reflected object. A tree in the reflection cuts the integral short.
  float start=-reflectedEye.y/max(.001,ray.y);
  float span=clamp(dist-start,0.,14.);
  float sum=0.;
  for(int i=0;i<8;i++){
    vec3 r=reflectedEye+ray*(start+span*(float(i)+.5)/8.);
    sum+=openSky((toSun*vec4(r,1.)).xyz*.5+.5);
  }
  c+=shaftsTint()*sum*span*.012*mist*(.25+forwardGlow(ray));
  return c;
}
vec3 water(vec3 p,vec3 bed,vec3 ground,vec3 ray,float sunlight){
  float depth=-bed.y;
  float r=flow(p.xz),j=flow(p.zx+2.31);
  float ring=waves(p.xz);
  // Ripples detach downstream from the two stones at the ford.
  for(int i=0;i<2;i++){
    vec2 d=p.xz-(i==0?vec2(-.77,.2):vec2(-.26,-.06));
    float edge=abs(d.x-.18*d.y)-(i==0?.247:.18)-.34*d.y;
    float curl=(1.-smoothstep(.02,.19,abs(edge)))*smoothstep(-.1,.18,d.y)*(1.-smoothstep(.25,.85,d.y));
    r+=curl*.65*sin(d.y*38.-time*5.7);
    ring+=curl*.16*smoothstep(.08,.71,j);
  }
  float along=1.-abs(ray.y);
  float grazing=pow(along,3.);
  float amplitude=.49+.54*(1.-grazing)+.4*rain;
  vec2 uv=vec2(1.-st.x,st.y)+vec2(.004*j,.010*r+.009*ring)*amplitude;
  vec3 reflection=reflect(ray,normalize(vec3(j*.041,1.,r*.074+ring*.14)));
  vec3 view=reflect(ray,vec3(0.,1.,0.));
  vec3 reflected=reflecting?mirrored(clamp(uv,.001,.999),view):vec3(.07,.122,.136);
  float glimmer=pow(max(0.,dot(reflection,sun)),46.)*sunlight;
  vec2 lookup=st+vec2(j,r)*.0046*smoothstep(.0,.20,depth);
  vec3 rock=texture(baseMap,lookup).rgb;
  vec3 floorColor=mix(ground,rock,.55)*vec3(.36,.43,.42);
  vec3 deep=mix(vec3(.076,.178,.19),vec3(.043,.077,.103),night);
  vec3 under=mix(floorColor,deep,smoothstep(.0,.39,depth))*(.79+.28*r+.28*sunlight);
  float mirrorStrength=(.16+.81*grazing)*smoothstep(.0,.104,depth);
  vec3 c=mix(under,reflected,mirrorStrength);
  c+=vec3(1.,.73,.38)*(1.-night)*(1.-rain)*(.77*glimmer*(.38+1.36*step(.58,r))+.036*sunlight);
  if(reflecting)c+=lampImage(p,r,j,ring)+highlight(p,reflection,fire,coals())+highlight(p,reflection,torch,hand());
  c+=mix(vec3(.42,.78,.79),vec3(.25,.34,.48),night)*ring*(.57+.38*j+.14*r);
  return c;
}`;
