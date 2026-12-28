import P from '../vendor/codixel/core/pixel.js';
import { checkPoint } from './materials.mjs';

export function reflectWater(scene, theme, nodes, ramps, colors, owner, base, masks) {
  const { width, height, water } = scene;
  const surface = nodes.get(water.surface), hull = nodes.get(water.hull);
  const ramp = ramps.get(water.ramp);
  const exposure = water.exposure?.[theme] ?? 96;
  if (!surface || (water.hull != null && !hull)) throw new Error('Unknown water surface or hull');
  if (!ramp || !Number.isFinite(exposure) || exposure <= 0) throw new Error('Invalid water ramp or exposure');
  const line = Number.isInteger(water.line) ? new Array(width).fill(water.line) : water.line;
  if (line?.length !== width) throw new Error('water.line requires a height for every column');
  for (const y of line) {
    if (!Number.isInteger(y) || y < 0 || y > height) throw new Error('Invalid water.line height');
  }
  // Avoid the outline and the brightest highlights when the ramp is long enough.
  const palette = Array.from(ramp.values(), id => colors[id]);
  if (palette.length > 5) palette.shift();
  const visible = masks[`${water.surface}-visible`] = new P.Buf(width, height);
  const reflection = masks.reflection = new P.Buf(width, height);
  const image = new P.Buf(width, height);
  for (let x = 0; x < width; x++) {
    for (let y = line[x]; y < height; y++) {
      const i = y * width + x;
      if (owner[i] !== surface.index) continue;
      visible.px[i] = 0xffffffff;
      const depth = y - line[x];
      const noise = P.hash(Math.floor((x + 3 * y) / 17), Math.floor(y / 2), 4);
      const dx = Math.round(3 * Math.sin(y * 1.23 + x * .09) + noise * 4 - 2);
      const u = P.clamp(x + dx, 0, width - 1);
      let v = line[u] - 1 - Math.round(.74 * depth);
      // A nearby hull can sit below the distant shoreline. Mirror it locally.
      if (hull && x >= hull.x && x < hull.x + hull.width) {
        for (let j = 1; j <= 12 && j <= y; j++) {
          if (owner[i - j * width] === hull.index) { v = y - j; break; }
        }
      }
      const sample = v * width + u;
      if (!owner[sample] || owner[sample] === surface.index) continue;
      const isHull = owner[sample] === hull?.index;
      if (noise > (isHull ? .96 : .87 - depth * .011)) continue;
      const [r, g, b] = P.unpack(base.px[sample]);
      const luma = (r + 2 * g + b) / 4;
      const level = isHull ? 0 : (depth < 6 ? 0 : depth < 19 ? 1 : 2) + Math.floor(luma / exposure);
      base.px[i] = image.px[i] = palette[Math.min(level, 4, palette.length - 1)];
      reflection.px[i] = 0xffffffff;
    }
  }
  return { image, line, visible };
}

const reflectedTint = [255, 151, 26];

function brighten(image, i, amount, color) {
  const pixel = image.px[i];
  if (!pixel || amount <= 0) return;
  image.px[i] = P.rgb(
    Math.min(255, Math.round((pixel & 255) + amount * color[0])),
    Math.min(255, Math.round(((pixel >>> 8) & 255) + amount * color[1])),
    Math.min(255, Math.round(((pixel >>> 16) & 255) + amount * color[2])),
  );
}

function reflectLight(image, water, cx, strength) {
  if (cx < 0 || cx >= image.w) return;
  const start = water.line[cx];
  for (let y = start; y < Math.min(start + 76, image.h); y++) {
    const a = P.hash(cx, y, 9);
    const center = cx + Math.round(3 * Math.cos(y * 1.2) + P.hash(y, cx) * 6 - 3);
    for (let x = Math.max(0, center - 11); x <= Math.min(image.w - 1, center + 11); x++) {
      const i = y * image.w + x;
      if (!water.visible.px[i]) continue;
      const dx = Math.abs(x - center);
      const k = strength * (1 - (y - start) / 76) * (1 - dx / 12);
      brighten(image, i, k * (a > .66 && dx < a * 6 ? .88 : .29), reflectedTint);
    }
  }
}

export function illuminate(base, lights, nodes, water) {
  if (!lights?.length) return base;
  const lit = new P.Buf(base.w, base.h);
  lit.px.set(base.px);
  for (const { on, at, radius, power, color = [255, 137, 38], reflect = 0 } of lights) {
    checkPoint('light.at', at);
    checkPoint('light.radius', radius);
    const [rx, ry] = radius;
    if (rx <= 0 || ry <= 0 || !Number.isFinite(power) || power < 0 || !Number.isFinite(reflect) || reflect < 0 ||
        !Array.isArray(color) || color.length !== 3 || !color.every(c => Number.isInteger(c) && c >= 0 && c <= 255)) {
      throw new Error('Invalid light radius, power, reflect or RGB color');
    }
    if (on != null && !nodes.has(on)) throw new Error(`Unknown light anchor: ${on}`);
    const anchor = nodes.get(on)?.at;
    const cx = at[0] + (anchor?.[0] ?? 0), cy = at[1] + (anchor?.[1] ?? 0);
    if (power) {
      for (let y = Math.max(0, cy - ry); y <= Math.min(base.h - 1, cy + ry); y++) {
        for (let x = Math.max(0, cx - rx); x <= Math.min(base.w - 1, cx + rx); x++) {
          const d = (x - cx) ** 2 / rx ** 2 + (y - cy) ** 2 / ry ** 2;
          if (d < 1) brighten(lit, y * base.w + x, (1 - Math.sqrt(d)) ** 2 * power, color);
        }
      }
    }
    if (reflect) {
      if (!water) throw new Error('Reflected lights require a water surface');
      reflectLight(lit, water, cx, reflect);
    }
  }
  return lit;
}
