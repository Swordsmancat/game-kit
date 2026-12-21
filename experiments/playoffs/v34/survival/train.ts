import { palette as p } from '../../v33/view';
import { attacker, chasing, spirit, sweepRadius, tailRadius, type Herd } from './core/herd';
import { distance, type Point } from './core/swarm';
import { pop, ring, type Canvas } from './effects';

function ghost(c: Canvas, at: Point, color: string) {
  c.save(); c.translate(at.x, at.y);
  c.beginPath(); c.arc(0, 0, 9, Math.PI, 2 * Math.PI);
  c.lineTo(9, 10); c.lineTo(4, 6); c.lineTo(0, 10); c.lineTo(-4, 6); c.lineTo(-9, 10); c.closePath();
  c.lineWidth = 3; c.strokeStyle = '#251b41'; c.stroke(); c.fillStyle = color; c.fill();
  c.fillStyle = '#241734'; c.fillRect(-5, -3, 3, 6); c.fillRect(2, -3, 3, 6);
  c.restore();
}

export function train(c: Canvas, s: Herd) {
  const { player, souls, protectedFor, sweep, bite } = s;
  if (sweep && s.tick - sweep.tick < 30) {
    const age = s.tick - sweep.tick;
    ring(c, sweep, 17 + age * 1.26, p.violet, (30 - age) * .16);
    pop(c, sweep, age, `扫击 ×${sweep.kills}`, p.violet);
  }
  if (bite) pop(c, bite, s.tick - bite.tick, `断尾 −${bite.lost}`, p.hot);
  if (!souls) {
    // Before the first kill, show the spirits inside nearby enemies.
    if (!s.hits) for (const e of s.enemies) {
      if (distance(player, e) > 155) continue;
      c.globalAlpha = .75;
      ghost(c, { x: e.x, y: e.y - e.r - 15 }, p.violet);
      c.globalAlpha = 1;
    }
    return false;
  }
  const tail = spirit(s, souls);
  let danger = false;
  if (!protectedFor) {
    c.save();
    c.strokeStyle = '#ff7973ac'; c.lineWidth = 2;
    c.setLineDash([7, 7]); c.lineDashOffset = -s.tick * 2;
    c.beginPath();
    for (const e of s.enemies) {
      if (chasing(s, tail, e)) {
        c.moveTo(e.x, e.y); c.lineTo(tail.x, tail.y);
        danger = true;
      } else if (distance(e, tail) <= e.r + tailRadius + 52) danger = true;
    }
    c.stroke();
    c.restore();
  }
  const color = protectedFor ? p.sky : danger ? p.hot : p.gold;
  c.beginPath(); c.moveTo(player.x, player.y);
  for (let i = 1; i <= souls; i++) {
    const point = spirit(s, i);
    c.lineTo(point.x, point.y);
  }
  c.lineWidth = 10; c.strokeStyle = '#925bdb55'; c.stroke();
  c.lineWidth = 3; c.strokeStyle = p.violet; c.stroke();
  for (let i = 1; i < souls; i++) {
    const point = attacker(s, i, tail);
    if (!point) continue;
    ring(c, point, sweepRadius, '#bd9cff61', 2);
    ghost(c, point, p.violet);
  }
  if (s.joined && s.tick - s.joined.tick < 18) {
    const t = (s.tick - s.joined.tick) / 18;
    const x = s.joined.x + (tail.x - s.joined.x) * t;
    const y = s.joined.y + (tail.y - s.joined.y) * t - Math.sin(Math.PI * t) * 22;
    if (distance({ x, y }, player) > 22) ghost(c, { x, y }, p.ink);
  }
  if (distance(player, tail) >= 19) ghost(c, tail, color);
  ring(c, tail, 16, color, 3);
  if (danger) ring(c, tail, 20 + Math.sin(s.tick * .24) * 3, p.hot, 2);
  if (s.souls < 3 || danger) pop(c, tail, 0, danger ? '护尾！' : '队尾', color);
  return danger;
}
