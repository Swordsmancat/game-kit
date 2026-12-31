import { Color, Matrix4, ShaderMaterial, Vector2, Vector3, Vector4, type IUniform, type WebGLRenderTarget } from 'three';
import type { PixelGrade } from './look';
import { emberFinish, emberGrade, emberSurface } from './ember';
import { brushLighting } from './brush/lighting';

export const PIXEL_LIGHT_LIMIT = 16;

export interface PixelLight {
  x: number;
  y: number;
  z: number;
  radius: number;
  /** Hex sRGB. */
  color: number;
  intensity: number;
  /** Luminous radius in metres. The nearest visible surface can occlude the halo. */
  halo?: number;
}

export interface PixelLighting {
  /** Direction from the ground to the sun. */
  sun: Vector3;
  /** Interpolates cool moonlight (0) and warm daylight (1). */
  daylight: number;
  bands: number;
  ink: number;
  lights: readonly PixelLight[];
  /** Installed by createPixelLocalLights. Identity survives sorting and motion. */
  localLights?: {
    readonly gains: ReadonlyMap<PixelLight, Color>;
    readonly emitters: ReadonlyMap<ShaderMaterial, string>;
  };
  grade?: PixelGrade;
  /** Atmospheric scatter strength and world Y limits in metres. */
  rays: number;
  mistFloor: number;
  mistCeiling: number;
  wind: number;
}

/** Project GLSL shared by sun shafts and the deferred pass. Positions are in world metres.
 * transmission(p) attenuates sunlight (0–1); bounce(p,n) adds indirect light before lamps;
 * aerial(rgb,depth) resolves distant colour at signed depth from the orthographic focus.
 * The caller owns textures in uniforms. phase is the explicit render clock in seconds. */
export interface PixelAtmosphere {
  readonly glsl: string;
  readonly uniforms?: Record<string, IUniform>;
}

const quad = /* glsl */ `
varying vec2 at;
void main() {
  at = uv;
  gl_Position = vec4(position.xy,0.,1.);
}`;

export const sunCode = (air?: PixelAtmosphere) => /* glsl */ `
uniform highp sampler2D solarDepth;
uniform mat4 solarMatrix;
uniform vec3 sun;
uniform float daylight;
uniform vec3 sunTint;
float visibleSun(vec3 p) {
  vec3 s = (solarMatrix * vec4(p,1.)).xyz*.5+.5;
  if (any(lessThan(s,vec3(0.))) || any(greaterThan(s,vec3(1.)))) return 1.;
  return step(s.z,texture2D(solarDepth,s.xy).r);
}
${air ? `uniform float phase;\n${air.glsl}` : ''}`;

// Orthographic depth is linear. Resolve once per logical texel, before upscaling.
const shade = (ramp = '', air?: PixelAtmosphere, finish = '', ember = false, brush = false) => /* glsl */ `
${sunCode(air)}
varying vec2 at;
uniform sampler2D surfaces, normals;
uniform highp sampler2D depths;
uniform mat4 toWorld;
uniform vec2 texel;
uniform float ink, ppm, depthSpan, bands, bias;
uniform vec3 toCamera, skyTint;
uniform vec4 bulbs[MAX_BULBS], tints[MAX_BULBS];
uniform int count;
float cut(float v){ return floor(v*bands+.5)/bands; }
${ramp || finish || brush ? 'uniform sampler2D surfaceTags;' : ''}
${ember ? emberSurface : ramp}
${finish}
${brush ? brushLighting : ''}
void main() {
  float z = texture2D(depths,at).r;
  vec3 haze = mix(vec3(.10,.16,.28),vec3(.73,.85,.81),daylight)*skyTint;
  if(z >= 1.) { gl_FragColor = vec4(haze,1.); return; }
  vec4 base = texture2D(surfaces,at);
  vec4 norm = texture2D(normals,at);
  vec3 n = normalize(norm.xyz*2.-1.);
  ${brush ? `int kind=kindAt(at);
  float support=0.;
  if((brushMask & 1)!=0 && (kind==1 || kind==3 || kind==5) && norm.a<.32)
    base.rgb=clusterAt(base.rgb,n,z,kind,support);` : ''}
  vec3 p = (toWorld * vec4(vec3(at,z)*2.-1.,1.)).xyz;
  float ndl = max(dot(n,sun),0.);
  float lit = visibleSun(p + bias*(n + .4*sun))${air ? ' * transmission(p)' : ''};
  float direct = cut(ndl*lit);
  float sky = cut(n.y*.5+.5);
  vec3 fill = mix(vec3(.24,.33,.53),vec3(.54,.64,.74),daylight)*(.64+.36*sky)*skyTint;
  vec3 beam = mix(vec3(.22,.28,.38),vec3(.72,.60,.39),daylight)*sunTint;
  vec3 rgb = base.rgb * (fill + beam*direct) + skyTint*vec3(.037,.049,.094)*(1.-direct);
  rgb += sunTint*vec3(.11,.075,.03)*direct*max(0.,n.y);
  // Only draw on the near side of a depth break, with a sunlit rim on convex corners.
  float edge = 0., crease = 0., occlusion = 0.;
  for(int j=0;j<4;++j){
    vec2 offset = vec2(j==0?1.:j==1?-1.:0.,j==2?1.:j==3?-1.:0.);
    vec2 q = at + texel*offset;
    float dz = (texture2D(depths,q).r-z)*depthSpan;
    vec3 other = texture2D(normals,q).xyz*2.-1.;
    float curvature = max(0.,1.-dot(n,other));
    float gap = dz*ppm;
    edge = max(edge, step(2.85,gap));
    if(abs(gap)<2.85) crease = max(crease,step(.29,curvature)*step(.035,dot(sun,n-other)));
    if(gap < -1.8 && dz > -1.2) occlusion = max(occlusion,.17);
  }
  ${brush ? 'int tag = kind;' : (ramp || finish) && 'int tag = int(texture2D(surfaceTags,at).r*255.+.5);'}
  ${ember ? `rgb = emberMaterial(tag,base.rgb,p,n,direct,sky,crease) + .32*base.rgb*bounce(p,n);` : `
  ${ramp && `if (tag != 0${finish && ' && tag < 128'}) rgb = surfaceRamp(tag,rgb,base.rgb,n,direct,sky,crease);`}
  ${air ? 'rgb += base.rgb * bounce(p,n);' : ''}`}
  rgb *= 1.-occlusion*base.a;
  rgb += ink*base.a*crease*direct*vec3(.17,.14,.085)*sunTint;
  ${brush ? 'vec3 beforeLamps=rgb;' : ''}
  vec3 halo = vec3(0.);
  for(int j=0;j<MAX_BULBS;++j){
    if(j>=count) break;
    vec3 d = bulbs[j].xyz-p;
    float d2 = dot(d,d);
    float falloff = max(0.,1.-d2/(bulbs[j].w*bulbs[j].w));
    float facing = max(0.,dot(n,d)*inversesqrt(max(d2,.0001)));
    float amount = ${ember ? 'falloff*falloff*(.26+.74*facing)' : 'cut(falloff*falloff*(.18+.82*facing))'};
    rgb += tints[j].rgb * amount * (base.rgb*.86+.16)${ember ? ' / (.94+.42*d2)' : ''};
    float along = dot(d,toCamera);
    if(tints[j].a>0. && along>-.04){
      float dPlane = max(0.,d2-along*along);
      float f = max(0.,1.-sqrt(dPlane)/tints[j].a);
      halo += tints[j].rgb * ${ember ? 'f*f*.57' : 'cut(f*f)*.44'};
    }
  }
  vec3 rim = mix(vec3(.044,.07,.15)*skyTint,rgb*vec3(.85,.66,.53)+vec3(.19,.16,.085)*sunTint,direct);
  ${brush ? `vec3 lampLight=rgb-beforeLamps;
  bool selectedEdge=(brushMask & 16)!=0 && (kind==7 || kind==1 || kind==2 || kind==3 || kind==6);
  if(!selectedEdge)` : ''} rgb = mix(rgb,rim,clamp(edge*base.a*ink,0.,1.));
  rgb = mix(rgb,base.rgb,norm.a);
  ${finish && 'if (tag >= 128) rgb = detailFinish(tag-128,rgb,base.rgb,p,n,direct,edge,occlusion,norm.a);'}
  ${brush ? `if(support>0. && (brushMask & 4)==0) {
    float value=max(.035,valueOf(rgb));
    float stepSize=.061+.044*daylight;
    float band=stepSize*(floor(value/stepSize)+.5);
    rgb*=mix(1.,band/value,.88*support*(1.-smoothstep(.52,.8,value)));
  }
  if((brushMask & 4)!=0 && kind>=1 && kind<=6 && norm.a<.72) rgb=painted(kind,rgb,lampLight);
  if(selectedEdge && norm.a<.68) rgb=contour(rgb,kind,z,n);
  if((brushMask & (64|128))!=0) {
    ivec2 piece=paperAt(at);
    if((brushMask & 64)!=0) rgb=panelColor(rgb,base.rgb,lampLight,piece,n);
    if((brushMask & 128)!=0) rgb=ruledEdge(rgb,piece,z,n);
  }` : ''}
  rgb += halo;
  ${ember ? emberFinish : air ? 'rgb = aerial(rgb,(z-.5)*depthSpan);' : ''}
  gl_FragColor = vec4(rgb,1.);
}`;

// Layer flat sheets at world heights. Clip each sheet against visible geometry and
// project into the sun map. Hard boundaries follow moving occluders without a blur.
const shaft = (air?: PixelAtmosphere) => /* glsl */ `
${sunCode(air)}
uniform highp sampler2D depths;
uniform vec2 resolution;
uniform float gain;
varying vec3 point;
void main() {
  if(gl_FragCoord.z >= texture2D(depths,gl_FragCoord.xy/resolution).r) discard;
  float sunlight = visibleSun(point)${air ? ' * transmission(point)' : ''};
  gl_FragColor = vec4(gain*sunlight*mix(vec3(.37,.59,1.),vec3(1.,.85,.46),daylight)*sunTint,1.);
}`;

/** Display RGB shared by deferred spill, halos and specular receivers. */
export function pixelLightColor(settings: PixelLighting, light: PixelLight, out: Color) {
  out.setHex(light.color).convertLinearToSRGB().multiplyScalar(light.intensity);
  if (settings.grade) out.multiply(settings.grade.lamp);
  const gain = settings.localLights?.gains.get(light);
  if (gain) out.multiply(gain);
  return out;
}

export function createLighting(buffer: WebGLRenderTarget, shadow: WebGLRenderTarget, phase: IUniform<number>,
  ramp?: string, air?: PixelAtmosphere, finish?: string, ember = false, brush?: IUniform<number>) {
  const {width, height} = buffer;
  const common = {
    ...air?.uniforms, ...(air && {phase}),
    depths: { value: buffer.depthTexture }, solarDepth: { value: shadow.depthTexture },
    solarMatrix: {value: new Matrix4()}, sun: {value: new Vector3()}, daylight: {value: 1},
    sunTint: {value: new Color()},
  };
  const uniforms = {
    ...common, surfaces: {value: buffer.textures[0]!}, normals: {value: buffer.textures[1]!},
    ...((ramp || finish || brush) && {surfaceTags: {value: buffer.textures[2]!}}),
    ...(brush && {brushMask: brush}),
    toWorld: {value: new Matrix4()}, toCamera: {value: new Vector3()},
    skyTint: {value: new Color()},
    texel: {value: new Vector2(1/width,1/height)}, ppm: {value: 1}, ink: {value: 1},
    bias: {value: 0}, depthSpan: {value: 1}, bands: {value: 4}, count: {value: 0},
    bulbs: {value: Array.from({length: PIXEL_LIGHT_LIMIT}, () => new Vector4())},
    tints: {value: Array.from({length: PIXEL_LIGHT_LIMIT}, () => new Vector4())},
  };
  const light = new ShaderMaterial({ vertexShader: quad, fragmentShader: shade(ramp,air,finish,ember,!!brush), uniforms,
    defines: { MAX_BULBS: PIXEL_LIGHT_LIMIT }, depthWrite:false, depthTest:false });
  const sheets = new ShaderMaterial({
    uniforms: { ...common, gain: {value: 0}, resolution: {value: new Vector2(width,height)} },
    vertexShader: /* glsl */ `
      varying vec3 point;
      void main(){
        vec4 p = modelMatrix * instanceMatrix * vec4(position,1.);
        point = p.xyz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: shaft(air), depthWrite:false, depthTest:false, transparent:true,
  });
  const color = new Color(), white = new Color();
  function update(settings: PixelLighting) {
    const {lights, daylight, bands, ink, sun, grade} = settings;
    uniforms.sunTint.value = grade?.sun ?? white;
    uniforms.skyTint.value = grade?.sky ?? white;
    if(lights.length > PIXEL_LIGHT_LIMIT) throw new RangeError(`At most ${PIXEL_LIGHT_LIMIT} local lights per view`);
    if(!(bands >= 1 && Number.isInteger(bands))) throw new RangeError('bands must be a positive integer');
    if(!(sun.y > 0)) throw new RangeError('The sun must be above the horizon');
    uniforms.sun.value.copy(sun).normalize();
    uniforms.daylight.value = daylight;
    uniforms.bands.value = bands;
    uniforms.ink.value = ink;
    uniforms.count.value = lights.length;
    for (let i=0; i<lights.length; i++) {
      const b = lights[i]!;
      if (!(b.radius > 0)) throw new RangeError('Light radius must be positive');
      uniforms.bulbs.value[i]!.set(b.x,b.y,b.z,b.radius);
      pixelLightColor(settings,b,color);
      uniforms.tints.value[i]!.set(color.r,color.g,color.b, (color.r || color.g || color.b) ? b.halo ?? 0 : 0);
    }
  }
  function setEmber(useEmber: boolean, present: ShaderMaterial) {
    light.fragmentShader = shade(ramp,air,finish,useEmber,!!brush);
    present.fragmentShader = outputShader(useEmber);
    light.needsUpdate = present.needsUpdate = true;
  }
  return { light, sheets, uniforms, update, setEmber };
}

const outputShader = (ember: boolean) => /* glsl */ `
  uniform sampler2D frame;
  uniform vec2 offset, size;
  uniform float exposure, saturation;
  varying vec2 at;
  void main(){
    vec3 rgb = texture2D(frame,(at*(size-2.)+1.+offset)/size).rgb;
    ${ember ? emberGrade : ''}
    float luma = dot(rgb,vec3(.2126,.7152,.0722));
    gl_FragColor = vec4(mix(vec3(luma),rgb,saturation)*exposure,1.);
  }`;

export function pixelOutput(buffer: WebGLRenderTarget, offset: Vector2, ember = false) {
  return new ShaderMaterial({
    vertexShader: quad, depthTest:false, depthWrite:false,
    uniforms: { frame: {value:buffer.texture}, offset: {value:offset}, size: {value:new Vector2(buffer.width,buffer.height)},
      exposure: {value:1}, saturation: {value:1} },
    fragmentShader: outputShader(ember),
  });
}
