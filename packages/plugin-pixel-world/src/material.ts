import { Color, DoubleSide, FrontSide, GLSL3, ShaderMaterial, type Texture, type Vector3Like } from 'three';
import { leafFocusFragment } from './focus';
import { foliageSurface } from './foliage';

export interface PixelOcclusion {
  /** Live world-space position and projected radius in metres. A nonpositive radius closes the opening. */
  center: Vector3Like;
  radius: number;
  /** Stippled fraction of the radius, from 0 (hard edge) to 1. Defaults to .42 at material creation. */
  softness?: number;
}

export interface PixelSurface {
  /** Hex sRGB. The map follows Three's colorSpace convention. */
  color?: number;
  map?: Texture;
  alphaTest?: number;
  vertexColors?: boolean;
  /** Translate each instance in local space using a vec3 `instanceOffset` attribute. */
  instanceOffset?: boolean;
  /** Open only foreground pixels around the target in the main camera and picking passes. */
  occlusion?: PixelOcclusion;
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
#ifdef INSTANCE_OFFSET
  in vec3 instanceOffset;
#endif
#ifdef CROWN_FOCUS_LIMIT
  in float crownMask;
  flat out float crown;
#endif
#if defined(CROWN_FOCUS_LIMIT) || defined(LOCAL_OCCLUSION)
  out vec3 movingPoint;
#endif
#ifdef TAG_ATTRIBUTE
  in float surfaceTag;
  flat out float tag;
#endif
#ifdef FOLIAGE
  out float treePart;
  #if !defined(CROWN_FOCUS_LIMIT) && !defined(USE_INSTANCING)
    in float plantPart;
  #endif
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
  #ifdef INSTANCE_OFFSET
    transformed += instanceOffset;
  #endif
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
    #ifdef LAYERED_FOLIAGE
      // The most flexible outer sprays trail the gust at their attachment.
      gust += 1.42*max(0.,sway-.5);
    #endif
    float bend = sway * amplitude * (.32 + .60*sin(gust) + .24*sin(gust*1.9 + world.y + phase));
    world.xz += vec2(bend, bend*.38);
  #endif
  #ifdef CROWN_FOCUS_LIMIT
    crown = crownMask;
  #endif
  #if defined(CROWN_FOCUS_LIMIT) || defined(LOCAL_OCCLUSION)
    movingPoint = world.xyz;
  #endif
  #ifdef FOLIAGE
    // Static wood, swaying foliage and non-tree vertices in the merged batch.
    // A flower stem interpolates up from its fixed base and has no woody face.
    #ifdef CROWN_FOCUS_LIMIT
      treePart = sway == 0. ? -1. : crownMask;
    #elif defined(USE_INSTANCING)
      treePart = 0.;
    #else
      treePart = plantPart;
    #endif
  #endif
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragmentShader = /* glsl */ `
${foliageSurface}
in vec3 surfaceColor, surfaceNormal, restPoint;
in vec2 texCoord;
uniform float glow, ink, grain, phase;
#ifdef CROWN_FOCUS_LIMIT
  flat in float crown;
#endif
#if defined(CROWN_FOCUS_LIMIT) || defined(LOCAL_OCCLUSION)
  in vec3 movingPoint;
#endif
#ifdef LOCAL_OCCLUSION
  struct LocalOcclusion { vec3 center; float radius; };
  uniform LocalOcclusion occlusion;
  uniform float occlusionSoftness;
#endif
#ifdef TEXTURED
  uniform sampler2D baseMap;
  uniform float cutout;
#endif
${leafFocusFragment}
layout(location=0) out vec4 base;
layout(location=1) out vec4 directions;
#ifdef SURFACE_TAGS
  layout(location=2) out float category;
  #ifdef TAG_ATTRIBUTE
    flat in float tag;
  #endif
#endif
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
  #ifdef FOLIAGE
    vec2 leaf = vec2(0.);
    if (treePart > .5) leaf = leafAt(restPoint, surfaceNormal);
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
    if (crown > .5) revealActors(movingPoint, restPoint);
  #endif
  #ifdef LOCAL_OCCLUSION
    if (!mirrorPass && occlusion.radius > 0.) {
      vec3 d = mat3(viewMatrix) * (movingPoint - occlusion.center);
      float r = length(d.xy);
      if (d.z > .025 && r < occlusion.radius &&
          r < occlusion.radius * mix(1.,hash(floor(restPoint*32.)),occlusionSoftness)) discard;
    }
  #endif
  vec3 n = normalize(surfaceNormal);
  #if defined(DOUBLE_SIDED) && !defined(ROOTED_GRASS)
    if (!gl_FrontFacing) n = -n;
  #endif
  #ifdef FOLIAGE
    if (treePart > .5) {
      float lift = leaf.r - .53;
      float roll = leaf.g - .5;
      #ifdef LAYERED_FOLIAGE
        // Preserve the broad unlit bank. Thin clusters turn up at the light break.
        float shoulder = smoothstep(-.42,.48,n.y);
        float relief = (step(.36,leaf.r)+step(.68,leaf.r)-1.)*shoulder;
        n = normalize(n + vec3(roll*.26, relief*.26, -roll*.18));
        c *= vec3(1.) + vec3(.43,.37,.24)*relief;
      #else
        n = normalize(n + vec3(roll*.31, lift*.71, -roll*.23));
        c *= vec3(1.) + lift*vec3(1.32,1.08,.73);
      #endif
    } else if (treePart <= -1.) {
      // Interrupted strips follow the grain instead of a uniform stone speckle.
      vec3 grainCell = floor(restPoint*vec3(17.,2.8,17.) + restPoint.y*vec3(.72,0.,-.47));
      float strip = hash(grainCell);
      c *= .69 + .36*step(.23,strip) + .46*step(.84,strip);
    }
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
  owned: Set<ShaderMaterial>, tagged = false, pickPass = {value:false}, mirrorPass = {value:false}): PixelPaint {
  return (o) => {
    const tag = o.surfaceTag;
    if (tag !== undefined && tag !== 'attribute' && (!Number.isInteger(tag) || tag < 0 || tag > 255)) {
      throw new RangeError('surfaceTag must be an integer from 0 to 255 or attribute');
    }
    const softness = o.occlusion?.softness ?? .42;
    if (!(softness >= 0 && softness <= 1)) throw new RangeError('occlusion softness must be between 0 and 1');
    const material = new ShaderMaterial({
      glslVersion: GLSL3, vertexShader, fragmentShader,
      defines: { ...(o.map && { TEXTURED: 1 }), ...(o.wind && { BREEZE: 1 }), ...(o.water && { WATER: 1 }),
        ...(o.instanceOffset && { INSTANCE_OFFSET: 1 }), ...(o.occlusion && { LOCAL_OCCLUSION: 1 }),
        ...(tagged && { SURFACE_TAGS: 1 }),
        ...(tagged && tag !== undefined && (tag === 'attribute' ? { TAG_ATTRIBUTE: 1 } : { SURFACE_TAG: tag })) },
      uniforms: {
        tint: { value: new Color(o.color ?? 0xffffff) }, baseMap: {value: o.map ?? null}, cutout: {value: o.alphaTest ?? .5},
        phase: clock, solarPass, pickPass, mirrorPass, amplitude: { get value() { return (o.wind ?? 0) * wind.value; } },
        ...(o.occlusion && { occlusion: {value: o.occlusion}, occlusionSoftness: {value: softness} }),
        grain: {value: o.grain ?? 0}, glow: {value: o.emissive ?? 0}, ink: {value: o.ink ?? .68},
      },
      side: o.doubleSided ? DoubleSide : FrontSide, vertexColors: o.vertexColors ?? false,
    });
    owned.add(material);
    material.addEventListener('dispose', () => owned.delete(material));
    return material;
  };
}
