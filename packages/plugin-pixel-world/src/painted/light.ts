// Clouds are evaluated on a plane perpendicular to the Y axis, along the
// incoming ray. The same opening in the clouds illuminates both treatments.
export const air = /* glsl */ `
float transmission(vec3 p) {
  vec2 q = p.xz - p.y * sun.xz / sun.y;
  float slide = .40*sin(phase*.27);
  float d = q.x + 1.12*q.y + 1.12 + slide;
  float bank = d + .56*sin(q.x*1.7+q.y*.31) + .23*cos(2.7*q.y-q.x) + .15*sin(4.25*q.x+q.y*2.81);
  float gap = 1.-smoothstep(3.95,5.46,abs(bank));
  float rift = 1.-smoothstep(.21,.77,abs(bank+6.43));
  return .08+.92*max(gap,.62*rift);
}
vec3 bounce(vec3 p, vec3 n) { return vec3(.012,.038,.019)*max(0.,.55-n.y); }
vec3 aerial(vec3 rgb, float depth) {
  return mix(rgb,vec3(.49,.84,.71),.19*smoothstep(1.,8.,depth));
}`;

export const canopyShader = /* glsl */ `
vec3 canopy(vec3 p, vec3 n, float mark) {
  // Keep the broad turns of the crown and break just the colour boundary.
  float light = dot(n,sun);
  float lightAtAnchor = transmission(p)*visibleSun(p+sun*.31);
  vec3 q = p-treeFoot;
  float pocket = sin(4.8*q.z-2.7*q.x+3.4*q.y)+.65*cos(6.9*q.x+2.3*q.z+q.y);
  float shade = smoothstep(.19,.94,pocket)*smoothstep(.0,.58,light+.31*n.y);
  float tone = .28*n.y + .72*light + .135*step(.75,mark) - .29*shade;
  // Narrow gaps between sunward sprays continue across adjacent leaf stamps.
  float gap = sin(8.4*q.x-5.3*q.y+3.1*q.z)+.58*cos(7.6*q.z+4.2*q.y-1.2*q.x);
  tone -= .19*smoothstep(.56,.86,tone)*smoothstep(.36,1.11,gap);
  tone -= (1.-lightAtAnchor)*max(0.,tone+.13)*.68;
  if(tone < -.49) return vec3(.058,.305,.264);
  if(tone < -.20) return vec3(.085,.395,.280);
  if(tone < .05) return vec3(.166,.517,.302);
  if(tone < .29) return vec3(.318,.643,.301);
  if(tone < .57) return vec3(.547,.774,.322);
  if(tone < .856) return vec3(.767,.878,.392);
  return vec3(.966,.966,.568);
}`;

// In the Godot object showcase (CC0), convexity depends on which neighbour
// we crossed. Convert our Y-up texel step into the world normal basis first.
export const surfaceRamp = /* glsl */ `
uniform highp sampler2D rootTable, leafTable;
uniform vec3 treeFoot, stoneFoot;
uniform bool rootLight;
vec3 stone(int tag, vec3 n, vec3 local, float z, float direct) {
  float front = dot(toCamera,n);
  float tolerance = mix(6.,2.6,smoothstep(.0,.51,front));
  float edge = 0., ridge = 0., cutIn = 0., gloss = 0.;
  for(int i=0;i<4;i++) {
    vec2 delta = vec2(i==0?1.:i==1?-1.:0.,i==2?1.:i==3?-1.:0.);
    vec2 uv = at+texel*delta;
    float gap = (texture2D(depths,uv).r-z)*depthSpan*ppm;
    if (gap > tolerance) {
      edge = 1.;
      continue;
    }
    if (gap < -tolerance || int(texture2D(surfaceTags,uv).r*255.+.5)!=tag) continue;
    vec3 other = normalize(texture2D(normals,uv).xyz*2.-1.);
    vec3 stepDir = normalize(toWorld[0].xyz*delta.x + toWorld[1].xyz*delta.y);
    float turn = dot(cross(n,other),cross(toCamera,stepDir));
    // One side owns the stroke. A tie is resolved once, including on a vertical seam.
    float side = dot(other,toCamera) - front;
    if (side < 0. || (side == 0. && i%2==1)) continue;
    if (turn < -.31) cutIn = 1.;
    if (turn > .39) {
      ridge = 1.;
      float incident = dot(sun,other);
      if (incident > .56 && incident-dot(sun,n) > .27) {
        vec3 neighbour = (toWorld*vec4(vec3(uv,texture2D(depths,uv).r)*2.-1.,1.)).xyz;
        gloss = max(gloss,incident*visibleSun(neighbour+bias*(other+.4*sun))*transmission(neighbour));
      }
    }
  }
  vec3 shade = mix(vec3(.205,.278,.398),vec3(.475,.558,.639),smoothstep(-.4,.92,n.y));
  vec3 plane = mix(shade,vec3(.794,.766,.647),smoothstep(.06,.84,direct));
  // Tight warm-green lichen grows up from the damp foot.
  // Quantize in object metres, not the screen grid, so the islands survive a turn.
  vec3 chip = floor(local*vec3(23.,38.,23.));
  float speck = fract(dot(fract(chip*.3183099),vec3(.71,.59,.87)));
  float island = .12*sin(local.x*5.+local.z*3.)+.08*sin(local.z*9.-local.x*6.);
  // Chipped bands track the rock rather than the screen. Keep the dressed
  // stone of the column square (it uses the attribute paint with tag 9).
  bool boulder = tag==1 || tag==17;
  float chipLight = 1.;
  if (boulder) {
    vec3 q = floor(local*vec3(23.,34.,23.))/vec3(23.,34.,23.);
    float bed = q.y+.23*q.x-.08*q.z+.047*sin(7.4*q.x-4.1*q.z)+.013*speck;
    float seam = sin(14.7*bed+.7*cos(5.*q.z+q.x))+.47*cos(19.*bed-4.*q.x+5.*q.z);
    float patchy = sin(6.2*q.x+3.9*q.z)+.71*cos(9.3*q.z-3.6*q.y+.6*q.x);
    float wear = seam+.61*patchy;
    float streak = step(1.18,wear)-step(wear,-1.24);
    plane += vec3(.046,.046,.041)*streak + vec3(.055,.048,.03)*step(1.83,wear);
    chipLight = smoothstep(-1.14,-.12,wear);
  }
  float moss = .17 + island - local.y + .12*speck;
  #ifdef PAINTED_BANK
    // These much smaller stones sit on the waterline. Their feet are wet
    // even in sunshine, but the lit planes above must stay exposed.
    moss = .033+.32*island-local.y+.052*speck;
  #endif
  if (moss>0.) {
    vec3 green = mix(vec3(.12,.32,.25),vec3(.51,.68,.28),smoothstep(.06,.63,direct));
    plane = green + vec3(.085,.094,.029)*step(.08,moss);
  }
  if (edge+ridge+cutIn>0.) {
    float sunward = max(direct,gloss);
    float litEdge = step(.62,sunward)*(1.-cutIn);
    vec3 line = mix(plane*vec3(.69,.73,.82),plane*.87,step(.4,direct));
    float stroke = boulder ? max(max(edge,cutIn),.28+.72*chipLight) : 1.;
    plane = mix(plane,mix(line,vec3(1.,.963,.768),litEdge),stroke);
  }
  return plane;
}
${canopyShader}
vec3 grassPaint(vec3 p, vec3 lightPoint, float stroke, int tag) {
  float sunlit = visibleSun(lightPoint+vec3(0.,bias*1.4,0.))*transmission(lightPoint);
  float patches = sin(.96*p.x-.36*p.z)*.54 + .34*cos(.86*p.z+.73*p.x) + .12*sin(p.z*2.2+p.x);
  float slope = smoothstep(-3.,4.,-p.z+.39*p.x);
  vec3 bright = mix(vec3(.327,.764,.375),vec3(.741,.898,.472),.17+.56*slope+.18*patches);
  vec3 cool = mix(vec3(.039,.352,.296),vec3(.148,.555,.350),.24+.41*slope+.17*patches);
  vec3 blade = mix(cool,bright,smoothstep(.04,.95,sunlit));
  #ifndef PAINTED_BANK
    float contact = min(length(p.xz-treeFoot.xz)/.83,length((p.xz-stoneFoot.xz)/vec2(1.57,1.14)));
    blade *= .68 + .32*smoothstep(.51,1.04,contact);
  #endif
  if (tag==7) return mix(vec3(.421,.531,.770),vec3(1.,.81,.778),sunlit);
  if (tag==8) return mix(vec3(.458,.735,.542),vec3(1.,.98,.70),sunlit);
  if(stroke>.972) blade += vec3(.163,.106,.009)*(.34+.66*sunlit);
  else if(stroke<.04) blade *= vec3(.83,.93,.91);
  return blade;
}
vec3 surfaceRamp(int tag,vec3 rgb,vec3 base,vec3 n,float direct,float sky,float crease) {
  float z = texture2D(depths,at).r;
  vec3 p = (toWorld*vec4(vec3(at,z)*2.-1.,1.)).xyz;
  #ifdef PAINTED_BANK
    if (tag==17) return stone(tag,n,p-vec3(0.,pondLevel,0.),z,direct);
    if (tag>=16) tag -= 16;
  #endif
  if (tag==1 || tag==9) return stone(tag,n,p-stoneFoot,z,direct);
  if (tag==2) {
    vec3 centre = texelFetch(leafTable,ivec2(base.rg*255.+.5),0).xyz+treeFoot;
    return canopy(centre,n,base.b);
  }
  if (tag==3) {
    vec3 local = p-treeFoot;
    float fibre = atan(local.z,local.x+.08-.11*local.y)*3.2 - local.y*.75;
    float split = sin(fibre*3.)+.34*sin(fibre*5.+local.y*4.);
    float light = direct+.12*n.y+.06*n.x;
    if (local.y<1.23 && split<-.82) light -= .13;
    if (local.y<.27+.06*sin(fibre) && n.y>.24) return mix(vec3(.158,.29,.209),vec3(.60,.635,.232),direct);
    if(light > .68) return vec3(.846,.535,.272);
    if(light > .22) return vec3(.641,.385,.232);
    if(light > .015) return vec3(.454,.278,.232);
    if(light > -.04) return vec3(.346,.216,.223);
    return vec3(.243,.172,.224);
  }
  if (tag==5) return grassPaint(p,p,.5,tag);
  vec3 root = texelFetch(rootTable,ivec2(base.rg*255.+.5),0).xyz;
  return grassPaint(root,rootLight ? root : p,base.b,tag);
}`;
