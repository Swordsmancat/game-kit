import { fit, Rng, seg, ease } from '../../../../packages/plugin-pixelfx/vendor/src/core/index.js';

export const meta = {
  name: 'Sanctuary Revive Pillar', desc: 'A lancet of light rises out of a broken floor seal and opens around the soldier.',
  tags: ['holy', 'revive', 'one-shot'], size: [48, 72], origin: [24, 66],
  duration: 0.48, fps: 25, loop: false, bg: 'ground',
  options: { palette: ['#3e5064', '#74869c', '#b4c7d5', '#e1ebe9', '#ffffff'], seed: 1 },
};

export function draw(p, t, o) {
  const f = Math.round(t * meta.fps);
  if (f >= 11) return;
  const C = fit(o.palette, 5);
  const rise = ease.outQuad(seg(f, 0, 5));
  const lift = ease.inQuad(seg(f, 3, 10));
  const top = Math.round(9 + 42 * rise + lift * 6);
  const base = Math.round(2 + lift * 54);
  const radius = 6 + 11 * rise;
  for (const side of [-1, 1]) {
    // Foot seal, including the near rim below the origin.
    for (let x = 0; x <= radius; x++) {
      const y = Math.round(0.25 * Math.sqrt(radius * radius - x * x));
      if (x < (radius - 4) * lift || x > radius - 2) continue;
      p.px(side * x, -y, C[f < 8 ? 1 : 0]);
      p.px(side * x, y, C[f < 5 ? 4 : f < 9 ? 2 : 1]);
    }
    if (f >= 2 && f < 9) {
      const outer = 4 + 8 * rise + 4 * lift;
      const foot = -base - 4;
      const tip = -top + 10;
      // Two separated blades of light open outwards. Leave the shoulders clear.
      p.line(side * (outer - 4), foot, side * outer, tip, C[1]);
      p.line(side * (outer - 2), foot - 5, side * outer, tip + 4, C[3]);
      p.line(side * (outer + 1), tip + 11, side * (outer + 5), tip + 3, C[2]);
      p.line(side * (outer + 1), tip + 11, side * (outer + 1), tip + 6, C[4]);
    }
  }
  if (f < 9) {
    const ray = Math.max(0, 5 - Math.abs(4 - f));
    const bottom = Math.min(top, base + Math.max(0, f - 4) * 9);
    p.line(0, -bottom, 0, -top, C[f > 6 ? 2 : 4]);
    if (bottom < top - 3) p.line(-1, -bottom, -1, -top + 3, C[2]);
    p.glow(0, -top, 8, C[3], ray * 0.055);
    for (let x = -ray; x <= ray; x++) {
      const r = Math.floor(ray / (1 + x * x));
      p.line(x, -top - r, x, -top + r, C[Math.abs(x) < 3 ? 4 : 2]);
    }
  }
  const rng = new Rng(o.seed);
  for (let i = 0; i < 8; i++) {
    const x = (i % 2 ? -1 : 1) * rng.range(6, 18);
    const age = f - i % 4;
    const y = -age * rng.range(4.5, 6.1) - 4;
    if (age < 1 || age > 8) continue;
    p.line(x, y, x, y + Math.min(4, 8 - age), C[age < 5 ? 3 : 2]);
    if (age < 6) p.px(x, y, C[4]);
  }
}
