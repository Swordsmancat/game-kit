import { PIXEL_POND_CONTACT_LIMIT } from '../pond';
import { sunCode } from '../lighting';
import { air, canopyShader } from './light';

export const waterTools = /* glsl */ `
varying vec2 at;
uniform bool mirror, refraction, ripples, contact;
uniform sampler2D picture, surfaceTags, mirrorBase, mirrorNormal, mirrorTag;
uniform highp sampler2D depths;
uniform vec3 toCamera;
uniform vec2 texel;
uniform float bias, ppm;
uniform mat4 toWorld;
uniform int pondContactCount;
uniform vec4 pondContacts[${PIXEL_POND_CONTACT_LIMIT}];

vec3 pointAt(vec2 uv) {
  return (toWorld*vec4(vec3(uv,texture2D(depths,uv).r)*2.-1.,1.)).xyz;
}
float seed(vec2 tile) {
  vec3 p = fract(tile.xyx*vec3(.1031,.1030,.0973));
  p += dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float cloud(vec2 p) {
  vec2 f = fract(p), i = floor(p);
  f = f*f*(3.-2.*f);
  return mix(mix(seed(i),seed(i+vec2(1,0)),f.x),mix(seed(i+vec2(0,1)),seed(i+1.),f.x),f.y);
}
// A sparse world-space point field. Project the centre, then round once to
// a scan line so even a diagonal orbit produces horizontal one-pixel marks.
float glint(vec2 p, vec2 right, float clock) {
  vec2 tile = floor(p*.57);
  float h = seed(tile+8.63);
  float cycle = seed(tile+13.35)+clock*(.24+.16*seed(tile+4.));
  float age = fract(cycle);
  vec2 key = tile+floor(cycle)*17.23;
  vec2 centre = (.25+.5*vec2(seed(key+2.4),seed(key+5.7))+tile)/.57;
  centre += vec2(.085,.035)*(age-.5);
  vec2 d = p-centre;
  float row = floor(.5+dot(d,vec2(-right.y,right.x))*toCamera.y*ppm);
  float along = dot(d,right)*ppm;
  float span = floor((.071+.21*seed(key+1.9))*ppm*sin(age*3.14159));
  if (span < 1.) return 0.;
  if (row==0. && abs(along)<span) return h>.45 ? 1. : .48;
  if (h>.72 && span>=3.) {
    if (row==2. && abs(along+span*.73)<span*.38) return .91;
    if (row==-1. && abs(along-span*.36)<1.3) return .78;
    if (row==-3. && abs(along-span*.91)<.82) return .69;
  }
  return 0.;
}

// Offset the centre of a small wave train in metres. Row lengths taper away
// from its crest, leaving wider stretches of the leaf silhouette untouched.
float leafWaves(vec2 p, vec2 right, float clock) {
  vec2 grid = p*1.04;
  vec2 cell = floor(grid);
  float h = seed(cell+vec2(8.1,3.2));
  float cycle = clock*(.38+.24*h)+seed(cell+18.7);
  float age = fract(cycle);
  float growth = smoothstep(.02,.31,age)*(1.-smoothstep(.52,.97,age));
  vec2 key = cell+floor(cycle)*13.1;
  vec2 centre = .30+.40*vec2(seed(key+2.2),seed(key+7.9));
  vec2 d = (fract(grid)-centre)/1.04-vec2(.041,.13)*(age-.5);
  float across = dot(d,right), row = floor(dot(d,vec2(-right.y,right.x))*ppm*toCamera.y+.5);
  float reach = growth*(.13+.19*h);
  if (abs(across)<reach && row==0.) return .86;
  if (abs(across-.072)<reach*.64 && row==2.) return -.57;
  if (abs(across+.027)<reach*.34 && row==-3. && h>.32) return .69;
  if (abs(across+.056)<reach*.67 && row==-1. && h>.66) return .41;
  return 0.;
}

// A few broken caustic arcs per sunlit sand bar. Project the bed up the
// incoming ray so the pattern follows the sun and stays off the deep water.
vec3 shoalLight(vec3 bed, float depth, float daylightAtBed, float clock) {
  float reach = smoothstep(.045,.22,depth)*(1.-smoothstep(.58,1.05,depth))*daylightAtBed;
  if (reach<.025) return vec3(0.);
  vec2 q = floor((bed.xz+sun.xz*depth/sun.y)*28.)/28.;
  float pool = cloud(q*1.36+vec2(.055*clock,1.7));
  float mask = smoothstep(.46,.74,pool)*reach;
  vec2 facets = q*vec2(11.6,16.1)+vec2(sin(6.9*q.y+.72*clock),cos(7.2*q.x-.92*clock));
  float lace = sin(facets.x-.85*clock)+.82*cos(facets.y+.61*clock)+.65*sin(dot(q,vec2(7.2,-9.1))+.52*clock);
  float stripe = 1.-step(.32,abs(lace-.45));
  float hot = step(.68,pool)*step(.12,lace)*step(lace,.63);
  return vec3(.39,.24,.094)*mask*(.29+.45*stripe+.46*hot);
}

int mirrorAt(vec2 uv) {
  if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) return 0;
  int tag = int(texture2D(mirrorTag,uv).r*255.+.5);
  #ifdef PAINTED_BANK
    // Untagged timbers also use tag zero. An empty normal is the clear colour.
    if (tag==0 && any(greaterThan(texture2D(mirrorNormal,uv).xyz,vec3(0.)))) return 1;
    if (tag==18 || tag==26 || tag==27) return 2;
    if (tag==2) return 1;
  #endif
  return tag;
}

// Adjacent rows pull the outline in opposite directions. Only exchange leaf
// and open water samples, leaving the trunk, rocks and pier continuous.
float edgeWave(vec2 p, vec2 right, float clock, float swell) {
  #ifndef PAINTED_BANK
    p -= treeFoot.xz;
  #endif
  float run = dot(p,vec2(-right.y,right.x))*toCamera.y-.118*clock;
  float band = run*2.65;
  float h = seed(vec2(floor(band),3.18));
  float row = floor((fract(band)-.21-.48*h)*ppm/2.65+.5);
  float throwX = (.11+.26*h)*smoothstep(.14,.68,swell);
  if (row==0.) return throwX;
  if (row==2.) return -.61*throwX;
  if (row==-1. && h>.61) return .53*throwX;
  return 0.;
}

int brokenMirror(inout vec2 uv, inout float strength, vec2 p, vec2 right, float clock, float swell) {
  int object = mirrorAt(uv);
  if (ripples && (object==2 || object==0)) {
    float dx = round(edgeWave(p,right,clock,swell)*ppm);
    if (dx!=0.) {
      vec2 pulled = uv+vec2(texel.x*dx,0.);
      int other = mirrorAt(pulled);
      if (other==2 || other==0) {
        uv = pulled;
        object = other;
      }
    }
    if (object==2) strength *= 1.-.96*abs(leafWaves(p,right,clock));
  }
  return object;
}

// Water pixels take the line on their own side. Ignore silhouettes passing
// well above the surface, such as an overhanging branch or a column cap.
float rim(vec2 uv) {
  float y = pointAt(uv).y-pondLevel;
  return step(0.,y)*step(y,.12);
}
float impact(vec3 p, inout float bend) {
  float ring = 0.;
  for (int i=0;i<pondContactCount;i++) {
    vec4 hit = pondContacts[i];
    float age = phase-hit.z;
    if (age<0. || age>=1.25) continue;
    float d = length(p.xz-hit.xy)-(.09+age*(2.06-.55*age));
    float fade = hit.w*(1.-smoothstep(.09,1.25,age));
    float crest = step(abs(d),.022)+.48*step(abs(d+.26),.016);
    ring = max(ring,fade*crest);
    bend += fade*(1.54*crest-1.32*(1.-smoothstep(.01,.13,abs(d+.11))));
  }
  return ring;
}

vec3 throughWater(vec3 c, vec3 bed, float depth, float bend, float sunlit, float clock) {
    // Snell's law for a horizontal interface. Project the shorter underwater
    // path back to the already outlined view, rejecting samples above water.
    float cosV = toCamera.y, sinV = sqrt(max(0.,1.-cosV*cosV));
    float shift = sinV*(1.-cosV/sqrt(1.333*1.333-sinV*sinV));
    vec2 wobble = min(1.,depth*4.)*vec2(.022,.039)*bend;
    vec2 uv = at+texel*round((wobble-vec2(0.,depth*shift))*ppm);
    vec3 floorPoint = pointAt(uv);
    float sampleDepth = pondLevel-floorPoint.y;
    // A foreground step entering the bent ray shortens its underwater path.
    if (sampleDepth>0. && sampleDepth<depth-.12) {
      uv = at+texel*round((wobble-vec2(0.,sampleDepth*shift))*ppm);
      floorPoint = pointAt(uv);
      sampleDepth = pondLevel-floorPoint.y;
    }
    if (sampleDepth<=0. || any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) {
      uv = at;
      floorPoint = bed;
      sampleDepth = depth;
    }
    vec3 behind = texture2D(picture,uv).rgb;
    int sampleTag = int(texture2D(surfaceTags,uv).r*255.+.5);
    #ifdef PAINTED_BANK
      bool solid = sampleTag!=5;
    #else
      bool solid = sampleTag==1 || sampleTag==3 || sampleTag==9;
    #endif
    if (solid) {
      float value = dot(behind,vec3(.33,.44,.23));
      vec3 submerged = vec3(.34,.69,.76)*value+vec3(-.062,.059,.197);
      c = mix(c,submerged,.94-.68*smoothstep(.14,1.05,sampleDepth));
    } else if (sampleTag==5) {
      float shade = 1.-smoothstep(.31,.69,behind.g);
      c *= 1.-vec3(.19,.114,.053)*shade;
    }
    if (sampleDepth<1.05 && sunlit>.025) {
      float light = sunlit*visibleSun(floorPoint+sun*bias*1.6);
      c += shoalLight(floorPoint,sampleDepth,light,clock);
    }
    return c;
}

float washAt(vec3 p, float depth, bool stone, float clock, float curl) {
    float line = max(max(rim(at+vec2(texel.x,0.)),rim(at-vec2(texel.x,0.))),
                     max(rim(at+vec2(0.,texel.y)),rim(at-vec2(0.,texel.y))));
    float fleck = 0.;
    if (stone) {
      // Neighbouring pieces of the lip rise together. The broken outer wash
      // separates only after the lip has peaked and thins as it moves out.
      float group = cloud(p.xz*2.82);
      float age = fract(clock*.54+.84*group+.25*dot(p.xz,vec2(.88,.46)));
      float surge = smoothstep(.04,.28,age)*(1.-smoothstep(.33,.72,age));
      vec2 cell = floor(p.xz*27.);
      float fragments = cloud(cell*.31+vec2(.47*clock,0.));
      float wash = smoothstep(.25,.48,age)*(1.-smoothstep(.53,.91,age));
      float band = abs(depth-(.036+.21*(age-.27)));
      float spray = .71*fragments+.29*seed(cell);
      float outer = step(band,.016+.017*spray)*step(.74,spray+.22*wash)*wash;
      float lip = step(depth,.019+.047*surge)*step(.69,fragments+.26*surge)*surge;
      line *= .07+.93*surge*smoothstep(.24,.52,fragments);
      fleck = max(outer,lip);
    } else {
      line *= .42+.36*step(.47,curl);
    }
    return max(line,fleck);
}`;

export const waterShader = /* glsl */ `
${sunCode({glsl:air})}
uniform highp sampler2D leafTable;
uniform float pondLevel;
uniform vec3 treeFoot;
${canopyShader}
${waterTools}
vec3 reflected(int tag, vec2 uv, vec3 water, float sunlight, float strength) {
  if (tag==0) return water;
  vec3 n = normalize(texture2D(mirrorNormal,uv).rgb*2.-1.);
  vec3 color;
  if (tag==2) {
    vec3 code = texture2D(mirrorBase,uv).rgb;
    vec3 anchor = texelFetch(leafTable,ivec2(code.rg*255.+.5),0).xyz+treeFoot;
    color = canopy(anchor,n,code.b)*vec3(.78,.96,.79)+vec3(-.075,.036,.092);
  } else if (tag==1 || tag==9) {
    float face = max(0.,dot(n,sun));
    color = mix(vec3(.022,.122,.269),vec3(.296,.494,.563),step(.32,face));
  } else if (tag==3) {
    color = mix(vec3(.079,.126,.217),vec3(.274,.236,.233),step(.18,dot(n,sun)));
  } else {
    color = vec3(.046,.288,.251);
  }
  color *= mix(vec3(.64,.77,.88),vec3(1.),sunlight);
  return mix(water,color,strength);
}

void main() {
  vec3 bed = pointAt(at);
  vec3 dry = texture2D(picture,at).rgb;
  if (bed.y>=0.) { gl_FragColor = vec4(dry,1.); return; }
  vec3 p = bed-toCamera*(bed.y/toCamera.y);
  vec2 right = normalize(toWorld[0].xz);
  float depth = -bed.y;
  float direct = visibleSun(p+vec3(0.,bias,0.));
  float sunlit = direct*transmission(p);
  float clock = floor(phase*12.)/12.;
  float swell = cloud(p.xz*.89+vec2(.034,-.022)*clock);
  float curl = cloud(p.xz*vec2(2.07,10.7)+vec2(.31*clock,2.3*swell-.81*clock));
  float chop = cloud(p.xz*vec2(3.74,21.5)+vec2(0.,1.28*clock));
  float bend = ripples ? 1.55*(curl-.5)+.85*(chop-.5) : 0.;
  float ring = impact(p,bend);
  float mottling = cloud(p.xz*1.35);
  int tag = int(texture2D(surfaceTags,at).r*255.+.5);
  float shallow = 1.-smoothstep(.07,1.25,depth+.12*(mottling-.5));
  vec3 blue = mix(vec3(.083,.673,.764),vec3(.312,.747,.771),smoothstep(-6.,5.,-p.z));
  vec3 shoal = mix(vec3(.27,.803,.778),vec3(.559,.893,.723),smoothstep(.48,.95,shallow));
  vec3 c = mix(blue,shoal,tag==5 ? shallow : .2*shallow);
  c += .007*floor(3.*mottling-1.5)+.009*step(.83,swell);
  c *= mix(vec3(.76,.907,.977),vec3(1.),sunlit);
  c *= mix(vec3(.31,.69,.88),vec3(1.),direct);
  if (refraction) c = throughWater(c,bed,depth,bend,sunlit,clock);
  if (mirror) {
    float tilt = smoothstep(.01,.25,depth);
    vec2 wave = vec2(.073*bend,.094*bend+.048*step(.75,curl)*bend);
    vec2 uv = vec2(at.x,1.-at.y)+texel*round(tilt*ppm*wave);
    float strength = .94-.11*smoothstep(.69,.96,toCamera.y)-.13*step(.54,bend);
    if (refraction && (tag==1 || tag==9)) strength *= .86;
    int object = brokenMirror(uv,strength,p.xz,right,clock,swell);
    c = reflected(object,uv,c,sunlit,strength);
  }
  if (contact && depth<.22) {
    vec3 foam = mix(vec3(.65,.916,.955),vec3(1.,1.,.909),sunlit);
    c = mix(c,foam,washAt(p,depth,tag==1 || tag==9,clock,curl));
  }
  if (ripples) {
    float mark = glint(p.xz,right,clock);
    c = mix(c,vec3(.982,1.,.925),mark*(.66+.34*sunlit));
  }
  gl_FragColor = vec4(mix(c,vec3(.94,1.,.98),ring),1.);
}`;
