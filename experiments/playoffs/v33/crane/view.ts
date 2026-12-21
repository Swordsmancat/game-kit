import { Action } from '../core/types';
import { label, palette as p, type View } from '../view';
import { centre, deckY, flightTime, goal, gravity, half, height, hook, limit, precision, reload, ship, slip, stock, type State } from './core/game';

type Ctx = CanvasRenderingContext2D;

function rect(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function line(c: Ctx, x: number, y: number, u: number, v: number, color: string, width = 3) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke();
}
function crate(c: Ctx, x: number, y: number, color: string, tilt = 0, squash = 0) {
  c.save(); c.translate(x, y); c.rotate(tilt);
  const h = height - squash;
  rect(c, -half, -h, 2 * half, h, p.bg);
  rect(c, 2 - half, 2 - h, 2 * half - 4, h - 4, color);
  c.globalAlpha = .24;
  for (let i = -54; i <= 54; i += 12) rect(c, i - 2, 7 - h, 4, h - 14, p.bg);
  rect(c, 2 - half, -7, 2 * half - 4, 5, p.bg);
  c.globalAlpha = 1;
  rect(c, -3, 2 - h, 6, 8, p.ink);
  rect(c, -3, -10, 6, 8, p.ink);
  c.restore();
}

function harbor(c: Ctx, s: State) {
  rect(c, 0, 0, 800, 450, p.bg);
  const horizon = 350 + s.camera * .32;
  for (let i = 0; i < 18; i++) {
    const h = 35 + (i * 37) % 114;
    rect(c, i * 46, horizon - h, 44, h, '#172738');
    rect(c, i * 46 + 6, horizon - h + 9, 13, 4, p.line);
  }
  if (horizon < 450) {
    rect(c, 0, horizon, 800, 450 - horizon, '#183c54');
    for (let i = 0; i < 19; i++) rect(c, ((i * 179 + s.frame * .43) % 880) - 72,
      horizon + 5 + (i * 17) % 90, 72, 3, p.line);
  }
  const x = ship(s.seed, s.frame), y = deckY + s.camera;
  if (y > 450) return;
  c.fillStyle = p.sky;
  c.beginPath(); c.moveTo(x - 146, y + 8); c.lineTo(x + 146, y + 8);
  c.lineTo(x + 109, y + 54); c.lineTo(x - 116, y + 54); c.fill();
  rect(c, x - 145, y + 8, 290, 7, p.ink);
  rect(c, x - half, y, 2 * half, 8, p.mint);
  for (let i = -3; i <= 3; i++) rect(c, x + i * 32 - 6, y + 26, 12, 9, p.bg);
}

function lift(c: Ctx, s: State, surface: number) {
  const b = hook(s), ready = !s.flight && !s.cooldown && s.used < stock;
  const mount = 400 + (b.x - 400) * .66;
  rect(c, 222, 13, 356, 6, p.line);
  rect(c, mount - 21, 6, 42, 19, p.gold);
  if (s.flight || s.used === stock) return;
  const y = b.y + deckY + s.camera - 157 * (s.cooldown / reload) ** 2;
  if (y <= 0) return;
  const apex = y - height - 18;
  line(c, mount, 25, b.x, apex, p.muted, 4);
  for (const sign of [-1, 1]) line(c, b.x, apex, b.x + sign * 52, y - height, p.gold);
  rect(c, b.x - 7, apex - 6, 14, 12, p.gold);
  crate(c, b.x, y, ready ? p.gold : p.muted);
  if (!ready) return;
  const time = flightTime(b, s.stack.length);
  for (let i = 1; i < 9; i++) {
    const t = time * i / 9;
    rect(c, b.x + t * b.vx - 2, y + b.vy * t + gravity * t * t / 2 - 2, 5, 5, p.gold);
  }
  const x = b.x + time * b.vx;
  line(c, x - 11, surface - 16, x, surface - 5, p.gold, 5);
  line(c, x + 11, surface - 16, x, surface - 5, p.gold, 5);
}

function cargo(c: Ctx, s: State) {
  const n = s.stack.length, base = deckY + s.camera, surface = base - height * n;
  const risk = Math.abs(s.load.offset) > slip;
  const top = centre(s), dir = Math.sign(s.load.offset);
  for (let i = Math.max(0, Math.floor((base - 450) / height)); i < n; i++) {
    const x = centre(s, i), y = base - i * height;
    const unstable = risk && i >= s.load.index;
    const squash = i === n - 1 ? 6 * Math.sin(Math.PI * s.settling / 10) : 0;
    crate(c, x, y, unstable ? p.hot : i % 2 ? p.sky : p.mint,
      s.lean * .006 + (unstable ? dir * .046 : 0), squash);
  }
  rect(c, top - half, surface - 3, 2 * half, 5, p.ink);
  rect(c, top - precision, surface - 7, 2 * precision, 10, p.mint);
  const direction = Math.sign(ship(s.seed, s.frame + 1) - ship(s.seed, s.frame));
  const edge = top + direction * (half + 16);
  line(c, edge, surface + 15, edge + direction * 26, surface + 15, p.ink);
  for (const d of [-1, 1]) line(c, edge + direction * 26, surface + 15,
    edge + direction * 17, surface + 15 + d * 7, p.ink);
  lift(c, s, surface);
  const b = s.flight;
  if (b) crate(c, b.x, base + b.y, p.gold);
  for (const w of s.wrecks) crate(c, w.x, base + w.y, p.hot, w.angle);
  const hit = s.impact;
  if (hit) {
    const color = hit.good ? p.mint : p.hot;
    const x = Math.max(100, Math.min(700, hit.x)), y = base + hit.y;
    if (hit.age < 18) for (const sign of [-1, 1]) {
      const dx = sign * (half + hit.age * 2);
      for (let i = 0; i < 3; i++) rect(c, x + dx + sign * i * 8, y - hit.age * (i + .5), 6, 6, color);
    }
    c.save();
    c.globalAlpha = Math.min(1, (53 - hit.age) / 14);
    label(c, hit.text, x, Math.min(310, y - 69) - hit.age * .55, 25, color);
    c.restore();
  }
  if (risk) {
    rect(c, 224, 396, 352, 44, p.bg);
    label(c, dir > 0 ? '偏右！下一箱往左压' : '偏左！下一箱往右压', 400, 418, 23, p.hot);
  } else if (!s.used) {
    label(c, '看黄箭头，提前放钩', 400, 418, 22, p.ink);
  }
}

export const view: View<State> = {
  goal: `在 ${limit / 60} 秒内把 ${goal} 层货箱叠稳，偏载时向另一侧补一箱。`,
  controls: '点画面或按空格放钩，黄箭头是落点，船还会移动。',
  buttons: [{ mask: Action, label: '放钩' }],
  draw(c, s) {
    harbor(c, s);
    cargo(c, s);
    label(c, `船上 ${s.stack.length} / ${goal} 层`, 20, 29, 26, p.ink, 'left');
    label(c, `剩 ${stock - s.used} 箱`, 20, 63, 22, p.gold, 'left');
    const t = Math.ceil((limit - s.frame) / 60);
    label(c, `${t} 秒`, 780, 29, 26, t <= 8 ? p.hot : p.ink, 'right');
    label(c, `精准 × ${s.special}`, 780, 63, 22, p.mint, 'right');
    if (s.cooldown && s.used < stock && s.stack.length < goal) {
      rect(c, 20, 85, 95, 5, p.line);
      rect(c, 20, 85, 95 * (1 - s.cooldown / reload), 5, p.gold);
    }
  },
};
