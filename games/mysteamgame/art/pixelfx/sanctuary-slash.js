import { fit, Rng } from '../../../../packages/plugin-pixelfx/vendor/src/core/index.js';

// The game already animates the attacker. Anchor this cut at the reported contact.
export const meta = {
  name: 'Sanctuary Slash', desc: 'An edge bites into the target and peels down into steel splinters.',
  tags: ['melee', 'slash', 'one-shot'], size: [48, 48], origin: [21, 24],
  duration: 0.15, fps: 40, loop: false,
  options: { palette: ['#425366', '#74869c', '#adbed0', '#dce6ef', '#ffffff'], seed: 1 },
};

// Leading edge and trailing edge measured along a tilted parabolic cut.
const cuts = [
  [-17, 1, 3, 3], [-21, 15, 7, 4], [-13, 20, 5, 4], [-2, 20, 3, 2], [10, 21, 1, 1],
];

export function draw(p, t, o) {
  const frame = Math.round(t * meta.fps);
  if (frame >= cuts.length) return;
  const C = fit(o.palette, 5);
  const [start, end, width, light] = cuts[frame];
  for (let y = start; y <= end; y++) {
    const u = (y - start) / (end - start);
    const x = Math.round(2 + frame * 1.6 - y * (y + 5) * 0.035);
    const w = Math.ceil(width * Math.sin(Math.PI * u) * (0.45 + u));
    for (let j = 0; j < w; j++) p.px(x - j, y, C[Math.max(1, light - Math.floor(j / 2))]);
    if (u > 0.25 && u < 0.72 && frame < 3) p.px(x - w - 2, y, C[1]);
  }
  if (frame < 2) p.glow(1, 0, 7, C[3], 0.24 - 0.08 * frame);
  if (!frame) return;
  const rng = new Rng(o.seed);
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * 0.87 + rng.range(-0.2, 0.2);
    const speed = rng.range(2.8, 4.2);
    const distance = 8 + speed * frame;
    if (frame === 4 && i !== 1) continue;
    const x = Math.cos(a), y = Math.sin(a);
    const fall = 0.16 * frame * frame;
    const len = Math.max(0, 5 - 1.5 * frame);
    p.line(x * (distance - len), y * (distance - len) + fall, x * distance, y * distance + fall, C[light]);
  }
}
