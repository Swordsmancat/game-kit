import { source } from './scene';

// Both viewers use the actual avenue swatches. Work in display bytes, preserving
// the rounding between the bridge renderer's successive paint operations.
function ramp(colors:number[][]) {
  return `vec3[7](${colors.map(c=>`vec3(${c.join(',')})`).join(',')})`;
}
export function swatches(names:string[],day=false) {
  return [...new Set(names)].map(name=>{
    const dark=ramp(source.night[name]!);
    const sun=day ? ramp(source.day[name]!) : '';
    return `vec3 ink_${name}(float level${day?',float sky':''}) {
      const vec3 night[7]=${dark};
      int band=int(clamp(roundEven(level),0.,6.));
      ${day ? `const vec3 noon[7]=${sun}; return roundEven(mix(night[band],noon[band],sky));` : 'return night[band];'}
    }`;
  }).join('\n');
}

export const pigment=/* glsl */ `
float bPattern(float i,float j) {
  uint a=uint((int(i)*1907+int(j)*7639)&65535);
  return float(((a^(a>>5))*33173u)&65535u)/65536.;
}
vec3 bMix(vec3 a,vec3 b,float f) { return roundEven(mix(a,b,f)); }
vec3 bGlass(vec3 n) { return n.x>.14 ? vec3(255,205,86) : vec3(255,249,175); }
float bFace(vec3 n,vec3 keyLight,float id) {
  float value=2.36+.63*n.z+1.29*n.y+2.67*max(0.,dot(n,keyLight));
  value+=bPattern(id,id+91.)>.68 ? .72 : 0.;
  value-=bPattern(id+7.,id)<.24 ? .74 : 0.;
  return value;
}
float bSpill(float d) { return pow(max(0.,1.-d/4.84),1.56); }
float bBounce(float d) { return .73*pow(max(0.,1.-d/3.07),1.6); }
float bStone(vec2 p,float shadow) {
  float row=floor(p.y/.74);
  vec2 f=vec2(p.x/1.26+row*.5,p.y/.74);
  float grain=bPattern(row,floor(f.x));
  f=fract(f);
  float tone=3.62+(grain>.67 ? .71 : 0.)-(grain<.28 ? .62 : 0.);
  tone-=(f.x<.051 || f.y<.081) ? 1.18 : 0.;
  tone+=(f.y>.86 && f.x<.866 && grain>.22) ? .69 : 0.;
  return tone-1.56*shadow;
}
float bStreak(vec2 uv,float width,float height,float key) {
  return bPattern(floor((uv.x+5.*sin(uv.y*.493+key))/width),floor(uv.y/height)+key);
}
struct RainField { float wave; float run; float swell; };
RainField bRain(vec2 uv) {
  float wave=bStreak(uv,11.,1.06,51.);
  float run=bStreak(uv,22.,2.,93.);
  float swell=wave*.39+run*.24+.19+.11*sin(uv.y*.51+uv.x*.049)+.078*cos(uv.y*.168-uv.x*.071);
  return RainField(wave,run,swell);
}
// Paving.wet and Paving.aperture share the same slab joints and film.
vec3 bWet(vec3 c,vec2 p,RainField rain,out float aperture) {
  float t=floor(p.y/.72);
  float s=p.x/1.06+t*.5;
  float tile=bPattern(floor(s),t);
  vec2 f=fract(vec2(s,p.y/.72));
  bool joint=f.y<.098 || f.x<.076;
  bool spec=(f.y>.84 || f.x>.91) && tile>.25 && !joint;
  float pools=.36*sin(p.x*1.39+p.y*.65)+.27*sin(p.y*1.43-p.x*.366)+.19*cos(p.x*2.4-p.y*2.)+.18*(tile-.5);
  bool film=(pools>.11 && rain.run>.16) || (rain.wave>.86 && tile>.446);
  bool rim=(pools>.11 && pools<.19 && rain.run>.49 && !joint) || (rain.wave>.931 && pools>.24);
  float gain=clamp(.129+.28*tile+.34*float(film)-.357*float(joint)+.273*float(spec),0.,1.);
  aperture=min(1.,gain*1.23+.093)*(.71+.29*rain.run);
  vec3 body=bMix(c,vec3(10,22,39),.39+.27*float(joint));
  float gloss=(gain*.12+float(film)*.25+float(spec)*.17)*.86;
  vec3 stone=bMix(body,vec3(84,151,183),gloss);
  return rim ? bMix(stone,vec3(151,210,232),.4) : stone;
}
vec3 bFragments(vec3 stone,float light,float crest) {
  if(light<=.012) return stone;
  vec3 tint=crest+light>1.72 ? vec3(255,233,146) : vec3(247.+light*8.,96.+light*95.,46.+light*49.);
  return bMix(stone,tint,light*.96);
}
`;
