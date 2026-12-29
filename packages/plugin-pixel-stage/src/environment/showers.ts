import type { PixelEnvironmentLook, PixelEnvironmentScene, Pixels } from './model';
import type { Pool } from './pool';
import { blend, glow, gust, sheltered } from './motion';

// PixelFX-style seeded trips, tapered trails and ballistic beads. Derive each
// trip from its projected contact, even when seeking backwards or skipping frames.
function sample(seed: number): number {
  const a = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  const b = Math.imul(a ^ (a >>> 15), 0x846ca68b);
  return ((b ^ (b >>> 16)) >>> 0) / 4294967296;
}

type Drop = { x: number; y: number; slope: number; len: number; alpha: number };

export class Showers {
  private readonly water: number[] = [];
  private readonly stone: number[] = [];
  private readonly poolCount: number;
  private readonly nearCount: number;
  private readonly drops: Drop[];

  constructor(private readonly scene: PixelEnvironmentScene, private readonly mask: Pixels) {
    const { width, height, reflections, eaves } = scene;
    this.poolCount = Math.max(22, reflections.length);
    this.nearCount = this.poolCount + 78;
    this.drops = Array.from({ length: this.nearCount + eaves.length }, () => ({ x: 0, y: 0, slope: 0, len: 0, alpha: 0 }));
    const margin = Math.min(8, Math.floor(Math.min(width, height) / 4));
    const top = Math.floor(height * .32);
    for (let i = 1; i <= 8192; i++) {
      const x = margin + Math.floor(sample(i * 2) * (width - 2 * margin));
      const y = top + Math.floor(sample(i * 2 + 1) * (height - top - margin));
      const n = y * width + x, kind = mask[n * 4 + 1];
      if (sheltered(mask, n * 4)) continue;
      if (kind === 1) this.water.push(n);
      if (kind === 2) this.stone.push(n);
    }
  }

  private light(x: number, y: number, off: number): number {
    let warm = 0;
    for (let i = 0; i < this.scene.lamps.length; i++) {
      if (off & (1 << i)) continue;
      const lamp = this.scene.lamps[i]!;
      const dx = x - lamp[0], dy = y - lamp[1];
      warm = Math.max(warm, 1 - (dx * dx + dy * dy) / 4900);
    }
    return warm * warm;
  }

  // Impulses must precede reflection sampling. Save the airborne portion of
  // those same trips for compositing in front of foliage and lamp halos.
  prepare(dst: Pixels, time: number, look: PixelEnvironmentLook, pool: Pool | undefined, full: boolean): void {
    const { width, reflections, aprons, eaves } = this.scene;
    const { sky, wind, direction } = look;
    const { poolCount, nearCount } = this;
    if (sky !== 'after') for (let i = 0; i < (full ? nearCount : poolCount); i++) {
      const drop = this.drops[i]!, water = i < poolCount, target = reflections[i];
      drop.alpha = 0;
      const lamp = !water && i < poolCount + 12 && aprons.length > 0;
      const period = (water ? 2.08 : 1.5) + sample(i + 87) * .63;
      const phase = water && !target ? (i - reflections.length + sample(143 + i)) / (poolCount - reflections.length) : sample(143 + i);
      const clock = time + period * phase, trip = Math.floor(clock / period);
      const seed = Math.imul(trip, 31781) + i * 13;
      let x: number, y: number;
      if (target) {
        x = Math.round(target[0] + (sample(seed + 2) - .5) * 20);
        y = Math.round(target[1] + (sample(seed + 3) - .5) * 28);
      } else if (lamp) {
        const [u, v, spread] = aprons[aprons.length - 1 - (i - poolCount) % aprons.length]!;
        x = Math.round(u + (sample(seed + 2) - .5) * spread);
        y = Math.round(v + (sample(seed + 3) - .5) * 6);
      } else {
        const points = water ? this.water : this.stone;
        if (!points.length) continue;
        const n = points[Math.floor(sample(seed + 1) * points.length)]!;
        x = n % width;
        y = Math.floor(n / width);
      }
      const speed = (target ? 545 : 608) + sample(seed + 4) * 132;
      const age = clock - trip * period - (y + 2) / speed;
      if (age < 0) {
        if (!full) continue;
        const pressure = gust(time - age - .25, x, width, look);
        const slope = direction * ((.12 + .045 * sample(seed + 5)) * wind + .21 * pressure);
        drop.x = x - age * speed * slope;
        drop.y = y + age * speed;
        drop.slope = slope;
        drop.len = (target ? 20 : lamp ? 17 : 13) + Math.floor(6 * sample(seed + 6));
        drop.alpha = (target ? .91 : water || lamp ? .76 : .62) + .12 * pressure;
      } else if (water) {
        const life = target ? .96 : .76;
        if (age < life) pool?.hit(x, y, age / life, (target ? 24 : 12) + sample(seed + 7) * 7);
      } else if (age < .28) this.splash(dst, x, y, age, sample(seed + 8), look.off);
    }
    if (!full) return;
    for (let i = 0; i < eaves.length; i++) {
      const [u, v, slope, intercept] = eaves[i]!, drop = this.drops[nearCount + i]!;
      const period = (sky === 'after' ? 2.38 : 1.54) + sample(i + 191) * .92;
      const clock = time + period * sample(i + 234), trip = Math.floor(clock / period);
      const seed = trip * 41 + i * 11, t = clock - trip * period - .26 - sample(seed) * .43;
      const drift = direction * Math.round((4 + 4 * sample(seed + 1)) * wind + 5 * gust(time - t, u, width, look));
      const x = Math.round(u - drift), y = Math.round(slope * x + intercept);
      const duration = .58 + sample(seed + 2) * .12, progress = t / duration;
      drop.alpha = 0;
      if (y <= v) continue;
      if (t >= -.26 && progress < 1) {
        const f = Math.max(0, progress);
        drop.x = u - drift * f * f;
        drop.y = v + (y - v) * f * f;
        drop.slope = drift / (y - v);
        drop.len = 2 + Math.floor(f * 16);
        drop.alpha = .94 * Math.min(1, 1 + t / .26);
      } else if (progress >= 1 && t - duration < .28) this.splash(dst, x, y, t - duration, 1, look.off);
    }
  }

  private splash(dst: Pixels, x: number, y: number, age: number, size: number, off: number): void {
    const { width, height } = this.scene;
    if (x < 0 || x >= width || y < 0 || y >= height || sheltered(this.mask, 4 * (y * width + x))) return;
    const warm = this.light(x, y, off), fade = 1 - age / .28;
    const reach = Math.round(1 + (2 + size * 3) * Math.sqrt(1 - fade));
    for (let j = Math.max(-reach, -x); j <= reach && x + j < width; j++) {
      const p = 4 * (width * y + x + j);
      if (this.mask[p + 1] === 2 && !sheltered(this.mask, p)) {
        blend(dst, p, 193 + 62 * warm, 229, 255 - 99 * warm, fade * fade * (j === 0 ? .92 : .42));
      }
    }
    for (let side = -1; side <= 1; side += 2) {
      const t = age / (side < 0 ? .2 : .16);
      if (t >= 1) continue;
      const dx = Math.round(side * (1 + t * (3 + size * 3)));
      const dy = Math.round((side < 0 ? 15 : 11) * t * (1 - t) * (.65 + .55 * size));
      if (x + dx < 0 || x + dx >= width || y < dy) continue;
      const p = 4 * ((y - dy) * width + x + dx);
      if (this.mask[p + 1] === 2 && !sheltered(this.mask, p)) {
        blend(dst, p, 220 + 35 * warm, 244, 255 - 85 * warm, .9 * (1 - t * t));
      }
    }
  }

  falling(dst: Pixels, time: number, look: PixelEnvironmentLook): void {
    if (look.sky !== 'after') {
      this.sheet(dst, time, look, true);
      this.sheet(dst, time, look, false);
    }
    for (let i = look.sky === 'after' ? this.nearCount : 0; i < this.drops.length; i++) {
      const d = this.drops[i]!;
      if (d.alpha <= 0) continue;
      this.streak(dst, d.x, d.y, d.slope, d.len, d.alpha, false, look.off);
      if (i >= this.nearCount) {
        // A dark refracted edge keeps the heavy bead visible over bright windows.
        const x = Math.round(d.x), y = Math.round(d.y);
        this.dot(dst, x - 1, y, 85, 135, 173, .94 * d.alpha);
        this.dot(dst, x, y, 242, 253, 255, d.alpha);
        this.dot(dst, x - 1, y - 1, 62, 105, 151, .76 * d.alpha);
        if (d.len >= 8) {
          this.dot(dst, x + 1, y - d.len + 1, 219, 244, 255, d.alpha * .83);
          this.dot(dst, x + 1, y - d.len, 127, 186, 227, d.alpha * .74);
        }
      }
    }
  }

  private sheet(dst: Pixels, time: number, look: PixelEnvironmentLook, far: boolean): void {
    const { width, height } = this.scene;
    const count = far ? 560 : 390;
    for (let i = 0; i < count; i++) {
      const id = far ? i + 1 : i + 997;
      const duration = (far ? 1.06 : .75) + sample(id + 1201) * .45;
      const clock = time / duration + sample(id), trip = Math.floor(clock), t = clock - trip;
      const seed = Math.imul(trip, 10007) + id * 7;
      const x0 = sample(seed + 1) * (width + 270 * look.wind);
      const y = t * ((far ? 310 : 505) + sample(seed + 2) * 360);
      if (y > height + 16) continue;
      const front = look.direction === 1 ? x0 : width - x0;
      const pressure = gust(time + (.55 - t) * duration, front - 70 * look.direction, width, look);
      const slope = look.direction * ((.125 + sample(seed + 3) * .052) * look.wind + pressure * (far ? .17 : .23));
      const x = front - y * slope;
      if (x < -16 || x >= width + 16) continue;
      const alpha = (far ? .23 : .47) * (.78 + .38 * sample(seed + 4) + .38 * pressure) * Math.min(1, (1 - t) * 5);
      this.streak(dst, x, y, slope, (far ? 4 : 11) + Math.floor(sample(seed + 5) * 5), alpha, far, look.off);
    }
  }

  private streak(dst: Pixels, x: number, y: number, slope: number, len: number, alpha: number, far: boolean, off: number): void {
    const { width, height } = this.scene;
    const warm = this.light(x, y, off), r = 193 + 62 * warm, b = 255 - 103 * warm;
    const strength = alpha * (1 + warm), bottom = Math.round(y);
    for (let j = 0; j < len; j++) {
      const u = Math.round(x + j * slope), v = bottom - j;
      if (v < 0) break;
      if (u < 0 || u >= width || v >= height) continue;
      const p = (v * width + u) * 4, kind = this.mask[p + 1];
      if (sheltered(this.mask, p) || (far && (kind === 5 || kind === 4))) continue;
      const a = (j < 2 ? 1 : j < len * .42 ? .72 : .64 * (1 - j / len)) * strength;
      blend(dst, p, r, 227, b, Math.min(1, a));
      if (j < 3 && warm > 0) {
        glow(dst, p, 80 * warm * a, 35 * warm * a, 9 * warm * a);
        if (u && !sheltered(this.mask, p - 4)) glow(dst, p - 4, 41 * warm * a, 22 * warm * a, 4 * warm * a);
        if (u + 1 < width && !sheltered(this.mask, p + 4)) glow(dst, p + 4, 41 * warm * a, 22 * warm * a, 4 * warm * a);
      }
    }
  }

  private dot(dst: Pixels, x: number, y: number, r: number, g: number, b: number, alpha: number): void {
    const { width, height } = this.scene;
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const p = 4 * (y * width + x);
    if (!sheltered(this.mask, p)) blend(dst, p, r, g, b, alpha);
  }

  petals(dst: Pixels, time: number, look: PixelEnvironmentLook): void {
    let i = 0;
    for (let group = 0; group < this.scene.petals.length; group++) {
      const [left, top, spread, count] = this.scene.petals[group]!;
      const lilac = group === 0;
      for (let j = 0; j < count; j++, i++) {
        const period = 7 + sample(i + 334) * 5, clock = time + period * sample(i + 909);
        const trip = Math.floor(clock / period), t = clock - trip * period;
        if (t > 4) continue;
        const seed = i * 13 + trip * 997, u = left + sample(seed + 4) * spread;
        const phase = t * (3 + sample(seed + 2) * 1.3) + i;
        const drift = lilac ? 14 * t + 38 * (1 - Math.exp(-2 * t)) : 18 * t;
        const travel = drift * look.wind + 22 * gust(time, u, this.scene.width, look);
        const x = Math.round(u - look.direction * travel + 8 * Math.sin(phase));
        const y = Math.round(top + 19 * sample(seed + 3) + t * 38 + 4 * Math.cos(phase));
        const face = Math.cos(1.48 * phase), alpha = Math.min(1, t * 3, 4 - t);
        const dy = Math.round(Math.sin(phase) * 1.18);
        this.dot(dst, x, y, 252, lilac ? 202 : 186, lilac ? 255 : 78, alpha);
        this.dot(dst, x - 1, y - dy, 255, lilac ? 235 : 227, lilac ? 249 : 113, alpha);
        this.dot(dst, x + 1, y + dy, lilac ? 191 : 210, lilac ? 115 : 99, lilac ? 207 : 34, alpha);
        if (Math.abs(face) > .35) {
          const row = y + (face < 0 ? -1 : 1);
          this.dot(dst, x, row, lilac ? 215 : 241, 148, lilac ? 219 : 56, alpha);
          this.dot(dst, x - 1, row - dy, lilac ? 237 : 252, 181, lilac ? 240 : 61, alpha);
          this.dot(dst, x + 1, row + dy, lilac ? 140 : 164, lilac ? 79 : 67, lilac ? 166 : 37, alpha);
        }
      }
    }
  }
}
