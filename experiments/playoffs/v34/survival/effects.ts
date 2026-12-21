import { dangerRadius } from '../../v33/swarm/core/game';
import { label, palette as p } from '../../v33/view';
import { pullRadius, type Lure } from './core/lure';
import { blastRadius, full, recovery, type Surge } from './core/surge';
import { distance, type Point, type Swarm } from './core/swarm';

export type Canvas = CanvasRenderingContext2D;
const turn = 2 * Math.PI;
export function ring(c: Canvas, point: Point, radius: number, color: string, width = 3, fraction = 1) {
  c.beginPath();
  c.arc(point.x, point.y, radius, -Math.PI / 2, turn * fraction - Math.PI / 2);
  c.strokeStyle = color; c.lineWidth = width; c.stroke();
}

export function pop(c: Canvas, point: Point, age: number, text: string, color: string) {
  if (age >= 47) return;
  const x = Math.max(80, Math.min(720, point.x));
  const y = point.y + (point.y < 140 ? 1 : -1) * (39 + age * .66);
  c.save();
  c.globalAlpha = Math.min(1, (47 - age) / 14);
  c.font = 'bold 22px "Microsoft YaHei", sans-serif';
  c.textBaseline = 'middle'; c.textAlign = 'center';
  c.strokeStyle = '#07121e'; c.lineWidth = 6; c.strokeText(text, x, y);
  label(c, text, x, y, 22, color);
  c.restore();
}

function mark(c: Canvas, s: Swarm, at: Point, r: number) {
  let count = 0;
  for (const e of s.enemies) {
    if (distance(e, at) > r + e.r) continue;
    count++;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      c.moveTo(e.x + (e.r + 5) * Math.cos(a - .46), e.y + (e.r + 5) * Math.sin(a - .46));
      c.arc(e.x, e.y, e.r + 5, a - .46, a + .46);
    }
    c.strokeStyle = p.gold; c.lineWidth = 3; c.stroke();
  }
  return count;
}

function bolt(c: Canvas, x: number, y: number, scale: number) {
  c.save(); c.translate(x, y); c.scale(scale, scale);
  c.beginPath(); c.moveTo(10, -20); c.lineTo(-12, 3); c.lineTo(-1, 3);
  c.lineTo(-10, 21); c.lineTo(13, -4); c.lineTo(3, -4); c.closePath();
  c.strokeStyle = '#4d3327'; c.lineWidth = 4; c.stroke(); c.fillStyle = p.gold; c.fill();
  c.restore();
}

export function storm(c: Canvas, s: Lure) {
  const { impact, storm } = s;
  if (s.tick < 60) {
    // The opening bolt follows the player until the first lock.
    c.setLineDash([8, 9]); ring(c, s.player, dangerRadius, '#ffcd64bb'); c.setLineDash([]);
    bolt(c, s.player.x - 48, s.player.y - 47, .9);
    bolt(c, s.player.x + 48, s.player.y + 47, .9);
  }
  if (storm) {
    if (s.armed) {
      c.save();
      c.strokeStyle = '#ffcd646e'; c.lineWidth = 3;
      c.setLineDash([8, 9]); c.lineDashOffset = -s.tick * 2;
      c.beginPath();
      for (const e of s.enemies) {
        if (distance(e, storm) > pullRadius) continue;
        c.moveTo(e.x, e.y); c.lineTo(storm.x, storm.y);
      }
      c.stroke();
      c.restore();
      ring(c, storm, dangerRadius + (storm.delay % 13) * 4, '#ffcd6466', 3);
    }
    ring(c, storm, dangerRadius + 5, p.gold, 4, storm.delay / 57);
    bolt(c, storm.x + (storm.x > 690 ? -1 : 1) * dangerRadius, storm.y, .77);
    return mark(c, s, storm, dangerRadius);
  }
  if (impact) {
    const age = s.tick - impact.tick;
    if (age < 15) {
      ring(c, impact, dangerRadius + age * 1.65, p.gold, (15 - age) * .46);
      for (const e of s.effects) {
        if (e.kind !== 'burst' || e.life !== 14 - age || distance(e, impact) > dangerRadius + 16) continue;
        c.beginPath(); c.moveTo(impact.x, impact.y);
        c.lineTo((e.x + impact.x) / 2 + 9, (e.y + impact.y) / 2 - 12); c.lineTo(e.x, e.y);
        c.lineWidth = (15 - age) / 3; c.strokeStyle = p.gold; c.stroke();
      }
    }
    pop(c, impact, age, impact.kills ? `雷击 ×${impact.kills}` : '劈空', impact.kills ? p.gold : p.muted);
  }
  return 0;
}

export function power(c: Canvas, s: Surge) {
  const { player, charge, weak, blast } = s;
  if (blast) {
    const age = s.tick - blast.tick;
    if (age < 21) {
      const t = 1 - age / 21;
      ring(c, blast, blastRadius * (1 - .82 * t ** 3), p.gold, t * 11);
      ring(c, blast, blastRadius * (1 - .65 * t), p.ink, t * 4);
      ring(c, blast, blastRadius, '#ffcd6477', t * 8);
    }
    pop(c, blast, age, blast.kills ? `引爆 ×${blast.kills}` : '炸空', blast.kills ? p.gold : p.muted);
  }
  if (weak) {
    ring(c, player, 24, p.line, 5);
    ring(c, player, 24, p.sky, 5, 1 - weak / recovery);
    return 0;
  }
  const ready = charge === full;
  if (ready || s.tick < 35) {
    c.setLineDash([11, 9]);
    ring(c, player, blastRadius, ready ? '#ffcd64db' : '#ffcd6466', 3);
    c.setLineDash([]);
  }
  const r = ready ? 25 + Math.sin(s.tick * .12) * 2 : 23;
  for (let i = 0; i < full; i++) {
    const a = turn * (i / full - .25);
    c.beginPath(); c.arc(player.x, player.y, r, a, a + turn * .78 / full);
    c.strokeStyle = i < charge ? p.gold : '#53677d'; c.lineWidth = 5; c.stroke();
  }
  if (ready) {
    for (const shot of s.shots) ring(c, shot, 5, p.gold, 2);
    return mark(c, s, player, blastRadius);
  }
  return 0;
}
