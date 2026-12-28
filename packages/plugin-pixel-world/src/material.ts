import { Color, DoubleSide, FrontSide, GLSL3, ShaderMaterial, type Texture } from 'three';

export interface PixelSurface {
  /** Hex sRGB. The map follows Three's colorSpace convention. */
  color?: number;
  map?: Texture;
  alphaTest?: number;
  vertexColors?: boolean;
  /** Displacement in metres at sway=1. Supply a float 'sway' attribute on the geometry. */
  wind?: number;
  emissive?: number;
  grain?: number;
  ink?: number;
  doubleSided?: boolean;
  /** Water ripples run in world space on a stepped clock. */
  water?: boolean;
}

export type PixelPaint = (options: PixelSurface) => ShaderMaterial;

const vertexShader = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
#ifdef BREEZE
  in float sway;
  uniform float phase, amplitude;
#endif
uniform vec3 tint;
out vec3 surfaceColor, surfaceNormal, restPoint;
out vec2 texCoord;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 world = vec4(transformed, 1.);
  surfaceColor = tint;
  #ifdef USE_COLOR
    surfaceColor *= color.rgb;
  #endif
  #ifdef USE_INSTANCING
    world = instanceMatrix * world;
  #endif
  #ifdef USE_INSTANCING_COLOR
    surfaceColor *= instanceColor;
  #endif
  world = modelMatrix * world;
  restPoint = world.xyz;
  texCoord = uv;
  surfaceNormal = normalize(transformedNormal * mat3(viewMatrix));
  #ifdef BREEZE
    float gust = dot(world.xz, vec2(.86,.63)) - phase * 2.3;
    float bend = sway * amplitude * (.32 + .60*sin(gust) + .24*sin(gust*1.9 + world.y + phase));
    world.xz += vec2(bend, bend*.38);
  #endif
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragmentShader = /* glsl */ `
in vec3 surfaceColor, surfaceNormal, restPoint;
in vec2 texCoord;
uniform float glow, ink, grain, phase;
#ifdef TEXTURED
  uniform sampler2D baseMap;
  uniform float cutout;
#endif
uniform bool solarPass;
layout(location=0) out vec4 base;
layout(location=1) out vec4 directions;
float hash(vec3 p) {
  p = fract(p * vec3(.1031,.11369,.13787));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}
void main() {
  vec3 c = surfaceColor;
  #ifdef TEXTURED
    vec4 sampleColor = texture(baseMap, texCoord);
    if (sampleColor.a < cutout) discard;
    c *= sampleColor.rgb;
  #endif
  if (solarPass) {
    #ifdef WATER
      discard;
    #endif
    base = vec4(0.);
    directions = vec4(0.);
    return;
  }
  vec3 n = normalize(surfaceNormal);
  #ifdef DOUBLE_SIDED
    if (!gl_FrontFacing) n = -n;
  #endif
  // Grain is anchored in metres before wind deformation, never in screen UVs.
  float patches = hash(floor(restPoint*vec3(3.,5.,3.)));
  float chips = hash(floor(restPoint*vec3(9.,14.,9.)));
  c *= 1. + grain*(.43*(patches-.5) + .27*(step(.83,chips)-step(chips,.13)));
  #ifdef WATER
    vec2 p = floor(restPoint.xz * vec2(11.,17.));
    float wave = sin(p.y*2.6 + floor(phase*8.)*.32 + p.x*.22) + sin(p.x*.49-p.y*.51);
    c *= .8 + .21*step(.05,wave);
    if (wave > 1.86) c += vec3(.27,.4,.27);
  #endif
  base = vec4(sRGBTransferOETF(vec4(c,1.)).rgb,ink);
  directions = vec4(n*.5+.5,glow);
}`;

export function pixelPainter(clock: {value: number}, wind: {value: number}, solarPass: {value: boolean}, owned: Set<ShaderMaterial>): PixelPaint {
  return (o) => {
    const material = new ShaderMaterial({
      glslVersion: GLSL3, vertexShader, fragmentShader,
      defines: { ...(o.map && { TEXTURED: 1 }), ...(o.wind && { BREEZE: 1 }), ...(o.water && { WATER: 1 }) },
      uniforms: {
        tint: { value: new Color(o.color ?? 0xffffff) }, baseMap: {value: o.map ?? null}, cutout: {value: o.alphaTest ?? .5},
        phase: clock, solarPass, amplitude: { get value() { return (o.wind ?? 0) * wind.value; } },
        grain: {value: o.grain ?? 0}, glow: {value: o.emissive ?? 0}, ink: {value: o.ink ?? .68},
      },
      side: o.doubleSided ? DoubleSide : FrontSide, vertexColors: o.vertexColors ?? false,
    });
    owned.add(material);
    material.addEventListener('dispose', () => owned.delete(material));
    return material;
  };
}
