import { BufferImageSource, Filter, GlProgram, UniformGroup, defaultFilterVert } from 'pixi.js';
import {
  buildPaletteLUT,
  type PackedPaletteLut,
  type PaletteLutOptions,
} from './paletteLut';

export interface PaletteSnapFilterOptions extends PaletteLutOptions {
  /** Primary target palette (1..256 0xRRGGBB or '#rrggbb' colours, e.g. from `visual-bible.json` + `mixRamps`). */
  readonly palette: readonly (number | string)[];
  /** Optional secondary palette for flicker-free ordered environment spread (e.g. day -> dusk). */
  readonly paletteB?: readonly (number | string)[] | null;
  /** Initial spread level in `[0, 1]` between `palette` (0) and `paletteB` (1). Default: `0`. */
  readonly spreadLevel?: number;
  /** Spread cell size in art pixels (default: `2`). */
  readonly spreadCell?: number;
  /** Spread Bayer rotation offset `0..63` (default: `0`). */
  readonly spreadTurn?: number;
  /** Ordered Bayer 4x4 dither width (`0` = hard palette bands, `0.03..0.15` = crisp seam dither). Default: `0.06`. */
  readonly dither?: number;
  /** Current stage art-pixel scale (so Bayer grid aligns to art pixels rather than display pixels). Default: `1`. */
  readonly pixelScale?: number;
}

export interface PaletteSnapFilterHandle {
  readonly filter: Filter;
  setPalette(colors: readonly (number | string)[], opts?: PaletteLutOptions): void;
  setPaletteB(colors: readonly (number | string)[] | null, opts?: PaletteLutOptions): void;
  setSpread(level: number, options?: { readonly cell?: number; readonly turn?: number }): void;
  setDither(width: number): void;
  setPixelScale(scale: number): void;
  setScrollOffset(x: number, y: number): void;
  destroy(): void;
}

const PALETTE_SNAP_FRAG = /* glsl */ `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uLutA;
uniform sampler2D uPalA;
uniform sampler2D uLutB;
uniform sampler2D uPalB;

uniform vec4 uSnapParams;   // x = lutSize, y = ditherWidth, z = pixelScale, w = spreadLevel
uniform vec4 uSpreadParams; // x = scrollX, y = scrollY, z = spreadCell, w = spreadTurn

float bayer4Index(vec2 p) {
  float x = mod(floor(p.x), 4.0);
  float y = mod(floor(p.y), 4.0);
  if (x < 0.0) x += 4.0;
  if (y < 0.0) y += 4.0;
  int idx = int(y * 4.0 + x + 0.5);
  int m = 0;
  if (idx == 0) m = 0; else if (idx == 1) m = 8; else if (idx == 2) m = 2; else if (idx == 3) m = 10;
  else if (idx == 4) m = 12; else if (idx == 5) m = 4; else if (idx == 6) m = 14; else if (idx == 7) m = 6;
  else if (idx == 8) m = 3; else if (idx == 9) m = 11; else if (idx == 10) m = 1; else if (idx == 11) m = 9;
  else if (idx == 12) m = 15; else if (idx == 13) m = 7; else if (idx == 14) m = 13; else m = 5;
  return float(m);
}

float spread8(vec2 q, float turn) {
  float m4 = bayer4Index(q);
  float q2x = mod(floor(q.x * 0.25), 2.0);
  float q2y = mod(floor(q.y * 0.25), 2.0);
  if (q2x < 0.0) q2x += 2.0;
  if (q2y < 0.0) q2y += 2.0;
  float b2 = q2y < 0.5 ? (q2x < 0.5 ? 0.0 : 2.0) : (q2x < 0.5 ? 3.0 : 1.0);
  float i = mod(m4 * 4.0 + b2 + turn, 64.0);
  return (i + 0.5) / 64.0;
}

vec3 snapFromLut(sampler2D lutTex, sampler2D palTex, vec3 srgb, float N, float thr, float ditherW) {
  vec3 cl = clamp(srgb, 0.0, 0.9999);
  float r = floor(cl.r * N);
  float g = floor(cl.g * N);
  float b = floor(cl.b * N);
  vec2 lutUv = vec2((b * N + r + 0.5) / (N * N), (g + 0.5) / N);
  vec4 entry = texture(lutTex, lutUv);
  float i1 = floor(entry.r * 255.0 + 0.5);
  float i2 = floor(entry.g * 255.0 + 0.5);
  float t = entry.b * 0.5;
  float prob = ditherW > 0.0001 ? max(0.0, 0.5 - (0.5 - t) / ditherW) : 0.0;
  float chosen = prob > thr ? i2 : i1;
  return texture(palTex, vec2((chosen + 0.5) / 256.0, 0.5)).rgb;
}

void main() {
  vec4 src = texture(uTexture, vTextureCoord);
  if (src.a <= 0.001) {
    finalColor = src;
    return;
  }

  vec3 srgb = src.rgb / src.a;
  float N = uSnapParams.x;
  float ditherW = uSnapParams.y;
  float pxScale = max(1.0, uSnapParams.z);
  float spreadLevel = uSnapParams.w;

  vec2 artPx = floor(gl_FragCoord.xy / pxScale) + uSpreadParams.xy;
  float thr = (bayer4Index(artPx) + 0.5) / 16.0;

  bool useB = false;
  if (spreadLevel >= 0.999) {
    useB = true;
  } else if (spreadLevel > 0.001) {
    float cell = max(1.0, uSpreadParams.z);
    vec2 q = floor((artPx + 0.5) / cell);
    useB = spread8(q, uSpreadParams.w) < spreadLevel;
  }

  vec3 snapped = useB
    ? snapFromLut(uLutB, uPalB, srgb, N, thr, ditherW)
    : snapFromLut(uLutA, uPalA, srgb, N, thr, ditherW);

  finalColor = vec4(snapped * src.a, src.a);
}
`;

function createLutSources(lut: PackedPaletteLut): {
  readonly lutSource: BufferImageSource;
  readonly palSource: BufferImageSource;
} {
  const lutSource = new BufferImageSource({
    resource: lut.data,
    width: lut.stripWidth,
    height: lut.stripHeight,
    format: 'rgba8unorm',
    scaleMode: 'nearest',
    addressMode: 'clamp-to-edge',
    alphaMode: 'no-premultiply-alpha',
  });
  const palSource = new BufferImageSource({
    resource: lut.paletteRgba,
    width: 256,
    height: 1,
    format: 'rgba8unorm',
    scaleMode: 'nearest',
    addressMode: 'clamp-to-edge',
    alphaMode: 'no-premultiply-alpha',
  });
  return { lutSource, palSource };
}

/**
 * Opt-in PixiJS v8 post-lighting Oklab palette-snap filter with world-anchored Bayer 4x4 dithering
 * and optional ordered environment spread between two palettes (adapted from `xikhar/pixelcore`, MIT).
 *
 * Mount on a `PixelStage` layer or container (`container.filters = [handle.filter]`) to lock
 * dynamically lit HD-Pixel art strictly back onto a deliberate retro palette.
 */
export function createPaletteSnapFilter(options: PaletteSnapFilterOptions): PaletteSnapFilterHandle {
  const baseLutOpts: PaletteLutOptions = {
    size: options.size,
    maxDitherDist: options.maxDitherDist,
    chromaWeight: options.chromaWeight,
    deadZone: options.deadZone,
  };

  const lutA = buildPaletteLUT(options.palette, baseLutOpts);
  let sourcesA = createLutSources(lutA);
  let sourcesB = options.paletteB
    ? createLutSources(buildPaletteLUT(options.paletteB, baseLutOpts))
    : null;

  const snapUniforms = new UniformGroup({
    uSnapParams: {
      value: new Float32Array([
        lutA.size,
        options.dither ?? 0.06,
        Math.max(1, options.pixelScale ?? 1),
        options.paletteB ? Math.max(0, Math.min(1, options.spreadLevel ?? 0)) : 0,
      ]),
      type: 'vec4<f32>',
    },
    uSpreadParams: {
      value: new Float32Array([
        0,
        0,
        Math.max(1, options.spreadCell ?? 2),
        (options.spreadTurn ?? 0) & 63,
      ]),
      type: 'vec4<f32>',
    },
  });

  const glProgram = GlProgram.from({
    vertex: defaultFilterVert,
    fragment: PALETTE_SNAP_FRAG,
    name: 'game-kit-palette-snap-filter',
  });

  const filter = new Filter({
    glProgram,
    antialias: 'off',
    resources: {
      snapUniforms,
      uLutA: sourcesA.lutSource,
      uPalA: sourcesA.palSource,
      uLutB: (sourcesB ?? sourcesA).lutSource,
      uPalB: (sourcesB ?? sourcesA).palSource,
    },
  });

  let disposed = false;

  return {
    filter,
    setPalette(colors, opts) {
      if (disposed) return;
      const next = buildPaletteLUT(colors, opts ?? baseLutOpts);
      const nextSources = createLutSources(next);
      const prev = sourcesA;
      sourcesA = nextSources;
      filter.resources.uLutA = sourcesA.lutSource;
      filter.resources.uPalA = sourcesA.palSource;
      if (!sourcesB) {
        filter.resources.uLutB = sourcesA.lutSource;
        filter.resources.uPalB = sourcesA.palSource;
      }
      (snapUniforms.uniforms.uSnapParams as Float32Array)[0] = next.size;
      prev.lutSource.destroy();
      prev.palSource.destroy();
    },
    setPaletteB(colors, opts) {
      if (disposed) return;
      const prevB = sourcesB;
      if (!colors || colors.length === 0) {
        sourcesB = null;
        filter.resources.uLutB = sourcesA.lutSource;
        filter.resources.uPalB = sourcesA.palSource;
        (snapUniforms.uniforms.uSnapParams as Float32Array)[3] = 0;
      } else {
        const next = buildPaletteLUT(colors, opts ?? baseLutOpts);
        sourcesB = createLutSources(next);
        filter.resources.uLutB = sourcesB.lutSource;
        filter.resources.uPalB = sourcesB.palSource;
      }
      prevB?.lutSource.destroy();
      prevB?.palSource.destroy();
    },
    setSpread(level, spreadOpts) {
      if (disposed) return;
      const params = snapUniforms.uniforms.uSnapParams as Float32Array;
      params[3] = sourcesB ? Math.max(0, Math.min(1, level)) : 0;
      const sp = snapUniforms.uniforms.uSpreadParams as Float32Array;
      if (spreadOpts?.cell !== undefined) sp[2] = Math.max(1, spreadOpts.cell);
      if (spreadOpts?.turn !== undefined) sp[3] = spreadOpts.turn & 63;
    },
    setDither(width) {
      if (disposed) return;
      (snapUniforms.uniforms.uSnapParams as Float32Array)[1] = Math.max(0, width);
    },
    setPixelScale(scale) {
      if (disposed) return;
      (snapUniforms.uniforms.uSnapParams as Float32Array)[2] = Math.max(1, scale);
    },
    setScrollOffset(x, y) {
      if (disposed) return;
      const sp = snapUniforms.uniforms.uSpreadParams as Float32Array;
      sp[0] = Math.round(x);
      sp[1] = Math.round(y);
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      filter.destroy();
      sourcesA.lutSource.destroy();
      sourcesA.palSource.destroy();
      sourcesB?.lutSource.destroy();
      sourcesB?.palSource.destroy();
    },
  };
}
