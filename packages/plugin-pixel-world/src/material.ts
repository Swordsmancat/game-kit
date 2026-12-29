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
  /** Flat R8 category, or supply a non-normalized `surfaceTag` vertex/instance attribute. */
  surfaceTag?: number | 'attribute';
}

export type PixelPaint = (options: PixelSurface) => ShaderMaterial;

const vertexShader = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
#ifdef BREEZE
  in float sway;
  uniform float phase, amplitude;
#endif
#ifdef ROOTED_GRASS
  in vec4 rootSlope;
#endif
#ifdef CROWN_FOCUS_LIMIT
  in float crownMask;
  flat out float crown;
  out vec3 movingPoint;
#endif
#ifdef TAG_ATTRIBUTE
  in float surfaceTag;
  flat out float tag;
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
  #ifdef ROOTED_GRASS
    // Both sides of each blade inherit the planted face, even as the tip bends.
    surfaceNormal = rootSlope.xyz;
    float middle = max(0.,1.-abs(sway-.21)/.21);
    float tip = smoothstep(.21,.72,sway) * (.25+.75*rootSlope.w);
    vec3 blade = instanceColor * mix(vec3(1.),vec3(.47,.72,.98),middle);
    surfaceColor = mix(blade,vec3(.86,.93,.25),tip*.84);
  #endif
  #ifdef TAG_ATTRIBUTE
    tag = surfaceTag;
  #endif
  #ifdef BREEZE
    float gust = dot(world.xz, vec2(.86,.63)) - phase * 2.3;
    float bend = sway * amplitude * (.32 + .60*sin(gust) + .24*sin(gust*1.9 + world.y + phase));
    world.xz += vec2(bend, bend*.38);
  #endif
  #ifdef CROWN_FOCUS_LIMIT
    crown = crownMask;
    movingPoint = world.xyz;
  #endif
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragmentShader = /* glsl */ `
in vec3 surfaceColor, surfaceNormal, restPoint;
in vec2 texCoord;
uniform float glow, ink, grain, phase;
#ifdef CROWN_FOCUS_LIMIT
  flat in float crown;
  in vec3 movingPoint;
  uniform int focusCount;
  uniform vec4 focusFoot[CROWN_FOCUS_LIMIT];
  uniform vec3 focusTip[CROWN_FOCUS_LIMIT];
  // Orthographic view: XY is projected distance in metres. Interpolate the
  // target's depth at the nearest projected point, not at the actor's origin.
  float foregroundDistance(vec3 p, vec3 a, vec3 b) {
    vec3 line = b - a;
    vec3 d = p - a;
    d -= line * clamp(dot(d.xy,line.xy)/max(.0001,dot(line.xy,line.xy)),0.,1.);
    return d.z > .14 ? length(d.xy) : 100.;
  }
#endif
#ifdef TEXTURED
  uniform sampler2D baseMap;
  uniform float cutout;
#endif
uniform bool solarPass;
layout(location=0) out vec4 base;
layout(location=1) out vec4 directions;
#ifdef SURFACE_TAGS
  layout(location=2) out float category;
  #ifdef TAG_ATTRIBUTE
    flat in float tag;
  #endif
#endif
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
  #ifdef SURFACE_TAGS
    #ifdef TAG_ATTRIBUTE
      category = tag / 255.;
    #elif defined(SURFACE_TAG)
      category = float(SURFACE_TAG) / 255.;
    #else
      category = 0.;
    #endif
  #endif
  if (solarPass) {
    #ifdef WATER
      discard;
    #endif
    base = vec4(0.);
    directions = vec4(0.);
    return;
  }
  #ifdef CROWN_FOCUS_LIMIT
    if (crown > .5) {
      vec3 up = viewMatrix[1].xyz;
      for (int i=0; i<focusCount; ++i) {
        vec4 foot = focusFoot[i];
        vec3 p = mat3(viewMatrix) * (movingPoint - foot.xyz);
        float d = foregroundDistance(p, .12*up, 1.53*up) - .72;
        if (foot.w > .5) {
          vec3 tip = mat3(viewMatrix) * (focusTip[i] - foot.xyz);
          d = min(d, foregroundDistance(p, .79*up, tip) - .37);
        }
        // Broken edges travel with the leaves, not with the viewport.
        if (d < .38 && d < .11 + .27*hash(floor(restPoint*vec3(4.,6.,4.)))) discard;
      }
    }
  #endif
  vec3 n = normalize(surfaceNormal);
  #if defined(DOUBLE_SIDED) && !defined(ROOTED_GRASS)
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

export function pixelPainter(clock: {value: number}, wind: {value: number}, solarPass: {value: boolean},
  owned: Set<ShaderMaterial>, tagged = false, pickPass = {value:false}): PixelPaint {
  return (o) => {
    const tag = o.surfaceTag;
    if (tag !== undefined && tag !== 'attribute' && (!Number.isInteger(tag) || tag < 0 || tag > 255)) {
      throw new RangeError('surfaceTag must be an integer from 0 to 255 or attribute');
    }
    const material = new ShaderMaterial({
      glslVersion: GLSL3, vertexShader, fragmentShader,
      defines: { ...(o.map && { TEXTURED: 1 }), ...(o.wind && { BREEZE: 1 }), ...(o.water && { WATER: 1 }),
        ...(tagged && { SURFACE_TAGS: 1 }),
        ...(tagged && tag !== undefined && (tag === 'attribute' ? { TAG_ATTRIBUTE: 1 } : { SURFACE_TAG: tag })) },
      uniforms: {
        tint: { value: new Color(o.color ?? 0xffffff) }, baseMap: {value: o.map ?? null}, cutout: {value: o.alphaTest ?? .5},
        phase: clock, solarPass, pickPass, amplitude: { get value() { return (o.wind ?? 0) * wind.value; } },
        grain: {value: o.grain ?? 0}, glow: {value: o.emissive ?? 0}, ink: {value: o.ink ?? .68},
      },
      side: o.doubleSided ? DoubleSide : FrontSide, vertexColors: o.vertexColors ?? false,
    });
    owned.add(material);
    material.addEventListener('dispose', () => owned.delete(material));
    return material;
  };
}
