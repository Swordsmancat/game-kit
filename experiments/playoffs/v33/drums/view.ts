import { Left, Right } from '../core/types';
import { label, palette as p } from '../view';
import type { View } from '../view';
import { beat, first, windowFrames } from './core/game';
import type { State } from './core/game';

type Ctx = CanvasRenderingContext2D;
const target = 326, speed = 2.4;
const leftX = 292, rightX = 508;

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

function drum(c: Ctx, s: State, left: boolean, pulse: number) {
  const t = left ? s.left : s.right;
  const x = left ? leftX : rightX;
  const color = left ? p.hot : p.sky;
  const age = s.frame - t.last;
  const hit = t.verdict === '精准' || t.verdict === '稍早' || t.verdict === '稍晚';
  const flash = hit ? Math.max(0, 1 - age / 12) : 0;
  const accent = t.verdict === '精准' ? p.gold : p.mint;
  const rim = windowFrames * speed;
  const depth = 5 * flash;
  c.fillStyle = color;
  c.fillRect(x - 90, target, 180, 52);
  oval(c, x, target + 52, 90, rim, color);
  c.fillStyle = p.bg;
  c.fillRect(x - 85, target, 170, 47);
  oval(c, x, target + 47, 85, rim, p.bg);
  label(c, left ? '←  左鼓' : '右鼓  →', x, target + 44 + depth, 24, color);
  oval(c, x, target + depth, 91, rim + pulse * 3, flash ? accent : color);
  oval(c, x, target + depth, 83, rim - 5, p.bg);
  c.globalAlpha = 0.2 + flash * 0.8;
  oval(c, x, target + depth, 83, rim - 5, flash ? accent : color);
  c.globalAlpha = 1;
  c.fillStyle = p.ink;
  c.fillRect(x - 96, target - 1, 192, 2);
  if (flash) {
    c.globalAlpha = flash;
    c.fillStyle = accent;
    for (let i = -2; i <= 2; i++) {
      c.fillRect(x + i * (46 - flash * 17) - 3, target - 22 - (1 - flash) * (68 - 10 * Math.abs(i)), 6, 12);
    }
    c.globalAlpha = 1;
  }
  const side = left ? 92 : 708;
  if (t.verdict && age < 25) {
    label(c, t.verdict, side, target - 11 - 6 * flash, t.verdict.length > 2 ? 24 : 32, hit ? accent : p.hot);
    label(c, hit ? '+1' : t.verdict === '漏拍' ? '断连' : '空敲 −1', side, target + 23, 21);
  } else {
    label(c, left ? '对准  →' : '←  对准', side, target, 22, p.muted);
  }
}

function note(c: Ctx, x: number, y: number, color: string) {
  c.fillStyle = p.bg;
  c.beginPath();
  c.roundRect(x - 68, y - 13, 136, 26, 13);
  c.fill();
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x - 65, y - 10, 130, 20, 10);
  c.fill();
  c.fillStyle = p.bg;
  c.beginPath();
  c.moveTo(x - 12, y - 5);
  c.lineTo(x + 12, y - 5);
  c.lineTo(x, y + 6);
  c.fill();
}

function notes(c: Ctx, s: State) {
  let i = s.left.next, j = s.right.next;
  while (true) {
    const l = s.left.notes[i] ?? Infinity;
    const r = s.right.notes[j] ?? Infinity;
    const at = Math.min(l, r);
    const y = target - (at - s.frame) * speed;
    if (y < -13) break;
    if (l === r) {
      c.fillStyle = p.gold;
      c.fillRect(leftX, y - 3, rightX - leftX, 6);
      oval(c, 400, y, 9, 9, p.gold);
    }
    if (l === at) { note(c, leftX, y, p.hot); i++; }
    if (r === at) { note(c, rightX, y, p.sky); j++; }
  }
}

function draw(c: Ctx, s: State) {
  c.save();
  c.fillStyle = p.bg;
  c.fillRect(0, 0, 800, 450);
  const tick = Math.max(0, s.frame - 1);
  const phase = tick % beat;
  const pulse = 1 - Math.min(1, phase / 12);
  c.fillStyle = p.line;
  c.globalAlpha = 0.32;
  c.fillRect(184, 0, 432, 407);
  c.globalAlpha = 1;
  for (let y = target + phase * speed; y >= 0; y -= beat * speed) {
    c.fillRect(184, y, 432, 2);
  }
  c.fillRect(399, 0, 2, 407);
  c.fillStyle = p.hot;
  c.fillRect(184, 0, 4, 407);
  c.fillStyle = p.sky;
  c.fillRect(612, 0, 4, 407);
  drum(c, s, true, pulse);
  drum(c, s, false, pulse);
  notes(c, s);

  label(c, '得分', 92, 39, 23, p.muted);
  label(c, `${s.score}`, 92, 93, 57, s.score >= s.goal ? p.mint : p.ink);
  label(c, `${s.goal} 分达标`, 92, 150, 21, p.mint);
  const intro = s.frame < first;
  label(c, intro ? '预备' : `第 ${Math.floor((s.frame - first) / (4 * beat)) + 1} 小节`, 92, 218, 22, p.gold);
  for (let i = 0; i < 4; i++) {
    const active = Math.floor(tick / beat) % 4 === i;
    const r = active ? 9 + pulse * 4 : 7;
    oval(c, 41 + 34 * i, 255, r, r, active ? p.gold : p.line);
  }
  label(c, '连击', 708, 39, 23, p.muted);
  label(c, `${s.combo}`, 708, 93, 57, s.combo ? p.gold : p.ink);
  label(c, `精准 ${s.special}`, 708, 150, 22, p.gold);
  label(c, `最高 ${s.best}`, 708, 218, 21, p.muted);
  label(c, `空敲 ${s.stray}`, 708, 254, 21, p.muted);
  c.fillStyle = p.line;
  c.fillRect(24, 424, 752, 6);
  c.fillStyle = p.mint;
  c.fillRect(24, 424, 752 * s.frame / s.finish, 6);
  c.restore();
}

export const view: View<State> = {
  goal: '音符落到鼓面时敲击，得分达标就过关。',
  controls: '按 ← → 或点画面左右，连线两边都敲，空敲扣分。',
  buttons: [{ mask: Left, label: '左鼓' }, { mask: Right, label: '右鼓' }],
  draw,
};
