import { Left, Right } from '../core/types';
import { label, palette as p } from '../view';
import type { View } from '../view';
import { cutDelay, duration, maxEnemy, maxHp, parryWindow } from './core/game';
import type { State } from './core/game';

type Canvas = CanvasRenderingContext2D;
const ground = 345;
const moves = { cleave: '重劈', thrust: '快刺', pair: '双刀 · 第一刀', follow: '双刀 · 回斩' };

function stroke(c: Canvas, color: string, width: number, x: number, y: number, u: number, v: number) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
}

function health(c: Canvas, enemy: boolean, value: number, total: number) {
  const color = enemy ? p.hot : p.mint;
  const x = enemy ? 466 : 24;
  label(c, enemy ? '赤鬼' : '我方', x, 28, 23, color, 'left');
  label(c, `${value} / ${total}`, x + 310, 28, 21, p.ink, 'right');
  c.fillStyle = p.line;
  c.fillRect(x, 47, 310, 14);
  const w = 310 * value / total;
  c.fillStyle = color;
  c.fillRect(x + (enemy ? 310 - w : 0), 47, w, 14);
}

function fighter(c: Canvas, s: State, enemy: boolean) {
  const color = enemy ? p.hot : p.mint;
  const fallen = (enemy ? s.enemy : s.hp) === 0;
  const since = 30 - s.flash;
  const hit = enemy ? s.event === 'counter' || s.event === 'hit' : s.event === 'hurt';
  const stagger = hit ? Math.max(0, 1 - since / 21) : 0;
  const defend = !enemy && (s.pose === 'guard' || (s.event === 'parry' || s.event === 'block') && since < 7 && s.pose !== 'cut');
  const recoil = enemy && s.phase === 'open';
  const swing = !enemy && s.pose === 'cut';
  const wind = enemy && s.phase === 'wind';
  const strike = enemy && (s.event === 'parry' || s.event === 'hurt' || s.event === 'block') && since < 7;
  const charge = wind ? 1 - s.left / s.span : 0;
  const dash = wind ? Math.max(0, 1 - s.left / 16) : 0;
  let angle = -.65, hand = 25;
  if (strike) {
    angle = .08;
    hand = 43;
  } else if (wind) {
    const start = s.move === 'thrust' ? 0 : s.move === 'pair' ? 1 : -2;
    const snap = Math.max(0, 1 - s.left / 6);
    angle = start + (.08 - start) * snap;
    hand = (s.move === 'thrust' ? -4 : 11) + 32 * snap;
  } else if (swing) {
    angle = -1.7 + 1.8 * Math.min(1, s.age / cutDelay) + .7 * Math.min(1, Math.max(0, s.age - cutDelay) / 9);
    hand = 21 + 24 * Math.max(0, 1 - Math.abs(s.age - cutDelay) / 12);
  } else if (defend) {
    angle = -1.32;
    hand = 46;
  } else if (recoil || stagger || (!enemy && s.pose === 'lag')) angle = .96;

  c.save();
  c.translate(enemy ? s.ex : s.x, ground);
  c.scale(enemy ? -1 : 1, 1);
  c.fillStyle = '#060f1d';
  c.beginPath();
  c.ellipse(0, 2, 63, 9, 0, 0, 2 * Math.PI);
  c.fill();
  if (fallen) c.rotate(-1.45 * Math.min(1, since / 17));
  const lean = (strike ? 16 : dash * 16 - charge * 6) - stagger * 22 - (recoil ? 13 : 0);
  const bob = defend ? 12 : Math.sin(s.frame / 11 + (enemy ? 2 : 0)) * 2;
  const step = dash * 12 + (swing ? 8 : 0);
  c.lineCap = 'round';
  stroke(c, p.line, 18, 0, -43, -30 - step, -8);
  stroke(c, color, 17, 3, -43, 25 + step, -8);
  c.translate(lean, bob);
  c.fillStyle = color;
  c.fillRect(-19, -87, 38, 51);
  c.fillStyle = p.bg;
  c.fillRect(-19, -52, 38, 7);
  c.fillRect(-16, -118, 34, 32);
  c.strokeStyle = color;
  c.lineWidth = 5;
  c.strokeRect(-16, -118, 34, 32);
  stroke(c, p.ink, 5, 6, -101, 17, -103);
  if (enemy) {
    stroke(c, p.gold, 6, 14, -119, 25, -136);
    stroke(c, p.gold, 6, -9, -119, -19, -136);
  } else {
    stroke(c, p.sky, 8, -5, -86, -43, -94);
    stroke(c, p.sky, 8, -43, -94, -65 - step, -89 + bob * .5);
  }
  const high = wind && (s.move === 'cleave' || s.move === 'follow') && !strike;
  const y = high ? -109 + 40 * dash : defend ? -48 : -71;
  stroke(c, p.line, 15, -9, -75, hand, y);
  stroke(c, color, 9, 5, -73, hand, y);
  c.translate(hand, y);
  if (strike || (swing && s.age > 4 && s.age < 15) || (wind && s.left < 6)) {
    c.fillStyle = enemy ? '#ff79734d' : '#52e8c24d';
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, 77, angle - 1.25, angle);
    c.fill();
  }
  c.rotate(angle);
  stroke(c, p.gold, 6, 3, -10, 3, 10);
  stroke(c, defend || charge > .7 ? p.gold : color, 10, 9, 0, 74, 0);
  stroke(c, p.ink, 4, 10, 0, 77, 0);
  c.restore();
}

function impact(c: Canvas, s: State) {
  const burst = s.event === 'counter';
  const color = burst ? p.gold : s.event === 'hurt' ? p.hot : s.event === 'parry' || s.event === 'hit' ? p.mint : p.ink;
  const age = 30 - s.flash;
  if (age < 16 && s.event !== 'miss' && s.event !== 'escape') {
    c.save();
    c.translate(s.contact, ground - 68);
    c.globalAlpha = 1 - age / 16;
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      stroke(c, i % 2 ? p.ink : color, burst ? 8 : 4, 10 + age * 3, 0, (burst ? 85 : 36) + age * 2, 0);
    }
    c.restore();
  }
  const y = 192 - age * .6;
  c.fillStyle = '#101926e6';
  c.fillRect(245, y - 19, 310, 38);
  label(c, s.message, 400, y, burst ? 29 : 23, color);
}

export const view: View<State> = {
  goal: '招架后反击，45 秒内击倒赤鬼。',
  controls: '闪金点左防，露出破绽点右攻，双刀要连防两次。',
  buttons: [{ mask: Left, label: '← 防' }, { mask: Right, label: '攻 →' }],
  draw(c, s) {
    c.fillStyle = p.bg;
    c.fillRect(0, 0, 800, 450);
    health(c, false, s.hp, maxHp);
    health(c, true, s.enemy, maxEnemy);
    label(c, `${Math.ceil((duration - s.frame) / 60)}s`, 400, 29, 28, p.ink);
    label(c, `反击 ${s.special}`, 400, 58, 17, p.gold);
    const wind = s.phase === 'wind';
    const guard = wind && s.left <= parryWindow(s);
    const open = s.phase === 'open';
    const attack = open && s.left >= cutDelay + 1 && s.pose !== 'cut';
    const color = guard ? p.gold : open ? p.mint : wind ? p.hot : p.muted;
    const cue = wind ? `${moves[s.move]}  ·  ${guard ? '现在防！' : '等闪金'}`
      : open ? (attack ? '破绽！现在攻' : s.pose === 'cut' ? '出刀' : '对手收刀')
      : !s.hp || !s.enemy ? '击倒' : '收招';
    label(c, cue, 400, 104, 28, color);
    if (wind || open) {
      c.fillStyle = p.line;
      c.fillRect(224, 132, 352, 12);
      if (wind) {
        c.fillStyle = p.gold;
        const zone = 352 * parryWindow(s) / s.span;
        c.fillRect(576 - zone, 132, zone, 12);
      }
      const w = 352 * (wind ? 1 - s.left / s.span : s.left / s.span);
      c.fillStyle = color;
      c.fillRect(224, 132, w, 12);
      c.fillStyle = p.ink;
      c.fillRect(222 + w, 126, 5, 24);
    }
    c.fillStyle = p.line;
    c.fillRect(0, ground, 800, 7);
    for (let x = 0; x <= 800; x += 80) c.fillRect(x, ground + 7, 3, 18);
    c.save();
    if (s.flash > 20 && (s.event === 'counter' || s.event === 'hurt')) {
      c.translate((s.flash - 20) * Math.cos(s.flash * 3), 3 * Math.sin(s.flash));
    }
    fighter(c, s, true);
    fighter(c, s, false);
    if (s.flash) impact(c, s);
    c.restore();
    c.fillStyle = guard ? p.gold : p.line;
    c.fillRect(15, 378, 380, 56);
    c.fillStyle = attack ? p.mint : p.line;
    c.fillRect(405, 378, 380, 56);
    label(c, `←  ${s.pose === 'guard' ? '防守中' : '防守'}`, 205, 406, 26, guard ? p.bg : p.ink);
    label(c, `${attack && s.perfect ? '反击' : '攻击'}  →`, 595, 406, 26, attack ? p.bg : p.ink);
  },
};
