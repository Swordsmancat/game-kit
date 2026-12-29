import type { EnvironmentArt, PixelEnvironmentLook, PixelEnvironmentScene, PixelRipple, Pixels, Sky } from './model';
import { blend, clamp, glow, gust, sheltered } from './motion';

const chop = { sun: .51, after: .36, rain: 1, night: .86 };
const speed = { sun: .72, after: .57, rain: 1.14, night: 1 };
const bedLight = { sun: .23, after: .15, rain: .063, night: 0 };
const seed = (i: number) => ((i * 2131 + i * i * 37) % 5569) / 5569;

type PoolData = NonNullable<PixelEnvironmentScene['pool']>;
type Cycle = { x: number; y: number; phase: number; period: number };
type Pad = { x: number; y: number; span: number; leaves: number[]; flowers: number[]; edge: number[] };

function elapsed(t: number, cycle: Cycle): number {
  const age = (t + cycle.phase * cycle.period) % cycle.period;
  return age < 0 ? age + cycle.period : age;
}

// All maps except the repeating 512 x 256 wave tile are cropped at pool.top.
// Only the bed defines water visibility, including water behind floating pads.
export class Pool {
  private readonly bed: Pixels;
  private readonly glass: Pixels;
  private readonly lamps: Pixels;
  private readonly waves: Pixels;
  private readonly shadow: Record<Sky, Pixels>;
  private readonly mask: Pixels;
  private readonly offset: number;
  private readonly spans: number[] = [];
  private readonly hits: Float32Array;
  private readonly exposure: Float32Array;
  private readonly drops: (Cycle & { size: number })[] = [];
  private readonly lights: Cycle[] = [];
  private readonly pads: Pad[] = [];

  constructor(private readonly width: number, private readonly data: PoolData, art: EnvironmentArt) {
    this.mask = art.get('surface')!;
    this.bed = art.get('pool-bed')!;
    this.glass = art.get('pool-glass')!;
    this.lamps = art.get('pool-lamps')!;
    this.waves = art.get('pool-waves')!;
    this.shadow = {
      sun: art.get('pool-sun')!, after: art.get('pool-after')!,
      rain: art.get('pool-rain')!, night: art.get('pool-night')!,
    };
    this.offset = width * data.top * 4;
    this.hits = new Float32Array(this.bed.length / 4);
    this.exposure = new Float32Array(width);
    const rows = this.hits.length / width;
    for (let y = 0; y < rows; y++) for (let x = 0; x < width; x++) {
      if (!this.bed[(y * width + x) * 4]) continue;
      const start = x;
      while (x + 1 < width && this.bed[(y * width + x + 1) * 4]) x++;
      this.spans.push(y, start, x);
    }
    for (const [left, back, right, front] of data.leaves) {
      const leaves: number[] = [], flowers: number[] = [], edge: number[] = [];
      const id = this.pads.length + 1;
      for (let y = back; y < front; y++) for (let x = left; x < right; x++) {
        const p = (y * width + x) * 4, k = p - this.offset;
        const ink = this.lamps[k + 2]!;
        if ((ink & 127) !== id) continue;
        if (ink > 127) flowers.push(p);
        else leaves.push(p);
        if (!this.lamps[k + width * 4 + 2]) edge.push(p);
      }
      this.pads.push({ x: (left + right) >> 1, y: (back + front) >> 1, span: right - left, leaves, flowers, edge });
    }
    const [start, span, margin] = data.drops;
    // About one seeded contact per 206 pixels in the designated rain strip.
    const count = Math.round((width - 2 * margin) * span / 206);
    for (let i = 1; i <= count; i++) {
      const x = margin + Math.floor(seed(7 * i + 2) * (width - 2 * margin));
      const y = start + Math.floor(seed(i * 29 + 1) * span);
      const k = 4 * ((y - data.top) * width + x);
      if (!this.bed[k]) continue;
      if (!sheltered(this.mask, k + this.offset)) {
        this.drops.push({ x, y, phase: seed(i + 6), period: 1.68 + seed(i * 5) * 1.94, size: 4 + seed(i * 11) * 7 });
      }
      if (this.bed[k + 1]! > 211 && !this.shadow.sun[k + 1] && seed(23 * i) < .54) {
        this.lights.push({ x, y, phase: seed(i * 31), period: 2.1 + seed(i * 27) * 3 });
      }
    }
  }

  begin(time: number, look: PixelEnvironmentLook, ripples: readonly PixelRipple[]): void {
    this.hits.fill(0);
    for (const ripple of ripples) this.hit(ripple.x, ripple.y, ripple.age, ripple.radius);
    if (look.rain && (look.sky === 'night' || look.sky === 'rain')) {
      for (const d of this.drops) {
        const age = elapsed(time, d);
        if (age < .55) this.hit(d.x, d.y, age / .55, d.size);
      }
    }
  }

  // Project the crest and its darker wake into a foreshortened ellipse. Both
  // sides clip independently so a hit against one bank never wraps to another.
  hit(x: number, y: number, age: number, radius: number): void {
    const { width, hits, bed, offset, mask } = this;
    const cx = Math.round(x), cy = Math.round(y) - this.data.top;
    const center = 4 * (cy * width + cx);
    if (cx < 0 || cx >= width || !bed[center] || sheltered(mask, center + offset) || age < 0 || age >= 1) return;
    const r = radius * Math.sqrt(age), fall = (1 - age) * Math.min(1, age * 18 + .25);
    const strength = fall * (radius < 12 ? .64 : 1.56);
    const spread = Math.ceil(r * .45) + 2;
    const end = Math.min(spread, hits.length / width - 1 - cy);
    for (let j = Math.max(-spread, -cy); j <= end; j++) {
      const dy = j * 2.23;
      const outer = Math.min(width - 1, Math.ceil(Math.sqrt(Math.max(0, (r + 2.6) ** 2 - dy * dy))));
      const inner = r < 4 ? 0 : Math.floor(Math.sqrt(Math.max(0, (r - 4) ** 2 - dy * dy)));
      const n = (cy + j) * width + cx;
      for (let i = inner; i <= outer; i++) {
        const d = Math.sqrt(i * i + dy * dy) - r;
        const crest = Math.max(0, 1 - Math.abs(d) * .56) - .76 * Math.max(0, 1 - Math.abs(d + 2.1) * .58);
        const h = strength * crest * (j >= 0 ? 1 : .78);
        if (cx + i < width && !sheltered(mask, offset + 4 * (n + i))) hits[n + i] = hits[n + i]! + h;
        if (i && cx >= i && !sheltered(mask, offset + 4 * (n - i))) hits[n - i] = hits[n - i]! + h;
      }
    }
  }

  paint(dst: Pixels, src: Pixels, time: number, look: PixelEnvironmentLook): void {
    const { bed, glass, lamps, waves, hits, exposure, width, offset } = this;
    const { sky, reflection, wave, breakup, direction } = look;
    const colors = this.data.palette[sky], power = sky === 'night' ? 1 : .74;
    const mirror = this.shadow[sky], glaze = bedLight[sky], lit = sky !== 'sun';
    const bySky = this.data.glassBySky, warmChannel = bySky ? (sky === 'rain' ? 1 : sky === 'after' ? 2 : 0) : 0;
    const first = !(look.off & 1), second = !(look.off & 2);
    const clock = time * look.speed, t = clock * speed[sky];
    for (let x = 0; x < width; x++) {
      exposure[x] = wave ? chop[sky] + .48 * gust(clock - .32, x, width, look) + .18 * gust(clock - 1.13, x, width, look) : 0;
    }

    // Two oblique trains travel through one another. A shorter cross-ripple
    // breaks the projected highlights into clusters without scrolling the bed.
    const dx = direction * Math.floor(t * 13), drift = direction * Math.floor(t * 6);
    const s = t * 4.1, u = t * 3.24, a = s - Math.floor(s), b = u - Math.floor(u);
    for (let j = 0; j < this.spans.length; j += 3) {
      const y = this.spans[j]!, start = this.spans[j + 1]!, end = this.spans[j + 2]!;
      const row = ((y + Math.floor(s)) & 255) << 11, next = (row + 2048) & 524287;
      const other = ((y - Math.floor(u)) & 255) << 11, prev = (other - 2048) & 524287;
      for (let x = start; x <= end; x++) {
        const n = y * width + x, k = n * 4, p = k + offset;
        const i = ((x + dx) & 511) * 4, l = ((x - drift) & 511) * 4;
        const swell = (waves[row + i]! * (1 - a) + waves[next + i]! * a - 128) / 42 * wave;
        const ripple = (waves[other + l + 1]! * (1 - b) + waves[prev + l + 1]! * b - 128) / 42 * wave;
        const grain = (waves[row + i + 2]! * (1 - a) + waves[next + i + 2]! * a - 128) / 42 * wave * breakup;
        const strike = hits[n]!, rough = exposure[x]! * (.47 + bed[k + 1]! * .00208);
        const face = swell * .51 + ripple * .56 + grain * .32 + strike * 1.6;
        const bend = (swell * 2.4 - ripple * 1.95 + grain * 1.3) * (.38 + rough) + strike * 5;
        const rise = (ripple * 1.42 + grain * .82 - swell * .63) * (.46 + rough) + strike * 3;
        const crest = face * (.52 + rough * .55);
        const value = (bed[k]! - 38) / 40 + crest * .89 + (crest > 1.43 ? .83 : 0);
        const tone = 3 * clamp(Math.round(value), 0, 7);
        let r = colors[tone]!, g = colors[tone + 1]!, blue = colors[tone + 2]!;
        if (glaze) {
          const col = x + Math.round(bend * .24);
          const h = 4 * (col + width * (y + Math.round(rise * .27)));
          const inlay = bed[(col >= 0 && col < width && bed[h] ? h : k) + 2]! - 128;
          const amount = glaze * Math.abs(inlay) / 127, ink = inlay > 0 ? 21 : 0;
          r += (colors[ink]! - r) * amount;
          g += (colors[ink + 1]! - g) * amount;
          blue += (colors[ink + 2]! - blue) * amount;
        }
        if (reflection) {
          const col = x + Math.round(bend);
          const q = 4 * (col + width * (y + Math.round(rise)));
          const sample = col >= 0 && col < width && bed[q] ? q : k;
          if (mirror[sample + 1]) {
            const shade = clamp(.62 - .1 * rough - .1 * face, .14, .81);
            r += (mirror[sample]! - r) * shade;
            g += (mirror[sample + 1]! - g) * shade;
            blue += (mirror[sample + 2]! - blue) * shade;
          }
          if (lit) {
            const lamp = Math.max(first ? lamps[sample]! : 0, second ? lamps[sample + 1]! : 0);
            const warm = Math.max(lamp, glass[sample + warmChannel]!);
            const cyan = bySky ? 0 : glass[sample + 1]!, red = bySky ? 0 : glass[sample + 2]!;
            const ray = Math.max(warm, red, cyan);
            if (ray > 5) {
              const slope = (.71 * ripple + .32 * grain + .29 * swell) * breakup + strike * 1.7;
              const facet = slope < -.91 ? .075 : slope < -.49 ? .32 : slope < -.04 ? .66 : slope < .55 ? .94 : 1.22;
              const gain = clamp(ray / 158 * (.67 + (facet - .74) * (.68 + rough * .44)), 0, 1) * power;
              if (warm === ray) {
                const white = slope > .37 && gain > .74;
                r += (255 - r) * gain;
                g += ((white ? 234 : 101 + gain * 94) - g) * gain;
                blue += ((white ? 151 : 48 + gain * 49) - blue) * gain;
              } else {
                const cool = cyan > red * .94;
                r += ((cool ? 90 : 255) - r) * gain;
                g += ((cool ? 255 : 134) - g) * gain;
                blue += ((cool ? 238 : 97) - blue) * gain;
              }
            }
          }
        }
        const foam = Math.min(.93, clamp((crest - 1.57) * .42, 0, .48) + Math.max(0, strike) * .52);
        dst[p] = r + (colors[21]! - r) * foam;
        dst[p + 1] = g + (colors[22]! - g) * foam;
        dst[p + 2] = blue + (colors[23]! - blue) * foam;
      }
    }
    if (wave) this.sparkle(dst, look, t);
    this.float(dst, src, look, t);
  }

  private sparkle(dst: Pixels, look: PixelEnvironmentLook, t: number): void {
    const { sky, direction } = look, { width, offset, bed } = this;
    const strength = (sky === 'sun' ? .97 : sky === 'after' ? .7 : sky === 'night' ? .54 : .35) * Math.min(1, look.wave);
    const ink = this.data.palette[sky], shadow = this.shadow[sky];
    for (const dot of this.lights) {
      const age = elapsed(t, dot);
      if (age > 1.23) continue;
      const x = dot.x - direction * Math.floor(age * 13), y = dot.y - Math.floor(age * 4.1);
      const phase = 4 * (((dot.y - this.data.top) & 255) * 512 + (dot.x & 511));
      const length = 5 + this.waves[phase]! / 23;
      for (let side = 0; side < 2; side++) {
        const a = age - side * .23;
        if (a <= 0 || a >= 1) continue;
        const pulse = 4 * a * (1 - a), reach = Math.floor(length * (side ? .55 : 1) * pulse * pulse);
        const cx = x + side * 6 * direction, row = (y + side * 3) * width + cx;
        for (let dx = Math.max(-cx, -reach); dx <= reach && cx + dx < width; dx++) {
          const p = 4 * (row + dx), q = p - offset;
          if (!bed[q] || shadow[q + 1]) continue;
          const f = pulse * strength * (side ? .65 : 1) * (1 - .7 * Math.abs(dx) / (1 + reach));
          blend(dst, p, ink[21]!, ink[22]!, ink[23]!, f);
          if (f > .8 && Math.abs(dx) < 2 && bed[q + width * 4]) glow(dst, p + width * 4, 53, 47, 34);
        }
      }
    }
  }

  private float(dst: Pixels, src: Pixels, look: PixelEnvironmentLook, t: number): void {
    const { width, waves, offset, bed } = this, { wave, direction } = look;
    for (const { x, y, span, leaves, flowers, edge } of this.pads) {
      const y0 = y - this.data.top + t * 4.1, j = Math.floor(y0), f = y0 - j;
      const i = 4 * ((x + direction * Math.floor(t * 13)) & 511);
      const a = waves[((j & 255) << 11) + i]!, b = waves[(((j + 1) & 255) << 11) + i]!;
      const lean = clamp((a * (1 - f) + b * f - 128) / 85, -1, 1) * wave;
      const phase = t * 2.8 + x * .033 + y * .064;
      const dx = direction * Math.round(1.8 * Math.sin(phase * .45) * wave + lean * 1.5);
      const heave = Math.sin(phase) * 1.3 * wave + lean * (.82 + chop[look.sky]);
      // The contact shadow follows the rim. Flowers trail the leaves slightly.
      for (const p of edge) {
        const col = (p / 4) % width;
        if (col + dx < 0 || col + dx >= width) continue;
        const tilt = lean * (col - x) * 3.4 / span;
        const q = p + 4 * (dx + width * (Math.round(heave + tilt) + 2));
        if (!bed[q - offset]) continue;
        blend(dst, q, 8, 22, 37, .55);
        if (tilt > .31 && bed[q - offset + 4 * width]) glow(dst, q + 4 * width, 28, 43, 45);
      }
      for (let layer = 0; layer < 2; layer++) {
        const lag = layer ? .67 * (Math.sin(phase - .68) - Math.sin(phase)) * wave : 0;
        for (const p of layer ? flowers : leaves) {
          const col = (p / 4) % width;
          if (col + dx < 0 || col + dx >= width) continue;
          const tilt = lean * (col - x) * 3.4 / span;
          const q = p + 4 * (dx + width * Math.round(heave + tilt + lag));
          if (!bed[q - offset]) continue;
          dst[q] = src[p]!;
          dst[q + 1] = src[p + 1]!;
          dst[q + 2] = src[p + 2]!;
        }
      }
    }
  }
}
