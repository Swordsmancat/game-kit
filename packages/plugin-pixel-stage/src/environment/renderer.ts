import type {
  EnvironmentArt, PixelEnvironmentLook, PixelEnvironmentMode, PixelEnvironmentScene, PixelRipple, Pixels, Sky,
} from './model';
import { glow, gust } from './motion';
import { Pool } from './pool';
import { Showers } from './showers';
import { Vegetation } from './vegetation';

// Each switch combination is re-lit offline, including wet paving and shadows.
// Retain only changed offsets and RGB values, never the full transparent atlas.
function packDelta(pixels: Pixels): Uint32Array {
  let count = 0;
  for (let p = 3; p < pixels.length; p += 4) if (pixels[p]) count++;
  const result = new Uint32Array(count * 2);
  for (let p = 0, i = 0; p < pixels.length; p += 4) {
    if (!pixels[p + 3]) continue;
    result[i++] = p;
    result[i++] = pixels[p]! | (pixels[p + 1]! << 8) | (pixels[p + 2]! << 16);
  }
  return result;
}

/** Deterministic native-grid compositor. Art is read-only and may be shared by players. */
export class EnvironmentRenderer {
  private readonly mask: Pixels;
  private readonly bases: Record<Sky, Pixels>;
  private readonly deltas: Record<Sky, Uint32Array[]> = { sun: [], rain: [], after: [], night: [] };
  private activeDelta?: Uint32Array;
  private relit?: Pixels;
  private readonly pool?: Pool;
  private readonly showers: Showers;
  private readonly vegetation?: Vegetation;

  constructor(private readonly scene: PixelEnvironmentScene, art: EnvironmentArt) {
    this.mask = art.get('surface')!;
    this.bases = { sun: art.get('sun')!, rain: art.get('rain')!, after: art.get('after')!, night: art.get('night')! };
    for (const sky of ['rain', 'after', 'night'] as const) {
      for (let off = 1; off < (1 << scene.lamps.length); off++) {
        this.deltas[sky][off] = packDelta(art.get(`${sky}-${off}`)!);
      }
    }
    if (scene.pool) this.pool = new Pool(scene.width, scene.pool, art);
    if (scene.plants) this.vegetation = new Vegetation(scene.width, scene.height, scene.plants, art);
    this.showers = new Showers(scene, this.mask);
  }

  private plate(sky: Sky, off: number): Pixels {
    const delta = this.deltas[sky][off], base = this.bases[sky];
    if (!delta) return base;
    const src = this.relit ??= new Uint8ClampedArray(base.length);
    if (this.activeDelta !== delta) {
      src.set(base);
      for (let j = 0; j < delta.length; j += 2) {
        const p = delta[j]!, color = delta[j + 1]!;
        src[p] = color & 255;
        src[p + 1] = (color >> 8) & 255;
        src[p + 2] = color >> 16;
      }
      this.activeDelta = delta;
    }
    return src;
  }

  paint(dst: Pixels, time: number, look: PixelEnvironmentLook, mode: PixelEnvironmentMode, ripples: readonly PixelRipple[]): void {
    const src = this.plate(look.sky, look.off);
    dst.set(src);
    if (mode === 'original') return;
    const pool = look.water ? this.pool : undefined, full = mode === 'full';
    const rain = look.rain && look.sky !== 'sun';
    if (!pool && !full) return;
    pool?.begin(time, look, ripples);
    if (rain) this.showers.prepare(dst, time, look, pool, full);
    pool?.paint(dst, src, time, look);
    if (!full) return;

    const breeze = look.wind > 0 && look.sway > 0;
    if (breeze) {
      if (look.plants) this.vegetation?.paint(dst, time, look);
      if (this.scene.flag) this.pennant(dst, src, time, look, this.scene.flag);
    }
    if (look.sky !== 'sun') this.halos(dst, time, look.off);
    if (rain) this.showers.falling(dst, time, look);
    if (look.sky === 'sun' && breeze && look.plants) this.showers.petals(dst, time, look);
  }

  private halos(dst: Pixels, time: number, off: number): void {
    const { width, height, lamps } = this.scene;
    const radius = 25;
    for (let i = 0; i < lamps.length; i++) {
      if (off & (1 << i)) continue;
      const [x, y] = lamps[i]!, cx = Math.round(x), cy = Math.round(y);
      const k = .32 + .115 * Math.sin(time * 4 + x);
      for (let v = Math.max(0, cy - radius); v <= cy + radius && v < height; v++) {
        for (let u = Math.max(0, cx - radius); u <= cx + radius && u < width; u++) {
          const t = 1 - ((u - cx) ** 2 + (v - cy) ** 2) / (radius * radius);
          if (t > 0) glow(dst, (v * width + u) * 4, 68 * k * t * t, 35 * k * t * t, 9 * k * t * t);
        }
      }
    }
  }

  private pennant(
    dst: Pixels, src: Pixels, time: number, look: PixelEnvironmentLook,
    flag: NonNullable<PixelEnvironmentScene['flag']>,
  ): void {
    const { width, height } = this.scene;
    const [left, top, right, bottom, foot] = flag;
    const root = left - 1, span = right - root;
    const wind = gust(time, root, width, look), phase = time * 5.8;
    const back = right + 1;
    // Remove cloth only. The pole and its foot stay registered to the masonry.
    for (let y = top; y <= bottom; y++) {
      const q = 4 * (y * width + back);
      for (let x = y >= bottom - 2 ? foot + 1 : left; x <= right; x++) {
        const p = 4 * (y * width + x);
        if (this.mask[p + 1] !== 5) continue;
        for (let i = 0; i < 3; i++) dst[p + i] = src[q + i]!;
      }
    }
    let previous = root;
    for (let x = left; x <= right; x++) {
      const a = (x - root) / span, wave = Math.sin(phase - look.direction * a * 5.2);
      const lift = Math.round(look.sway * a * (wave * (1.85 * look.wind + wind * 1.6) - wind * 3));
      const curl = a * a * look.sway * ((1.1 + wave) * look.wind + wind * 3.7 * look.direction);
      const u = Math.max(left, Math.min(previous + 1, x - Math.round(curl)));
      previous = u;
      const light = 1 - a * (.11 + .105 * Math.cos(phase - look.direction * a * 5.2));
      for (let y = top; y <= bottom; y++) {
        if ((x <= foot && y >= bottom - 2) || y + lift < 0 || y + lift >= height) continue;
        const p = 4 * (y * width + x);
        if (this.mask[p + 1] !== 5) continue;
        const q = 4 * ((y + lift) * width + u);
        for (let i = 0; i < 3; i++) dst[q + i] = src[p + i]! * light;
      }
    }
  }
}
