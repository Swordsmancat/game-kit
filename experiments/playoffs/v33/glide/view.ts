import { Action } from '../core/types';
import { label, palette as p } from '../view';
import type { View } from '../view';
import { goldRadius, rescueTime, sea } from './core/game';
import type { Dock, State } from './core/game';

type Canvas = CanvasRenderingContext2D;
const runnerX = 144;

function triangle(c: Canvas, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - w, y);
  c.lineTo(x + w, y);
  c.lineTo(x, y + h);
  c.fill();
}

function harbor(c: Canvas, s: State) {
  c.fillStyle = p.bg;
  c.fillRect(0, 0, 800, 450);
  c.fillStyle = p.line;
  for (let i = 0; i < 4; i++) {
    const x = i * 320 - (s.x * 0.15 % 320);
    c.fillRect(x, 195, 10, sea - 195);
    c.fillRect(x - 36, 194, 144, 7);
    c.fillRect(x + 87, 194, 2, 36);
    c.fillRect(x + 83, 230, 10, 7);
    c.fillRect(x - 54, 341, 100, 52);
    c.fillRect(x + 50, 364, 93, 29);
    c.strokeStyle = p.line;
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(x - 34, 195);
    c.lineTo(x + 5, 163);
    c.lineTo(x + 104, 195);
    c.stroke();
  }
  c.fillStyle = p.line;
  c.fillRect(0, sea, 800, 450 - sea);
  c.fillStyle = p.sky;
  for (let i = 0; i < 27; i++) {
    const x = i * 34 - ((s.x + s.frame * 0.5) % 34);
    const y = sea + Math.sin(x * 0.04 + s.frame * 0.1) * 3;
    c.fillRect(x, y, 32, 4);
    c.fillRect(x + 13, y + 28, 14, 2);
  }
}

function deck(c: Canvas, d: Dock, x: number, index: number, s: State) {
  const w = d.right - d.left, y = d.y;
  const finish = index === s.docks.length - 1;
  c.fillStyle = p.bg;
  c.fillRect(x - 3, y, w + 6, 40);
  c.fillStyle = p.line;
  c.fillRect(x, y + 8, w, 29);
  c.fillStyle = p.ink;
  c.fillRect(x, y, w, 7);
  c.fillRect(x, y, 6, 27);
  c.fillRect(x + w - 6, y, 6, 27);
  c.fillStyle = p.muted;
  for (let i = 18; i < w - 10; i += 31) c.fillRect(x + i, y + 19, 6, 6);
  if (finish) {
    c.fillStyle = p.ink;
    c.fillRect(x + w - 84, y - 91, 5, 91);
    c.fillStyle = p.mint;
    c.fillRect(x + w - 79, y - 91, 68, 35);
    label(c, '终点', x + w - 45, y - 73, 21, p.bg);
  } else {
    const end = x + w;
    c.fillStyle = p.mint;
    c.fillRect(end - 66, y, 66, 8);
    c.strokeStyle = p.mint;
    c.lineWidth = 4;
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      const dx = end - 53 + 16 * i;
      c.moveTo(dx, y - 24);
      c.lineTo(dx + 8, y - 16);
      c.lineTo(dx, y - 8);
    }
    c.stroke();
  }
  if (index) {
    const gx = x + d.gold - d.left;
    c.fillStyle = p.gold;
    c.fillRect(gx - goldRadius, y - 3, goldRadius * 2, 15);
    if (index > s.dock) triangle(c, p.gold, gx, y - 29 + Math.sin(s.frame / 7) * 3, 12, 13);
  }
  if (!s.grounded && !s.rescue && s.y < y && runnerX >= x && runnerX <= x + w) {
    c.fillStyle = p.bg;
    c.fillRect(runnerX - 13, y, 26, 5);
    c.fillStyle = p.hot;
    c.fillRect(runnerX - 3, y - 3, 6, 10);
  }
}

function ring(c: Canvas, x: number, y: number, r: number) {
  c.lineWidth = r * 0.55;
  c.strokeStyle = p.hot;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = p.ink;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.arc(x, y, r, i * Math.PI / 2 - 0.25, i * Math.PI / 2 + 0.25);
    c.stroke();
  }
}

function runner(c: Canvas, s: State) {
  const air = !s.grounded && !s.rescue;
  c.save();
  c.translate(runnerX, s.y);
  if (s.flash > 20) {
    const age = 30 - s.flash;
    c.fillStyle = s.chain ? p.gold : p.mint;
    for (let i = -2; i <= 2; i++) c.fillRect(i * (age + 6) - 6 * age, -age * (4 - Math.abs(i)), 6, 6);
    c.scale(1, 1 - 0.23 * Math.sin(age * Math.PI / 10));
  }
  if (s.boost || air) {
    c.fillStyle = s.boost ? p.gold : p.sky;
    for (let i = 0; i < 3; i++) {
      const x = -42 - (s.frame * 3 + i * 11) % 36;
      c.fillRect(x, -10 - i * 10 - s.vy * 1.6, 22 + i * 3, 3);
    }
  }
  const stride = s.grounded ? Math.sin(s.frame * (s.boost ? 0.77 : 0.53)) * 10 : 6;
  c.fillStyle = p.ink;
  c.fillRect(stride - 6, -11, 12, 11);
  c.fillRect(-stride - 6, -13, 12, 10);
  c.fillStyle = p.mint;
  c.fillRect(-12, -30, 24, 21);
  c.fillRect(-8, -48, 28, 24);
  c.fillStyle = p.bg;
  c.fillRect(1, -43, 19, 12);
  c.fillStyle = p.ink;
  c.fillRect(12, -41, 5, 7);
  c.fillStyle = p.hot;
  c.fillRect(-14, -29, 30, 6);
  c.fillRect(-32, -30 + Math.sin(s.frame / 3) * 2, 20, 5);
  if (air && s.held) {
    c.strokeStyle = p.ink;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-39, -54);
    c.lineTo(-8, -20);
    c.moveTo(37, -54);
    c.lineTo(12, -20);
    c.stroke();
    triangle(c, p.mint, 0, -54, 52, -18);
    triangle(c, p.ink, 0, -54, 20, -18);
  }
  if (s.rescue) ring(c, 0, -14, 20);
  c.restore();
  if (s.flash) {
    const message = s.chain ? `精准 ×${s.chain}  冲刺！` : '安全着陆';
    label(c, message, runnerX, s.y - 70 - (30 - s.flash) * 0.5, 23, s.chain ? p.gold : p.mint);
  }
}

export const view: View<State> = {
  goal: '飞到终点码头，落在金区可连击冲刺。',
  controls: '跑到绿边按住空格或画面起跳滑翔，松手俯落。',
  buttons: [{ mask: Action, label: '按住飞跃' }],
  draw(c, s) {
    c.save();
    harbor(c, s);
    for (let i = s.dock; i < s.docks.length; i++) {
      const d = s.docks[i]!;
      const x = runnerX + d.left - s.x;
      if (x > 800) break;
      if (runnerX + d.right >= s.x) deck(c, d, x, i, s);
    }
    runner(c, s);
    label(c, `浮台 ${s.dock} / ${s.docks.length - 1}`, 24, 29, 23, p.ink, 'left');
    label(c, `精准 ${s.special}`, 212, 29, 22, p.gold, 'left');
    label(c, `${s.score} 分`, 398, 29, 22, p.ink);
    label(c, `${60 - Math.floor(s.frame / 60)} 秒`, 537, 29, 22, p.muted);
    label(c, '救援', 615, 29, 21, p.ink, 'left');
    for (let i = 0; i < 3; i++) {
      const x = 690 + i * 34;
      if (s.rings > i) ring(c, x, 29, 10);
      else {
        c.fillStyle = p.line;
        c.fillRect(x - 9, 26, 18, 6);
      }
    }
    c.fillStyle = p.line;
    c.fillRect(24, 55, 752, 5);
    c.fillStyle = p.mint;
    c.fillRect(24, 55, 752 * s.dock / (s.docks.length - 1), 5);
    if (s.rescue) {
      label(c, '落海！救生圈 −1，回到上一座浮台', 400, 110, 25, p.hot);
      const age = rescueTime - s.rescue;
      if (age < 16) {
        c.fillStyle = p.sky;
        for (let i = -3; i <= 3; i++) c.fillRect(runnerX + i * age * 2, sea - age * (11 - Math.abs(i)) + age * age / 2, 7, 12);
      }
    } else if (s.grounded && s.held && !s.flash) {
      label(c, '先松手，到绿边再按住', 400, 98, 24, p.mint);
    } else if (!s.dock && s.grounded) {
      label(c, '到绿边按住起跳', runnerX + s.docks[0]!.right - s.x - 42, s.y - 60, 22, p.mint);
    } else if (!s.dock && s.held) {
      label(c, '快到金区时松手俯落', 440, 98, 24, p.gold);
    }
    c.restore();
  },
};
