import { fit, Rng, ease } from '../../../../packages/plugin-pixelfx/vendor/src/core/index.js';

// The first 220 ms belong to the existing PixelLab ignition and fireball.
export const meta = {
  name: 'Sanctuary Explosion Smoke', desc: 'The hot shell splits, leaving cool soot and copper embers rising from wet stone.',
  tags: ['explosion', 'smoke', 'one-shot'], size: [64, 64], origin: [32, 38],
  duration: 0.22, fps: 6 / 0.22, loop: false,
  options: { palette: ['#222026', '#443f48', '#706972', '#b03132', '#f59e0b', '#ffd36b'], seed: 1 },
};

// x, y, radius, lateral drift, rise
const clouds = [
  [16, 0, 5, 6, 7], [-16, -2, 6, -7, 6], [7, -13, 8, 8, 9],
  [-5, -15, 11, -1, 12], [-12, -9, 8, -6, 11], [4, -5, 10, 4, 8], [-6, 1, 5, -5, 3],
];

export function draw(p, t, o) {
  const f = Math.round(t * meta.fps);
  if (f >= 5) return;
  const C = fit(o.palette, 6), rng = new Rng(o.seed);
  const u = f / 5;
  const drift = ease.outQuad(u);
  // The battle renderer fades the whole explosion. Break up the silhouette here instead.
  const swell = 1 + 0.25 * Math.sin(u * Math.PI * 2) - u ** 3;
  for (const [x, y, r, dx, dy] of clouds) {
    const cx = x + dx * drift, cy = y - dy * u;
    const size = r * swell, inv = 1 / size;
    const heat = f < 2 && r > 6 ? (0.65 - 0.3 * f) ** 2 : 0;
    // Shade the whole puff in one pass, with an off-centre rim and a hot underside.
    p.each(cx - size, cy - size, cx + size, cy + size, (lx, ly, sx, sy) => {
      const a = (lx - cx) * inv, b = (ly - cy) * inv;
      const rim = Math.min(a * a + b * b, ((a - 0.45) ** 2 + (b + 0.46) ** 2) / 0.32);
      if (rim > 1) return;
      const ember = (a + cx * inv * 0.25) ** 2 + (b - 0.45) ** 2;
      let step = 0;
      if (ember < heat) step = !f && ember < 0.075 ? 4 : 3;
      else if ((a + 0.25) ** 2 + (b + 0.63) ** 2 < 0.15) step = 2;
      else if ((a + 0.16) ** 2 + (b + 0.23) ** 2 < 0.68 || (a > 0 && b < -0.2)) step = 1;
      if (rim > 0.94) p.blendPx(sx, sy, C[step], 0.55);
      else p.put(sx, sy, C[step], 1);
    });
  }
  for (let i = 0; i < 12; i++) {
    const x = rng.range(-15, 15) * (1 + drift * 0.8);
    const y = rng.range(-13, 4) - rng.range(10, 22) * u;
    if (f + i % 4 > 4) continue;
    p.line(x, y, x * 0.91, y + 2 * (1 - u), C[3]);
    p.px(x, y, C[f < 2 ? 5 : f < 4 ? 4 : 3]);
    p.glow(x, y, 3, C[4], 0.32 * (1 - u));
  }
}
