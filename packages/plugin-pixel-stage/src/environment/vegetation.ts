import type { EnvironmentArt, Kind, PixelEnvironmentLook, PixelEnvironmentScene, Pixels, Sky } from './model';
import { blend, clamp, gust } from './motion';

type Plants = NonNullable<PixelEnvironmentScene['plants']>;
type Sprite = {
  kind: Kind; y: number; h: number; ax: number; ay: number;
  phase: number; reach: number; runs: Int32Array;
};

// Packed clean plates are stacked vertically in this order.
const skies: Sky[] = ['sun', 'rain', 'after', 'night'];

// Turning a leaf exposes brighter inks from its own seven-colour ramp only.
function palette(inks: [number, number, number][]): Pixels {
  const colors = inks.length, rgb = new Uint8ClampedArray(17 * colors * 3);
  for (let step = 0; step <= 16; step++) for (let i = 0; i < colors; i++) {
    const p = (step * colors + i) * 3, last = Math.min(colors - 1, i + 6 - i % 7);
    const lo = Math.min(last, i + (step >> 3)), hi = Math.min(last, lo + 1);
    const a = inks[lo]!, b = inks[hi]!, f = (step % 8) / 8;
    for (let c = 0; c < 3; c++) rgb[p + c] = a[c]! + (b[c]! - a[c]!) * f;
  }
  return rgb;
}

export class Vegetation {
  private readonly sprites: Sprite[] = [];
  private readonly inks: Pixels[];
  private readonly bare: Pixels;
  private readonly footprint: Uint32Array;
  private readonly shade: Pixels;
  private readonly drift: Int16Array;
  private readonly mask: Pixels;

  constructor(
    private readonly width: number, private readonly height: number,
    private readonly plants: Plants, art: EnvironmentArt,
  ) {
    this.mask = art.get('surface')!;
    this.bare = art.get('vegetation-bare')!;
    this.shade = art.get('vegetation-shade')!;
    this.drift = new Int16Array(plants.shade[2]);
    this.inks = skies.map(sky => palette(plants.palettes[sky]));
    const [cx, cy, rx, ry] = plants.crown;
    const sheet = art.get('vegetation')!, covered = new Uint8Array(width * height);
    let count = 0;
    for (const [kind, x, y, ax, ay, u, v, w, h] of plants.sprites) {
      // Retain overlaps and offscreen painted edges that may swing into view.
      // Each row begins with the next row's offset for fast vertical clipping.
      const runs: number[] = [];
      for (let r = 0; r < h; r++) {
        const row = runs.length, base = (r + v) * width + u;
        runs.push(0);
        for (let i = 0; i < w;) {
          const start = i, ink = sheet[4 * (base + i)]!;
          do { i++; } while (i < w && sheet[4 * (base + i)] === ink);
          if (ink === 255) continue;
          if (ink >= plants.palettes.sun.length) throw new RangeError('Invalid Pixel B plant palette index');
          runs.push(x + start, x + i, ink * 3);
          if (y + r < 0 || y + r >= height) continue;
          for (let a = Math.max(x + start, 0); a < Math.min(x + i, width); a++) {
            const p = (y + r) * width + a;
            if (!covered[p]) {
              covered[p] = 1;
              count++;
            }
          }
        }
        runs[row] = runs.length;
      }
      const phase = (x + w * .5) * .163 + (y + h * .5) * .281;
      const reach = kind === 'grass' ? ay - y : kind === 'vine' ? y + h - 1 - ay :
        Math.min(1.2, Math.hypot((ax - cx) / rx, (ay - cy) / ry));
      this.sprites.push({ kind, y, h, ax, ay, phase, reach, runs: Int32Array.from(runs) });
    }
    if (count > plants.rows * width) throw new RangeError('Incomplete Pixel B plant background');
    this.footprint = new Uint32Array(count);
    for (let p = 0, i = 0; p < covered.length; p++) if (covered[p]) this.footprint[i++] = p * 4;
  }

  paint(dst: Pixels, time: number, look: PixelEnvironmentLook): void {
    const { plants, width, height, bare } = this;
    const { sky, direction, sway, wind } = look;
    const season = skies.indexOf(sky), ink = this.inks[season]!;
    const ramp = plants.palettes[sky].length * 3;
    let q = season * plants.rows * width * 4;
    for (const p of this.footprint) {
      dst[p] = bare[q]!;
      dst[p + 1] = bare[q + 1]!;
      dst[p + 2] = bare[q + 2]!;
      q += 4;
    }
    if (sky === 'sun') this.dapple(dst, time, look);

    // Each fork precedes its own lobes in painter order. Exposed tips twist
    // and return faster than their parent, retaining the shared displacement.
    let branchX = 0, branchY = 0, pressure = 0;
    for (const s of this.sprites) {
      const { kind, ax, ay, phase, reach, runs } = s;
      let dx = 0, dy = 0, turn = 0, shear = 0, neck = 0, tip = 0;
      const hanging = kind === 'vine', stem = hanging || kind === 'grass';
      if (stem) {
        const now = gust(time, ax, width, look);
        const lag = (hanging ? .15 : .035) + reach * .0025 + .04 * Math.sin(phase);
        const tail = gust(time - lag, ax, width, look);
        const rebound = hanging ? .19 * (tail - gust(time - lag - .44, ax, width, look)) : 0;
        const rustle = Math.sin(time * (hanging ? 2.8 : 3.9) + ax * .039) + .48 * Math.sin(time * 5.3 + phase);
        const flex = reach * (hanging ? .31 : .285) * (1 + .12 * Math.cos(phase)) * sway;
        neck = -flex * now * (hanging ? .56 : .32);
        tip = clamp(-flex * (tail + rebound + rustle * (.088 * wind + .052 * Math.abs(now))), -.8 * reach, .8 * reach);
        dy = (hanging ? -1 : 1) * tip * tip / (2 * reach);
      } else if (kind === 'cap') {
        shear = gust(time, ax, width, look) * 2.1 + .56 * wind * Math.sin(time * 2.4 + phase);
      } else {
        if (kind === 'bough') {
          pressure = gust(time - .11 - .07 * Math.sin(phase), ax, width, look);
          const sweep = wind * Math.sin(time * 1.91 + ax * .025 + ay * .033);
          branchX = -pressure * (2.1 + reach * 5.7 + Math.sin(phase)) + (reach + .21) * sweep;
          branchY = -pressure * ((ax - plants.crown[0] - 4) * .022 + .83 * Math.cos(phase)) + .57 * sweep;
        }
        dx = branchX;
        dy = branchY;
        if (kind === 'leaf') {
          const flutter = Math.sin(time * 4.8 + phase);
          const face = .5 + .5 * Math.sin(phase * 3.7);
          dx += -pressure * (1.2 + face * 2.4) + flutter * (.48 * wind + .75 * Math.abs(pressure));
          dy += pressure * (1.5 * flutter - 1) + .42 * wind * Math.cos(phase + time * 3.2);
          turn = ramp * Math.round(clamp(sway * pressure * (4 + 14 * face + 3 * flutter) - 2, 0, 16));
        }
        shear = pressure * (kind === 'leaf' ? .73 : 1.17);
      }
      for (let row = 0, i = 0; row < s.h; row++) {
        const end = runs[i++]!, y = s.y + row;
        let shift: number, targetY: number;
        if (stem) {
          const t = Math.max(0, (hanging ? y - ay : ay - y) / reach);
          shift = direction * Math.round(t * (neck + (tip - neck) * t));
          targetY = y + Math.round(dy * t * t);
        } else {
          shift = direction * Math.round((dx + shear * (row / s.h - .5)) * sway);
          targetY = y + Math.round(dy * sway);
        }
        if (targetY < 0 || targetY >= height) {
          i = end;
          continue;
        }
        const base = targetY * width;
        while (i < end) {
          const start = Math.max(0, runs[i++]! + shift), stop = Math.min(width, runs[i++]! + shift);
          const color = turn + runs[i++]!;
          for (let x = start; x < stop; x++) {
            const p = (base + x) * 4;
            dst[p] = ink[color]!;
            dst[p + 1] = ink[color + 1]!;
            dst[p + 2] = ink[color + 2]!;
          }
        }
      }
    }
  }

  private dapple(dst: Pixels, time: number, look: PixelEnvironmentLook): void {
    const [left, top, w, h] = this.plants.shade, patch = this.shade;
    const scale = look.sway * look.direction;
    // R moves with the crown. G stays registered to sunlit ground only.
    for (let x = 0; x < w; x++) {
      const drift = 6 * gust(time - .11, x * 1.29, this.width, look) + look.wind * Math.sin(time * 1.91 + x * .032);
      this.drift[x] = Math.round(scale * drift);
    }
    for (let y = 0; y < h; y++) {
      const offset = Math.round(scale * look.wind * 1.4 * Math.sin(y * .12 + time * 2.1));
      for (let x = 0; x < w; x++) {
        if (!patch[4 * (y * w + x) + 1]) continue;
        const p = 4 * ((top + y) * this.width + left + x);
        if (this.mask[p + 1] !== 2) continue;
        const u = x + this.drift[x]! + offset;
        if (u < 0 || u >= w) continue;
        const shade = patch[4 * (y * w + u)]!;
        if (shade) blend(dst, p, 63, 49, 72, shade / 255);
      }
    }
  }
}
