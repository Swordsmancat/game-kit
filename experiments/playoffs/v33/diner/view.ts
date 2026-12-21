import { Action, Down, Left, Right, Up, hz } from '../core/types';
import { label, palette as p } from '../view';
import type { View } from '../view';
import { chainTime, columns, cooking, prepTime, shift, target, windowTime } from './core/game';
import type { State } from './core/game';

type Ctx = CanvasRenderingContext2D;
const names = ['玉米', '烤鱼', '肉串'];
const colors = [p.gold, p.sky, p.hot];
const panel = '#1e3045';
function box(c: Ctx, x: number, y: number, w: number, h: number, fill: string, radius = 9) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  c.fill();
}
function oval(c: Ctx, x: number, y: number, w: number, h: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  c.fill();
}
function meter(c: Ctx, x: number, y: number, width: number, ratio: number, color: string) {
  box(c, x, y, width, 10, p.bg);
  if (ratio > 0) box(c, x, y, width * ratio, 10, color);
}
function dish(c: Ctx, i: number, x: number, y: number, charred = false) {
  const color = charred ? p.line : colors[i]!;
  c.save();
  c.translate(x, y);
  c.rotate(-0.15);
  if (i === 0) {
    box(c, -46, -3, 83, 7, p.ink);
    oval(c, -24, 8, 14, 9, p.mint);
    for (let col = -3; col <= 3; col++) {
      for (let row = -1; row <= 1; row++) box(c, col * 9 - 4, row * 10 - 4, 8, 9, color, 3);
    }
  } else if (i === 1) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-19, 0); c.lineTo(-40, -15); c.lineTo(-40, 15); c.fill();
    oval(c, 6, 0, 32, 17, color);
    oval(c, 25, -4, 4, 4, p.bg);
    c.rotate(0.32);
    for (let k = -1; k <= 1; k++) box(c, k * 9, -9, 3, 18, p.ink);
  } else {
    box(c, -47, -2, 92, 5, p.gold);
    for (let k = -1; k <= 1; k++) {
      box(c, k * 24 - 11, -14, 21, 28, color, 6);
      box(c, k * 24 - 7, -10, 13, 4, p.ink);
      if (k < 1) box(c, k * 24 + 10, -10, 4, 20, p.mint);
    }
  }
  c.restore();
}
function face(c: Ctx, x: number, y: number, color: string, urgent: boolean, happy: boolean) {
  box(c, x - 30, y + 12, 60, 36, color, 16);
  oval(c, x, y, 27, 27, p.ink);
  box(c, x - 27, y - 31, 54, 21, color, 10);
  box(c, x - 32, y - 15, 64, 8, p.bg);
  for (const dx of [-10, 10]) oval(c, x + dx, y + 2, 3, happy ? 1 : 4, p.bg);
  if (urgent) oval(c, x, y + 14, 4, 5, p.hot);
  else {
    c.beginPath(); c.arc(x, y + 10, happy ? 9 : 5, 0, Math.PI);
    c.lineWidth = 3; c.strokeStyle = p.bg; c.stroke();
  }
}
function card(c: Ctx, x: number, y: number, h: number, focused: boolean, border: string) {
  box(c, x - 122, y, 244, h, focused ? p.ink : border, 16);
  const pad = focused ? 5 : 2;
  box(c, x - 122 + pad, y + pad, 244 - 2 * pad, h - 2 * pad, panel, 14);
}
function customer(c: Ctx, s: State, i: number) {
  const x = columns[i]!, g = s.guests[i]!;
  const food = g.order, color = colors[food]!;
  const ready = s.grills[food]!.stage === 'plated';
  const remaining = g.until - s.frame;
  const urgent = remaining <= 3 * hz;
  const waiting = g.result === 'waiting';
  card(c, x, 59, 155, !s.touch && s.focus === i, waiting && ready ? p.mint : p.line);
  const bounce = Math.sin((s.frame + 25 * i) * (urgent && waiting ? 0.24 : 0.07));
  if (g.result !== 'left') face(c, x - 69, 129 + bounce * 3, [p.violet, p.mint, p.gold][(g.turn + i) % 3]!, waiting && urgent, !waiting);
  if (!waiting) {
    if (g.result === 'left') label(c, '等太久，走了', x, 137, 26, p.hot);
    else {
      label(c, '好吃！', x + 36, 105, 25, p.ink);
      label(c, `+${g.tip}`, x + 36, 165 - (s.frame - g.since) * 0.3, 31, p.gold);
    }
    return;
  }
  dish(c, food, x + 42, 97);
  label(c, names[food]!, x + 42, 136, 24, color);
  const message = s.hint?.slot === i ? s.hint.text : null;
  if (ready) box(c, x - 23, 152, 130, 31, p.mint);
  label(c, ready ? '点此交单' : message ?? (urgent ? '快一点！' : '等餐中'), x + 42, 168, 20,
    ready ? p.bg : message || urgent ? p.hot : p.muted);
  meter(c, x - 103, 191, 206, remaining / (g.until - g.since), urgent ? p.hot : p.gold);
}
function grill(c: Ctx, s: State, i: number) {
  const x = columns[i]!, g = s.grills[i]!, color = colors[i]!;
  const age = s.frame - g.since;
  const active = g.stage === 'cooking' || g.stage === 'ready';
  const plated = g.stage === 'plated', burnt = g.stage === 'burnt';
  const urgent = g.stage === 'ready' && windowTime - age < hz;
  const held = s.holding === i + 3;
  const accent = burnt || urgent ? p.hot : g.stage === 'ready' || plated ? p.mint : color;
  card(c, x, 262, 180, !s.touch && s.focus === i + 3, accent);
  label(c, names[i]!, x, 286, 23, color);
  if (plated) {
    oval(c, x, 335, 82, 23, p.ink);
    oval(c, x, 334, 69, 17, p.line);
  } else {
    box(c, x - 90, 308, 180, 47, p.bg);
    for (let k = -5; k <= 5; k++) {
      if (active) {
        const height = 12 + Math.sin(s.frame * 0.4 + k * 5) * 6;
        oval(c, x + k * 15, 350 - height / 2, 6, height / 2, urgent ? p.hot : p.gold);
      }
      box(c, x + k * 15 - 2, 311, 4, 41, p.line);
    }
  }
  const lift = held ? 5 * Math.sin(s.frame * 0.8) : plated ? Math.max(0, 14 - age) : 0;
  dish(c, i, x, 329 - lift, burnt);
  if (burnt || g.stage === 'ready') {
    for (let k = 0; k < 3; k++) {
      const rise = (s.frame + k * 13) % 37;
      oval(c, x + 52 + k * 9 + 3 * Math.sin(rise / 7), 323 - rise, 3 + rise / 9, 5, burnt ? p.muted : p.ink);
    }
  }
  let text: string;
  if (active) {
    const total = cooking[i]! + windowTime;
    const edge = x - 104 + 208 * cooking[i]! / total;
    const cursor = x - 104 + 208 * (age + (g.stage === 'ready' ? cooking[i]! : 0)) / total;
    box(c, x - 104, 368, 208, 12, p.line);
    box(c, edge, 368, x + 104 - edge, 12, p.mint, 3);
    box(c, x + 101, 365, 5, 18, p.hot);
    box(c, cursor - 4, 362, 8, 24, p.ink, 2);
    text = g.stage === 'ready' ? (urgent ? '快！点起锅' : '点此起锅') : '烤制中 · 等绿区';
  } else if (plated) {
    text = s.guests.some(o => o.result === 'waiting' && o.order === i) ? '点上方客人' : '留给下一单';
  } else {
    meter(c, x - 104, 368, 208, g.prep / prepTime, color);
    text = burnt ? '焦了！按住重做' : held ? '备菜中' : g.prep ? '继续按住' : '按住备菜';
  }
  const hint = g.stage !== 'ready' && s.hint?.slot === i + 3 ? s.hint.text : null;
  const button = g.stage !== 'cooking' && !plated;
  if (button) box(c, x - 105, 391, 210, 39, accent);
  label(c, hint ?? text, x, 411, 22, button ? p.bg : plated ? p.mint : p.ink);
}

export const view: View<State> = {
  goal: `40 秒交 ${target} 单，趁烤制时开别的炉，3 秒内再出餐算连击。`,
  controls: '按住炉备菜，进绿区点炉起锅，再点要这道菜的客人（方向键选，空格操作）。',
  buttons: [{ mask: Left, label: '左' }, { mask: Right, label: '右' }, { mask: Up, label: '客人' },
    { mask: Down, label: '烤炉' }, { mask: Action, label: '操作' }],
  draw(c, s) {
    c.fillStyle = p.bg; c.fillRect(0, 0, 800, 450);
    label(c, `出餐 ${s.hits} / ${target}`, 22, 28, 26, s.hits >= target ? p.mint : p.ink, 'left');
    label(c, `${s.score} 分`, 260, 28, 21, p.gold);
    if (s.combo) {
      label(c, s.combo > 1 ? `${s.combo} 连送！` : '再送一单连击', 460, 21, 22, p.mint);
      meter(c, 369, 38, 182, (s.chainUntil - s.frame) / chainTime, p.mint);
    } else label(c, `最高 ${s.best} 连`, 460, 28, 21, p.muted);
    const left = Math.ceil((shift - s.frame) / hz);
    label(c, `收摊 ${left} 秒`, 777, 28, 25, left <= 8 ? p.hot : p.ink, 'right');
    for (let i = 0; i < 3; i++) {
      customer(c, s, i);
      grill(c, s, i);
    }
    c.save();
    for (const [i, guest] of s.guests.entries()) {
      if (guest.result !== 'waiting') continue;
      const x = columns[guest.order]!, dest = columns[i]!;
      const ready = s.grills[guest.order]!.stage === 'plated';
      const color = colors[guest.order]!;
      c.lineWidth = ready ? 6 : 3;
      c.globalAlpha = ready ? 1 : 0.55;
      c.strokeStyle = color;
      c.beginPath(); c.moveTo(x, 260); c.lineTo(dest, 224); c.stroke();
      c.fillStyle = color;
      c.beginPath(); c.moveTo(dest, 215); c.lineTo(dest - 10, 229); c.lineTo(dest + 10, 229); c.fill();
      if (ready) {
        const t = s.frame % 45 / 45;
        oval(c, x + (dest - x) * t, 260 - 36 * t, 6, 6, p.ink);
      }
    }
    c.restore();
  },
};
