import { PIXEL_LIGHT_LIMIT, sunCode } from '../lighting';
import { pondReflections, rainRings } from '../pondShader';
import { woodlandAir } from '../woodlandRamp';
import { surfaceRamp } from './light';
import { waterTools } from './waterShader';

// Use the same leaf palette on the bank and in the mirror. The warm trees
// retain the cool shadow of the green foliage at their lowest two values.
const bankPaint = /* glsl */ `
vec3 autumn(int tag, vec3 green) {
  if (tag==18) return green;
  float level = green.g;
  vec3 shade = mix(vec3(.21,.133,.209),vec3(.60,.248,.174),smoothstep(.30,.65,level));
  vec3 shoulder = tag==26 ? vec3(.965,.661,.166) : vec3(.92,.396,.138);
  vec3 tip = tag==26 ? vec3(1.,.954,.532) : vec3(1.,.781,.30);
  return mix(mix(shade,shoulder,smoothstep(.49,.8,level)),tip,smoothstep(.78,.98,level));
}
vec3 bough(int tag, vec3 code, vec3 n) {
  vec3 anchor = texelFetch(leafTable,ivec2(code.rg*255.+.5),0).xyz;
  return autumn(tag,canopy(anchor,n,code.b));
}
vec3 bankColor(int tag, vec3 p, vec3 existing) {
  #ifndef PAINT_LANDSCAPE
    if (tag==5 || tag==9) return existing;
  #endif
  if (tag==9) {
    vec3 mist = texture2D(surfaces,at).rgb;
    return mist*mix(vec3(.32,.52,.75),vec3(1.),daylight);
  }
  if (tag!=5 && (tag<17 || tag>27)) return existing;
  vec3 n = normalize(texture2D(normals,at).xyz*2.-1.);
  if (tag==5 && n.y<.48) return existing;
  vec3 code = texture2D(surfaces,at).rgb;
  float direct = max(0.,dot(n,sun))*visibleSun(p+bias*(n+.4*sun))*transmission(p);
  vec3 color;
  if (tag==18 || tag==26 || tag==27) color = bough(tag,code,n);
  else color = surfaceRamp(tag,existing,code,n,direct,0.,0.);
  if (tag==5 || tag==20) {
    vec3 root = tag==5 ? p : texelFetch(rootTable,ivec2(code.rg*255.+.5),0).xyz;
    float patches = cloud(root.xz*1.47)+.42*cloud(root.xz*3.14);
    color *= vec3(1.11,.99,.89)*(.91+.20*smoothstep(.32,1.13,patches));
    color *= .86+.14*smoothstep(.015,.29,root.y-pondLevel);
    if (tag==20) color *= .95+.12*step(.67,code.b);
  }
  vec3 grade = mix(vec3(.20,.29,.54),vec3(1.),smoothstep(0.,.9,daylight));
  color *= grade*mix(skyTint,sunTint,direct);
  for (int i=0;i<count;i++) {
    vec3 d = bulbs[i].xyz-p;
    float light = max(0.,1.-dot(d,d)/(bulbs[i].w*bulbs[i].w));
    color += tints[i].rgb*light*light*(.19+color*.64);
  }
  return aerial(color,(texture2D(depths,at).r-.5)*depthSpan);
}`;

// Keep the terrain and the projected light paths fixed. Two offset samples
// hand the brush strokes back and forth as they pass the wheel and bridge.
const channel = /* glsl */ `
vec2 strokes(vec2 q) {
  q.y += .13*cloud(q*vec2(1.32,1.64))+.051*sin(2.9*q.x+q.y);
  float curl = cloud(q*vec2(2.05,11.7));
  return vec2(curl,cloud(q*vec2(4.1,25.8)+vec2(0.,curl)));
}
vec3 imageColor(int object, vec2 uv, float light) {
  vec3 code = texture2D(mirrorBase,uv).rgb;
  vec4 normal = texture2D(mirrorNormal,uv);
  vec3 n = normalize(normal.rgb*2.-1.);
  vec3 color;
  if (object==2) {
    int tag = int(texture2D(mirrorTag,uv).r*255.+.5);
    color = bough(tag,code,n)*vec3(.80,.87,.69)+vec3(-.055,.014,.09);
  } else if (object==5 || object>=20) {
    color = vec3(.078,.285,.214);
  } else {
    if (object==19) code = vec3(.49,.248,.169);
    if (object==17) code = vec3(.45,.50,.565);
    float face = .44+.26*step(.18,dot(sun,n))+.18*max(0.,n.y);
    color = code*face*vec3(.81,.94,1.)+vec3(.0,.036,.095);
  }
  color *= mix(vec3(.33,.48,.74),vec3(1.),daylight)*(.74+.26*light);
  return mix(color,code*vec3(1.,.95,.8),normal.a*(1.-.36*daylight));
}
void main() {
  vec3 bed = pointAt(at);
  int tag = int(texture2D(surfaceTags,at).r*255.+.5);
  if (bed.y>=pondLevel || !paintWater || texture2D(depths,at).r>=1.) {
    gl_FragColor = vec4(bankColor(tag,bed,texture2D(picture,at).rgb),1.);
    return;
  }
  float depth = pondLevel-bed.y;
  vec3 p = bed+toCamera*(depth/toCamera.y);
  vec2 right = normalize(toWorld[0].xz);
  vec2 axis = vec2(-right.y,right.x);
  float clock = floor(phase*12.)/12.;
  vec2 region = (p.xz-pondRegion.xy)/pondRegion.zw;
  if (any(lessThan(region,vec2(0.))) || any(greaterThan(region,vec2(1.)))) {
    gl_FragColor = vec4(bankColor(tag,bed,texture2D(picture,at).rgb),1.);
    return;
  }
  float bedDepth = max(0.,pondLevel-bankAt(p.xz).g)/(riverDepth>0. ? riverDepth : 1.);
  vec4 stream = riverDepth>0. && (bedDepth>0. || !levelChanged) ? texture2D(riverMap,region) : vec4(128./255.,128./255.,0.,0.);
  vec2 v = (stream.rg*255.-128.)/63.5*smoothstep(.0,.32,bedDepth);
  float swell = cloud(p.xz*.89+vec2(.034,-.022)*clock);
  float a = fract(.5*clock+.13*swell), b = fract(a+.5);
  vec2 q = p.xz + waves.y*vec2(.06,.12)*sin(1.69*p.z+1.36*p.x+clock*waves.x);
  vec2 marks = mix(strokes(q-v*2.*(a-.5)),strokes(q-v*2.*(b-.5)),abs(a*2.-1.));
  float crest = marks.x*.71+marks.y*.29;
  float bend = (marks.x-.5)*1.55+(marks.y-.5)*.89;
  float ring = impact(p,bend);
  float rain = 0.;
  if (pondRain>0.) rain = rings(p.xz,pondRain);
  if (pondRain>1.) rain = max(rain,rings(p.xz+vec2(7.34,-3.82),pondRain-1.));
  bend += .39*rain;
  float direct = visibleSun(p+vec3(0.,bias,0.));
  float light = direct*transmission(p);
  float day = smoothstep(.0,.85,daylight);
  float shallow = 1.-smoothstep(.03,1.04,bedDepth+.085*(swell-.5));
  vec3 deep = mix(deepWater,vec3(.067,.635,.748),.82*day);
  vec3 shore = mix(shoals,vec3(.488,.88,.735),.87*day);
  vec3 c = mix(deep,shore,shallow)*mix(vec3(.65,.86,.94),vec3(1.),light);
  c *= 1.-.18*stream.a;
  c += .008*floor(3.*swell-1.5)+.023*step(.72,crest);
  c = throughWater(c,bed,depth,bend,light*day,clock);
  c += day*vec3(.025,.09,.058)*(.45+.55*shallow);
  if (mirror) {
    vec2 wave = vec2(.092*bend,.098*bend+.046*step(.72,crest)*bend);
    vec2 uv = vec2(at.x,1.-at.y)+texel*round(smoothstep(.01,.22,depth)*ppm*wave);
    float strength = min(.90,pondReflection*(.73-.18*step(.62,crest)+.07*swell));
    int object = brokenMirror(uv,strength,p.xz,right,clock,swell);
    if (object!=0) {
      if (object==5 || object>=20) strength *= .46;
      if (object==1) strength *= 1.-day*(.45+.17*step(.51,crest));
      if (tag==17) strength *= .64;
      c = mix(c,imageColor(object,uv,light),strength);
    }
  }
  vec3 foam = mix(vec3(.29,.57,.78),mix(vec3(.61,.86,.974),vec3(.995,1.,.87),light),day);
  float wash = depth<.22 ? washAt(p,depth,tag!=5,clock,marks.x) : 0.;
  float wake = stream.b*(.24+.73*smoothstep(.40,.73,crest)+.29*step(.69,marks.y));
  float spray = smoothstep(.33,.59,wake)*(.54+.43*step(.51,marks.y));
  c = mix(c,foam,max(wash,spray));
  if (depth<.55 && tag==5) c += .12*day*foam*step(.57,marks.x)*step(.58,marks.y);
  c += (.085+.062*day)*foam*step(.75,crest)*smoothstep(.24,.7,length(v));
  float mark = glint(p.xz,right,clock);
  c = mix(c,foam,max(mark*(.53+.47*light),max(.84*rain,ring)));
  if (pondReflection>0.) {
    float slope = length(toCamera.xz)/toCamera.y;
    c += glints(p,axis,slope,crest,bend,max(rain,ring))*pondReflection;
  }
  gl_FragColor = vec4(c,1.);
}`;

export const riverShader = (lights: number, blockers: number, landscape: boolean) => /* glsl */ `
${landscape ? '#define PAINT_LANDSCAPE' : ''}
#define PAINTED_BANK
#define WATER
#define POND_LIGHTS ${Math.max(1,lights)}
#define POND_BOXES ${blockers}
${sunCode({glsl:woodlandAir})}
uniform sampler2D riverMap, normals, surfaces;
uniform bool paintWater, levelChanged;
uniform float riverDepth, depthSpan;
uniform vec3 skyTint;
uniform vec4 bulbs[${PIXEL_LIGHT_LIMIT}], tints[${PIXEL_LIGHT_LIMIT}];
uniform int count;
float hash(vec3 p) {
  p = fract(p * vec3(.1031,.11369,.13787));
  p += dot(p,p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}
${pondReflections}
${rainRings}
${waterTools}
${surfaceRamp}
${bankPaint}
${channel}`;
