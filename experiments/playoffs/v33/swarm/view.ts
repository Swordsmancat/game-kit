import { Down, Left, Right, Up } from '../core/types';
import { label, palette as p } from '../view';
import type { View } from '../view';
import { cards, cardH, cardW, cardY, choiceTime, costs, dangerRadius, duration, maxHp, names, options } from './core/game';
import type { State } from './core/game';

type Canvas = CanvasRenderingContext2D;
const skills = ['split', 'pulse', 'rapid', 'arc'] as const;
const colors = { split: p.sky, pulse: p.mint, rapid: p.gold, arc: p.violet };
const descriptions = {
  split: ['每轮同时射向两个敌人', '每轮同时射向三个敌人'],
  rapid: ['射速提高三成', '射速再提高四成'],
  pulse: ['周期震击近敌，造成两点伤害', '扩大范围，加快震荡'],
  arc: ['命中后电击一个附近敌人', '闪电连续跳跃两次'],
};
function circle(c: Canvas, x: number, y: number, r: number, color: string, stroke = 0) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (stroke) { c.lineWidth = stroke; c.strokeStyle = color; c.stroke(); }
  else { c.fillStyle = color; c.fill(); }
}
function diamond(c: Canvas, x: number, y: number, r: number, color: string) {
  c.beginPath();
  c.moveTo(x, y - r); c.lineTo(x + r * 0.82, y); c.lineTo(x, y + r); c.lineTo(x - r * 0.82, y);
  c.closePath(); c.fillStyle = color; c.fill();
}
function arena(c: Canvas, s: State) {
  c.fillStyle = p.bg;
  c.fillRect(0, 0, 800, 450);
  c.save();
  c.beginPath(); c.rect(0, 54, 800, 396); c.clip();
  c.beginPath();
  for (let i = 0; i <= 800; i += 50) { c.moveTo(i, 54); c.lineTo(i, 450); }
  for (let j = 54; j < 450; j += 50) { c.moveTo(0, j); c.lineTo(800, j); }
  c.strokeStyle = '#1b2a3d'; c.lineWidth = 1; c.stroke();
  if (s.tick >= 1440 || s.invul > 60) {
    c.strokeStyle = s.invul > 60 ? p.hot : '#843f4b'; c.lineWidth = s.invul > 60 ? 18 : 7;
    c.strokeRect(0, 54, 800, 396);
  }
  if (s.storm) {
    const { x, y, delay } = s.storm;
    circle(c, x, y, dangerRadius, delay < 16 ? '#ff79736b' : '#ff79732e');
    circle(c, x, y, dangerRadius, p.hot, 3);
    circle(c, x, y, dangerRadius * delay / 58, p.hot, 2);
    label(c, '落雷', x, y < 125 ? y + 37 : y - 37, 19, p.hot);
  }
  for (const g of s.drops) {
    diamond(c, g.x, g.y, 10, '#745120'); diamond(c, g.x, g.y, 8, p.gold);
    diamond(c, g.x - 1, g.y - 2, 3, p.ink);
  }
  for (const e of s.enemies) {
    const { x, y, r } = e;
    c.save(); c.translate(x, y);
    if (e.age < 22) {
      circle(c, 0, 0, r + 12 - e.age / 2, p.hot, 2);
      c.globalAlpha = 0.55;
    }
    c.rotate(Math.atan2(s.player.y - y, s.player.x - x));
    c.fillStyle = e.flash ? p.ink : p.hot;
    c.strokeStyle = '#5e2239'; c.lineWidth = 3;
    if (e.kind === 'guard') {
      c.fillRect(-14, -14, 28, 28); c.strokeRect(-14, -14, 28, 28);
      c.fillStyle = p.bg;
      for (let i = 0; i < e.hp; i++) c.fillRect(-10, -9 + i * 7, 7, 4);
    } else {
      c.beginPath(); c.moveTo(r + 4, 0); c.lineTo(-r, -r);
      c.lineTo(e.kind === 'rush' ? 0 : -r * 0.72, 0); c.lineTo(-r, r);
      c.closePath(); c.fill(); c.stroke();
      if (e.kind === 'rush') {
        c.beginPath(); c.moveTo(-13, -7); c.lineTo(-7, 0); c.lineTo(-13, 7);
        c.strokeStyle = p.hot; c.lineWidth = 2; c.stroke();
      }
    }
    circle(c, 4, 0, 3, p.bg);
    c.restore();
  }
  for (const b of s.shots) {
    c.strokeStyle = p.sky; c.lineWidth = 5;
    c.beginPath(); c.moveTo(b.x - b.dx, b.y - b.dy); c.lineTo(b.x, b.y); c.stroke();
    circle(c, b.x, b.y, 4, p.ink);
  }
  for (const fx of s.effects) {
    const { x, y, radius, kind, life, to } = fx;
    const t = life / 14;
    c.globalAlpha = t;
    if (kind === 'zap' && to) {
      c.beginPath(); c.moveTo(x, y); c.lineTo((x + to.x) / 2 + 8, (y + to.y) / 2 - 7);
      c.lineTo(to.x, to.y); c.lineWidth = 5; c.strokeStyle = p.violet; c.stroke();
    } else if (kind === 'strike') {
      circle(c, x, y, radius, p.hot);
      c.strokeStyle = p.ink; c.lineWidth = 7; c.beginPath();
      c.moveTo(x + 24, 54); c.lineTo(x - 17, y - 63); c.lineTo(x + 14, y - 77); c.lineTo(x, y); c.stroke();
    } else if (kind === 'burst') {
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3, d = radius * (1.4 - t);
        diamond(c, x + Math.cos(a) * d, y + Math.sin(a) * d, t * 6, p.hot);
      }
    } else {
      circle(c, x, y, radius * (1 - t * t * 0.8), kind === 'ring' ? p.mint : p.gold, 6 * t);
    }
  }
  c.globalAlpha = 1;
  const { x, y } = s.player;
  if (s.invul) circle(c, x, y, 19 + (s.invul % 10) * 0.35, s.invul > 55 ? p.hot : p.ink, 3);
  circle(c, x, y, 15, p.bg);
  circle(c, x, y, 13, s.invul > 60 ? p.hot : p.mint);
  c.fillStyle = p.bg;
  c.beginPath(); c.moveTo(x + 5, y - 10); c.lineTo(x - 7, y + 1); c.lineTo(x, y + 1);
  c.lineTo(x - 4, y + 10); c.lineTo(x + 7, y - 2); c.lineTo(x, y - 2); c.closePath(); c.fill();
  if (s.invul > 46) label(c, '−1', x, y < 114 ? y + 32 : y - 33, 23, p.hot);
  if (s.tick < 75) label(c, '你', x, y < 114 ? y + 31 : y - 32, 20, p.mint);
  c.restore();
}
function hud(c: Canvas, s: State) {
  const final = s.tick >= 1440;
  for (let i = 0; i < maxHp; i++) {
    c.fillStyle = i < s.hp ? p.mint : p.line;
    c.fillRect(16 + 25 * i, 10, 20, 13);
  }
  label(c, `击破 ${s.hits}`, 16, 39, 18, p.ink, 'left');
  const cost = costs[s.special];
  diamond(c, 164, 18, 10, p.gold);
  label(c, cost ? `拾取 ${Math.min(cost, s.xp)} / ${cost}` : '强化完成', 181, 19, 19, p.gold, 'left');
  c.fillStyle = p.line; c.fillRect(156, 37, 157, 7);
  c.fillStyle = p.gold; c.fillRect(156, 37, 157 * (cost ? Math.min(1, s.xp / cost) : 1), 7);
  if (!s.special) label(c, '靠近金晶升级', 467, 27, 20, p.gold);
  let pos = 0;
  for (const key of skills) {
    if (!s.skills[key]) continue;
    label(c, `${names[key]} ${s.skills[key]}`, 352 + (pos % 2) * 120, 15 + Math.floor(pos / 2) * 24,
      18, colors[key], 'left');
    pos++;
  }
  label(c, final ? '最后一波' : `第 ${1 + Math.floor(s.tick / 480)} 波`, 647, 27, 21, final ? p.hot : p.muted);
  label(c, `${Math.ceil((duration - s.tick) / 60)} 秒`, 781, 27, 25, p.ink, 'right');
  c.fillStyle = p.line; c.fillRect(0, 51, 800, 3);
  if (s.banner && s.gained || s.tick >= 1440 && s.tick < 1530) {
    const y = s.player.y < 220 ? 414 : 83;
    c.fillStyle = '#101926ed'; c.fillRect(293, y - 20, 214, 40);
    if (s.banner && s.gained) label(c, `${names[s.gained]}  +1`, 400, y, 24, colors[s.gained]);
    else label(c, '最后一波！', 400, y, 24, p.hot);
  }
}
function upgrade(c: Canvas, s: State) {
  c.fillStyle = '#060d19e6'; c.fillRect(0, 0, 800, 450);
  label(c, '升级！选一项强化', 400, 93, 32);
  const offered = options(s);
  cards.forEach((card, i) => {
    const key = offered[i]!, rank = s.skills[key], color = colors[key];
    c.fillStyle = '#1b2a3d'; c.fillRect(card.x, cardY, cardW, cardH);
    c.lineWidth = 3; c.strokeStyle = color; c.strokeRect(card.x, cardY, cardW, cardH);
    const center = card.x + cardW / 2;
    label(c, `${card.label}  ·  ${names[key]} ${rank + 1}`, center, cardY + 42, 26, color);
    label(c, descriptions[key][rank]!, center, cardY + 91, 19);
  });
  label(c, '点卡片或重新按左 / 右', 400, 326, 21);
  label(c, `${(s.choice / 60).toFixed(1)} 秒后自动选左侧`, 400, 366, 18, p.muted);
  c.fillStyle = p.line; c.fillRect(230, 391, 340, 5);
  c.fillStyle = p.gold; c.fillRect(230, 391, 340 * s.choice / choiceTime, 5);
}
export const view: View<State> = {
  goal: '靠近金晶升级，躲开红圈和敌群，撑过四波。',
  controls: '按住画面跟随手指或用方向键移动，升级时点卡片或重新按左右。',
  buttons: [{ mask: Left, label: '左' }, { mask: Up, label: '上' }, { mask: Down, label: '下' }, { mask: Right, label: '右' }],
  draw(c, s) {
    c.save();
    arena(c, s);
    hud(c, s);
    if (s.choice) upgrade(c, s);
    c.restore();
  },
};
