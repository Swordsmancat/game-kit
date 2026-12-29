// Flow follows +Z. Wind, bed and rainfall stay in world space as the eye turns.
export const flow = /* glsl */ `
#ifdef WATER
uniform bool firstPrint;

float rings(vec2 p, float strength) {
  if (strength<=0.) return 0.;
#ifdef DECK
  if (abs(p.y)<1.83) return 0.;
#endif
  // Keep every expanding ring in its own square, including the last crest.
  vec2 tile=floor(p*.74);
  float clock=phase*1.13+cell(tile);
  vec2 seed=tile+floor(clock)*vec2(31.,17.);
  vec2 at=(tile+.32+.36*vec2(cell(seed+8.),cell(seed+3.)))/.74;
#ifdef DECK
  if (abs(at.y)<1.85) return 0.;
#endif
  if (cell(seed+.43)>strength) return 0.;
  float age=fract(clock), r=length(p-at), edge=r-.38*sqrt(age);
  float outer=1.-smoothstep(.012,.047,abs(edge));
  float inner=1.-smoothstep(.011,.037,abs(edge+.113));
  return (outer+.45*inner+.91*step(r,.054)*step(age,.1))*(1.-age)*(.41+.59*cell(seed+6.));
}

vec3 lamplight(vec3 p, vec2 axis, float slope, float crest, float bend, float impact) {
  vec2 across=vec2(axis.y,-axis.x);
  vec3 light=vec3(0.);
  float wind=streamState.y;
  for (int j=0;j<SOURCES;j++) {
    vec4 src=sources[j];
    float height=src.y-level;
    if(src.w==0. || height<=0.) continue;
    vec2 offset=p.xz-src.xz;
    float along=dot(offset,axis), side=dot(offset,across);
    // Orthographic mirror point, relative to the actual horizontal plane.
    float center=height*slope, gap=along-center;
    float reach=(.58+.51*center)*(.71+.55*wind);
    if(along<=.01 || abs(side)>.96 || abs(gap)>reach*1.44) continue;
    float core=1.-smoothstep(.055,.66+.18*wind,abs(gap));
    float tail=1.-smoothstep(.18,1.44,abs(gap)/reach);
    float dx=abs(side+(.06+.24*wind)*bend*(1.+impact));
    float w=.16+.18*wind+.24*crest;
    if (dx>.9 || (blockRays && blocked(p,src.xyz))) continue;
    float gleam=1.-smoothstep(.055,w,dx);
    float mark=.21+.34*step(.32,crest)+.51*step(.59,crest);
    float streak=(.38*core+.69*tail*tail)*gleam*mark;
    float hot=step(dx,.12+.065*crest)*step(.58,crest)*(.4*tail+.65*core);
    float aura=(1.-smoothstep(.08,.89,dx))*tail*.24;
    light+=src.w*(1.-.72*impact)*(vec3(.91,.37,.074)*aura+vec3(1.19,.581,.12)*streak+vec3(.59,.64,.34)*hot);
  }
  return light;
}

#ifdef DECK
vec3 reflectedBank(vec3 c,vec2 p,vec2 axis,float slope,float chop,float bend) {
  // Project the stepped deck and its dark underside separately. Break the
  // lower lip with the same moving waves that fragment the lantern cores.
  float height=.84+.135*clamp(12.-abs(p.x)*2.,0.,11.);
  vec2 q=p-axis*slope*(height-.19+.26*bend);
  height=.84+.135*clamp(12.-round(abs(q.x)*2.),0.,11.);
  q=p-axis*slope*(height-.19+.26*bend);
  float span=1.-smoothstep(6.35,6.76,abs(q.x));
  float body=span*(1.-smoothstep(1.48,1.87,abs(q.y)));
  float trim=span*(1.-smoothstep(.04,.18,abs(abs(q.y)-1.67)));
  c*=1.-.38*body;
  c+=vec3(.071,.16,.14)*trim*(.32+.68*step(.49,chop));
  // Near shore foliage is a broken colour silhouette, not a second scene pass.
  vec2 bankHit=p-axis*slope*(2.83+.55*bend);
  float reflection=smoothstep(6.35,7.7,abs(bankHit.x)+.59*bend)*(1.-body);
  float amber=1.-smoothstep(.83,2.15,abs(bankHit.y+3.63));
  vec3 leaves=mix(vec3(.037,.15,.139),vec3(.32,.157,.113),amber);
  return mix(c,leaves*(.47+.54*day),reflection*(.18+.35*streamState.z));
}
#endif

vec3 streamWater(vec3 p,vec2 axis,float slope) {
  vec2 pos=p.xz;
  float wind=streamState.y, clarity=streamState.z;
  float t=phase*streamState.x;
  vec2 flowPos=pos;
#ifdef DECK
  float s=sign(p.x);
  float bank=6.63+clamp((abs(p.z)-2.)*.5,0.,1.)*(.68*cos(p.z*1.24+s)+.39*sin(p.z*.79-2.*s)-.5);
  float shore=bank-abs(p.x);
  vec2 local=vec2(abs(p.x)-pierBox.x,p.z);
  float pier=boxSDF(local,pierBox.yw);
  float edge=min(shore,pier);
  // Bend streamlines around the two noses. Accelerate on the shoulders;
  // alternate the return eddies in the lee instead of sliding a screen pattern.
  float nose=1.-smoothstep(.1,2.6,abs(local.y)-pierBox.w);
  float side=1.-smoothstep(.0,1.96,abs(local.x));
  float behind=local.y-pierBox.w;
  float lee=side*smoothstep(-.08,.52,behind)*(1.-smoothstep(.97,4.43,behind));
  flowPos.x-=s*.72*tanh(2.1*local.x)*side*nose;
  flowPos.x+=.27*lee*sin(5.38*behind-4.2*t);
  flowPos.y+=side*nose*.59*sign(local.y)*smoothstep(0.,pierBox.w,abs(local.y));
  flowPos.y+=.41*lee*cos(4.05*local.x+3.1*behind-3.*t);
  flowPos.y-=t;
  float dark=1.-smoothstep(1.49,2.29,abs(p.z));
#else
  float edge=shoreDistance(pos), lee=0., dark=0.;
  // Still water has no bulk transport. Small oscillating wavelets pass over
  // the same bed, even at a long hold or after changing the water level.
  flowPos.y+=wind*(.16*sin(1.7*pos.x+t)+.12*cos(2.1*pos.y-1.3*t));
#endif
  float flow=field(flowPos*vec2(.89,1.32));
  float comb=field(flowPos*vec2(1.71,8.38)+vec2(.16*t,2.02*flow));
  float curl=sin(flowPos.y*13.5+flowPos.x*1.74+flow*4.1);
  float bend=clamp((comb-.5)*1.37+.47*curl+.28*(flow-.5),-1.,1.);
  float crest=clamp(.24*flow+.69*comb+.15*curl+.09*lee,0.,1.);
  float shallow=1.-smoothstep(.12,2.24,edge+.38*(flow-.5));
  vec3 c=mix(river,shoals,.055+.86*shallow);
  c*=.78+.105*floor(flow*3.)+(.047+.057*wind)*floor(crest*3.);
  // The bed stays still; only the refractive displacement above it moves.
  if(shallow>.03) {
    vec2 peb=pos*vec2(3.3,4.2)+.115*bend;
    float grain=cell(floor(peb));
    float chip=length((fract(peb)-.5)*vec2(.81,1.17));
    float sand=step(chip,.21+.19*grain)*step(.35,grain);
    c+=shallow*clarity*sand*mix(vec3(-.064,-.092,-.067),vec3(.18,.145,.066),step(.73,grain));
  }
  if(reflectPower>0.) c=reflectedBank(c,pos,axis,slope,crest,bend);
  c*=1.-.43*dark;
  c+=sky*(.14+.23*day)*step(.846,crest)*(1.-.83*dark);
  c+=sky*.34*step(.946,crest)*step(.54,flow)*(1.-dark);
  float lip=1.-smoothstep(.023,.11,abs(edge-.083-.075*bend));
#ifdef DECK
  float streak=abs(abs(local.x)-(.56+.24*behind+.135*bend));
  float foam=lee*(1.-smoothstep(.04,.128,streak))+.61*nose*side*(1.-smoothstep(.05,.31,pier));
#else
  float foam=0.;
#endif
  c+=vec3(.42,.76,.69)*(.54*lip+.41*foam)*(.28+.72*step(.35,crest));
  float hit=rings(pos,max(rain,streamState.w));
  if(reflectPower>0.) c+=lamplight(p,axis,slope,crest,bend,hit);
  return c+vec3(.38,.63,.74)*hit*(.32+.68*rain);
}
#endif
`;
