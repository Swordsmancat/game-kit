import { Filter, GlProgram, Matrix, type Sprite, type Texture, UniformGroup } from 'pixi.js';
import { hexToLinear } from './paletteLut';

export interface NormalKeyLight {
  /** Normalized direction towards the key light in sprite space (default: `[-0.55, -0.65, 0.52]` = upper-left). */
  readonly dir?: readonly [number, number, number];
  readonly color?: number | string;
  readonly intensity?: number;
  /** Half-Lambert wrap factor in `[0, 1]` (default: `0.25` keeps shadow sides softly modelled). */
  readonly wrap?: number;
}

export interface NormalPointLight {
  /** Light X in sprite-local normalized UV `[0, 1]` (or pixels when `texSize` is provided). */
  readonly x: number;
  /** Light Y in sprite-local normalized UV `[0, 1]` (or pixels when `texSize` is provided). */
  readonly y: number;
  /** Light height Z above the surface in the same unit as radius (default: `0.25` UV or `12` px). */
  readonly z?: number;
  /** Falloff radius in the same unit as x/y (`> 0`). */
  readonly radius: number;
  readonly color: number | string;
  readonly intensity: number;
}

export interface NormalLightFilterOptions {
  /** Tangent-space normal map texture (`RGB = normal * 0.5 + 0.5`, green pointing up, flat `#8080ff` — exact `pxl` `_n.png` format). */
  readonly normalTexture: Texture;
  /** Bind the lit sprite for anchor, transforms, clipping and padding. Omit to light the full filter rectangle. */
  readonly sprite?: Sprite;
  readonly ambientColor?: number | string;
  readonly ambientIntensity?: number;
  readonly keyLight?: NormalKeyLight;
  /** Up to 4 local point lights. */
  readonly pointLights?: readonly NormalPointLight[];
  /** Normal relief multiplier (default: `1.0`). */
  readonly relief?: number;
  /** Clamp peak lit brightness on non-emissive surfaces so highlights stay under emitters (default: `1.0`). */
  readonly litClamp?: number;
  /** Optional `[width, height]` in sprite pixels; when provided, `pointLights` x/y/z/radius are interpreted in sprite pixels instead of 0..1 UVs. */
  readonly texSize?: readonly [number, number];
}

export interface NormalLightFilterHandle {
  readonly filter: Filter;
  setNormalTexture(texture: Texture): void;
  setAmbient(color: number | string, intensity?: number): void;
  setKeyLight(key: NormalKeyLight): void;
  setPointLights(lights: readonly NormalPointLight[], texSize?: readonly [number, number]): void;
  setRelief(strength: number): void;
  setLitClamp(clamp: number): void;
  destroy(): void;
}

// Pixi's filter quad spans the active frame, which can be smaller than its pooled texture.
// Interpolate the two affine maps from the vertices, not once per pixel or per light.
const NORMAL_LIGHT_VERT = /* glsl */ `
in vec2 aPosition;
out vec2 vTextureCoord;
out vec2 vLocalUV;
out vec2 vNormalUV;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
uniform mat3 uInputToLocal;
uniform mat3 uLocalToNormal;

void main() {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  vec2 clip = position * (2.0 / uOutputTexture.xy) - 1.0;
  gl_Position = vec4(clip.x, clip.y * uOutputTexture.z, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
  vLocalUV = (uInputToLocal * vec3(vTextureCoord, 1.0)).xy;
  vNormalUV = (uLocalToNormal * vec3(vLocalUV, 1.0)).xy;
}
`;

const NORMAL_LIGHT_FRAG = /* glsl */ `
in vec2 vTextureCoord;
in vec2 vLocalUV;
in vec2 vNormalUV;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uNormalMap;
uniform vec4 uNormalClamp;

uniform vec4 uAmbient;        // rgb = linear ambient * intensity, w = relief
uniform vec4 uKeyDir;         // xyz = normalized key dir, w = wrap
uniform vec4 uKeyColor;       // rgb = linear key colour * intensity, w = litClamp
uniform vec4 uPointPos[4];    // xy = uv pos, z = z height, w = invRadius (0 = disabled)
uniform vec4 uPointCol[4];    // rgb = linear colour * intensity, w = aspect (w/h)

vec3 srgbToLin(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 linToSrgb(vec3 c) {
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}

void main() {
  vec4 albedo = texture(uTexture, vTextureCoord);
  if (albedo.a <= 0.001) {
    finalColor = albedo;
    return;
  }

  vec3 baseLin = srgbToLin(albedo.rgb / albedo.a);
  vec4 nSample = texture(uNormalMap, clamp(vNormalUV, uNormalClamp.xy, uNormalClamp.zw));
  vec3 n = nSample.a > 0.01 ? (nSample.rgb * 2.0 - 1.0) : vec3(0.0, 0.0, 1.0);
  // Flip green channel because pxl/Godot tangent-space normal maps encode +Y up while screen UV has +Y down.
  n.y = -n.y;
  n.xy *= uAmbient.w;
  n = normalize(n);

  // Ambient + Directional Key Light (with wrap)
  float wrap = uKeyDir.w;
  float ndl = clamp((dot(n, uKeyDir.xyz) + wrap) / (1.0 + wrap), 0.0, 1.0);
  vec3 totalLight = uAmbient.rgb + uKeyColor.rgb * ndl;

  // Up to 4 dynamic point lights
  for (int i = 0; i < 4; i++) {
    float invR = uPointPos[i].w;
    if (invR <= 0.0) continue;
    float aspect = uPointCol[i].w;
    vec3 delta = vec3(
      (uPointPos[i].x - vLocalUV.x) * aspect,
      uPointPos[i].y - vLocalUV.y,
      uPointPos[i].z
    );
    float dist = length(delta);
    float atten = clamp(1.0 - dist * invR, 0.0, 1.0);
    atten *= atten;
    float pNdl = max(0.0, dot(n, normalize(delta)));
    totalLight += uPointCol[i].rgb * (pNdl * atten);
  }

  vec3 lit = baseLin * totalLight;
  float cap = uKeyColor.w;
  float peak = max(lit.r, max(lit.g, lit.b));
  if (peak > cap && peak > 0.0) {
    lit *= cap / peak;
  }

  vec3 outSrgb = linToSrgb(lit);
  finalColor = vec4(outSrgb * albedo.a, albedo.a);
}
`;

function normalizeDir(dir: readonly [number, number, number]): [number, number, number] {
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  return [dir[0] / len, dir[1] / len, dir[2] / len];
}

function packPointLights(
  lights: readonly NormalPointLight[],
  texSize: readonly [number, number] | undefined,
  posOut: Float32Array,
  colOut: Float32Array,
): void {
  posOut.fill(0);
  colOut.fill(0);
  const w = texSize ? Math.max(1, texSize[0]) : 1;
  const h = texSize ? Math.max(1, texSize[1]) : 1;
  const aspect = w / h;

  const count = Math.min(4, lights.length);
  for (let i = 0; i < count; i += 1) {
    const l = lights[i]!;
    const ux = l.x / w;
    const uy = l.y / h;
    const uz = (l.z ?? (texSize ? 12 : 0.25)) / h;
    const radiusV = Math.max(1e-4, l.radius / h);
    const [r, g, b] = hexToLinear(l.color);
    const k = Math.max(0, l.intensity);
    posOut[i * 4] = ux;
    posOut[i * 4 + 1] = uy;
    posOut[i * 4 + 2] = uz;
    posOut[i * 4 + 3] = 1 / radiusV;
    colOut[i * 4] = r * k;
    colOut[i * 4 + 1] = g * k;
    colOut[i * 4 + 2] = b * k;
    colOut[i * 4 + 3] = aspect;
  }
}

/**
 * Lightweight PixiJS v8 tangent-space normal-map lighting filter designed to consume `_n.png`
 * normal maps produced by `pxl` (`bump("dome"|"bevel"|"luma")` / `normals(...)`).
 *
 * Stacks cleanly before `createPaletteSnapFilter` so normal-lit brick walls, props, and bosses
 * snap back onto the game's `visual-bible.json` palette.
 */
export function createNormalLightFilter(options: NormalLightFilterOptions): NormalLightFilterHandle {
  const ambLin = hexToLinear(options.ambientColor ?? 0x303848);
  const ambInt = options.ambientIntensity ?? 0.35;
  const key = options.keyLight ?? {};
  const keyDir = normalizeDir(key.dir ?? [-0.55, -0.65, 0.52]);
  const keyLin = hexToLinear(key.color ?? 0xffe4c4);
  const keyInt = key.intensity ?? 1.2;

  const pointPos = new Float32Array(16);
  const pointCol = new Float32Array(16);
  let activeTexSize = options.texSize;
  packPointLights(options.pointLights ?? [], activeTexSize, pointPos, pointCol);

  let { sprite } = options;
  const inputToLocal = new Matrix();
  const normalUV = options.normalTexture.textureMatrix;
  const normalUniforms = new UniformGroup({
    uInputToLocal: { value: inputToLocal, type: 'mat3x3<f32>' },
    uLocalToNormal: { value: normalUV.mapCoord, type: 'mat3x3<f32>' },
    uNormalClamp: { value: normalUV.uClampFrame, type: 'vec4<f32>' },
    uAmbient: {
      value: new Float32Array([
        ambLin[0] * ambInt,
        ambLin[1] * ambInt,
        ambLin[2] * ambInt,
        options.relief ?? 1,
      ]),
      type: 'vec4<f32>',
    },
    uKeyDir: {
      value: new Float32Array([keyDir[0], keyDir[1], keyDir[2], key.wrap ?? 0.25]),
      type: 'vec4<f32>',
    },
    uKeyColor: {
      value: new Float32Array([
        keyLin[0] * keyInt,
        keyLin[1] * keyInt,
        keyLin[2] * keyInt,
        options.litClamp ?? 1,
      ]),
      type: 'vec4<f32>',
    },
    uPointPos: { value: pointPos, type: 'vec4<f32>', size: 4 },
    uPointCol: { value: pointCol, type: 'vec4<f32>', size: 4 },
  });

  const glProgram = GlProgram.from({
    vertex: NORMAL_LIGHT_VERT,
    fragment: NORMAL_LIGHT_FRAG,
    name: 'game-kit-normal-light-filter',
  });

  const filter = new Filter({
    glProgram,
    antialias: 'off',
    resources: {
      normalUniforms,
      uNormalMap: options.normalTexture.source,
    },
  });

  filter.apply = (manager, input, output, clear) => {
    if (sprite) {
      manager.calculateSpriteMatrix(inputToLocal, sprite);
    } else {
      inputToLocal.set(input.source.width / input.frame.width, 0, 0, input.source.height / input.frame.height, 0, 0);
    }
    manager.applyFilter(filter, input, output, clear);
  };

  let disposed = false;

  return {
    filter,
    setNormalTexture(texture) {
      if (disposed) return;
      filter.resources.uNormalMap = texture.source;
      normalUniforms.uniforms.uLocalToNormal = texture.textureMatrix.mapCoord;
      normalUniforms.uniforms.uNormalClamp = texture.textureMatrix.uClampFrame;
    },
    setAmbient(color, intensity = 1) {
      if (disposed) return;
      const [r, g, b] = hexToLinear(color);
      const u = normalUniforms.uniforms.uAmbient as Float32Array;
      u[0] = r * intensity;
      u[1] = g * intensity;
      u[2] = b * intensity;
    },
    setKeyLight(nextKey) {
      if (disposed) return;
      if (nextKey.dir) {
        const d = normalizeDir(nextKey.dir);
        const ud = normalUniforms.uniforms.uKeyDir as Float32Array;
        ud[0] = d[0];
        ud[1] = d[1];
        ud[2] = d[2];
      }
      if (nextKey.wrap !== undefined) {
        (normalUniforms.uniforms.uKeyDir as Float32Array)[3] = Math.max(0, Math.min(1, nextKey.wrap));
      }
      if (nextKey.color !== undefined || nextKey.intensity !== undefined) {
        const [r, g, b] = hexToLinear(nextKey.color ?? 0xffffff);
        const k = nextKey.intensity ?? 1;
        const uc = normalUniforms.uniforms.uKeyColor as Float32Array;
        uc[0] = r * k;
        uc[1] = g * k;
        uc[2] = b * k;
      }
    },
    setPointLights(lights, texSize) {
      if (disposed) return;
      if (texSize) activeTexSize = texSize;
      packPointLights(lights, activeTexSize, pointPos, pointCol);
      normalUniforms.update();
    },
    setRelief(strength) {
      if (disposed) return;
      (normalUniforms.uniforms.uAmbient as Float32Array)[3] = Math.max(0, strength);
    },
    setLitClamp(clamp) {
      if (disposed) return;
      (normalUniforms.uniforms.uKeyColor as Float32Array)[3] = Math.max(0.1, clamp);
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      sprite = undefined;
      filter.destroy();
    },
  };
}
