import { bends } from './core/bends';
import { behind, ends, landing, turns, walk, type Crossing, type Direction } from './core/crossing';
import { paintRiver, flow } from './art/river';
import { drawOtter } from './art/otter';
import { bundle, plank, stone } from './art/banks';

export interface Point { x: number; y: number }
export interface Move {
  before: Crossing;
  route: number[];
  laid: boolean;
  begin: number;
  follow: number;
  duration: number;
}

export function motion(before: Crossing, after: Crossing): Move {
  const route = walk(after.spans, before.pup, after.pup)!;
  const laid = after.spans !== before.spans;
  const follow = laid ? 380 : 135;
  return { before, route, laid, follow, begin: performance.now(), duration: Math.max(laid ? 410 : 295, follow + 210 * (route.length - 1)) };
}

const tau = Math.PI * 2;
const unit = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const heart = new Path2D('M0 6C-22 -5 -6 -18 0 -10C6 -18 22 -5 0 6');
const paw = new Path2D('M-8 4Q0 -6 8 4Q13 12 3 10Q0 9 -3 10Q-13 12 -8 4');
for (const [x, y] of [[-11,-3],[-4,-9],[4,-9],[11,-3]] as const) {
  paw.moveTo(x+3, y);
  paw.ellipse(x, y, 3, 4.2, -x/24, 0, tau);
  paw.closePath();
}

export function createScene(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d', { alpha: false })!;
  const paper = document.createElement('canvas');
  const points = new Map<number, Point>();
  let size = 1, w = 0, h = 0, facing = 1, currentLevel = -1;
  const at = (id: number) => points.get(id)!;
  const around = (p: Point) => { g.save(); g.translate(p.x, p.y); g.scale(size, size); };

  function layout(level: number, top: number, foot: number) {
    const dpr = Math.min(2, window.devicePixelRatio);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
      paper.width = canvas.width = Math.round(w * dpr);
      paper.height = canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const water = paper.getContext('2d')!;
      water.scale(dpr, dpr);
      paintRiver(water, w, h);
    }
    const { rocks, home, start } = bends[level]!;
    const cols = Math.max(...rocks.map(id => id % 10));
    const rows = Math.max(...rocks.map(id => Math.floor(id / 10)));
    const room = foot - top;
    const dx = Math.min(w * (w < h ? 0.9 : 0.86) / (cols + 0.75), h * 0.414, 360);
    const dy = Math.min(room / (rows + 1.22), w * 0.315, 258);
    size = Math.min(dx / 165, dy / 146, h / 425, 2.3);
    if (level !== currentLevel) {
      facing = start % 10 <= home % 10 ? 1 : -1;
      currentLevel = level;
    }
    points.clear();
    for (const id of rocks) points.set(id, {
      x: w / 2 + (id % 10 - cols / 2) * dx,
      y: top + (room - dy * rows) / 2 + Math.floor(id / 10) * dy + 30 * size,
    });
  }

  function link(a: number, b: number, t: number, echo = false) {
    const p = at(a), q = at(b);
    around(p);
    g.rotate(Math.atan2(q.y - p.y, q.x - p.x));
    if (echo) g.globalAlpha = 0.55;
    plank(g, Math.hypot(q.x - p.x, q.y - p.y) / size, t, echo);
    g.restore();
  }

  // A low skipping arc for the pup makes the use of each board visible.
  function actor(pup: boolean, a: number, b: number, t: number, time: number, startTogether: boolean, together: boolean, happy: boolean) {
    const p = at(a), q = at(b);
    const stride = pup ? -24 : 11;
    const x = mix(p.x + (startTogether ? stride : 0)*size, q.x + (together ? stride : 0)*size, t);
    const y = mix(p.y, q.y, t) + (pup ? 6 : 3)*size;
    const air = a === b ? 0 : 4*t*(1-t);
    if (!pup && p.x !== q.x) facing = Math.sign(q.x - p.x);
    const face = pup ? (a === b || t >= 1 ? 1 : Math.sign(q.x - p.x) || facing) : happy ? -1 : facing;
    g.save();
    g.translate(x, y);
    g.scale(size, size);
    g.fillStyle = '#533a344a';
    g.beginPath();
    g.ellipse(0, 0, (pup ? 16 : 24)*(1-air*0.3), pup ? 5 : 8, 0, 0, tau);
    g.fill();
    g.translate(0, -air*(pup ? 9 : 47));
    g.scale(face * (pup ? 0.62 : 0.94), pup ? 0.62 : 0.94);
    drawOtter(g, pup, time, air, happy);
    g.restore();
  }

  function paint(s: Crossing, move: Move | undefined, now: number, hover?: Direction, guide?: Direction) {
    const time = now * 0.001, ms = move ? now - move.begin : 0;
    const { rocks, home } = bends[s.level]!;
    g.drawImage(paper, 0, 0, w, h);
    flow(g, w, h, time);
    const focus = guide ?? hover;
    const ghost = !move && focus ? behind(s, focus) : undefined;
    if (ghost !== undefined) link(s.big, ghost, 1, true);
    for (const span of s.spans) {
      const [a, b] = ends(span);
      if (move?.laid && span === s.spans.at(-1)) {
        const from = move.before.big;
        link(from, a + b - from, unit((ms - 35) / 310));
      } else link(a, b, 1);
    }
    for (const id of rocks) {
      around(at(id));
      stone(g, id, id === home, time, id === home && rocks.includes(home - 10));
      g.restore();
    }
    if (!move && s.phase === 'playing') {
      for (const dir of turns) {
        const dest = landing(s, dir);
        if (dest === undefined) continue;
        const lead = focus === dir;
        around(at(dest));
        const pulse = 2 * Math.sin(time * 4);
        g.beginPath();
        g.ellipse(0, -1, 54 + pulse, 27 + pulse/2, 0, 0, tau);
        g.lineWidth = Math.max(7, 3 / size);
        g.strokeStyle = '#22635cbd';
        g.stroke();
        g.lineWidth = lead ? 5 : Math.max(3.4, 2 / size);
        g.strokeStyle = lead ? '#ffd549' : '#ffffd7';
        g.shadowColor = '#e5ff88';
        g.shadowBlur = lead ? 14 : 4;
        g.stroke();
        g.shadowBlur = 0;
        if (s.pup !== dest) {
          g.save();
          g.translate(0, dest === home ? 8 : -6);
          g.scale(1.08, dest === home ? 0.77 : 0.96);
          g.strokeStyle = '#fffce2'; g.lineWidth = 3.2;
          g.stroke(paw);
          g.fillStyle = lead ? '#ce5520' : '#24695b';
          g.fill(paw);
          g.restore();
        }
        if (lead || (s.level === 0 && !focus && dir === 'R')) {
          g.translate(0, (dest === home ? (rocks.includes(home-10) ? -94 : -117) : -48) + pulse * 1.7);
          g.fillStyle = '#ffbc36';
          g.strokeStyle = '#fffbd3';
          g.lineWidth = 2.4;
          g.lineJoin = 'round';
          g.beginPath();
          g.moveTo(-11, -7); g.lineTo(0, -3); g.lineTo(11, -7); g.lineTo(0, 8); g.closePath();
          g.stroke(); g.fill();
        }
        g.restore();
      }
    }
    const happy = s.phase === 'home' && !move;
    const before = move?.before ?? s;
    const wasPair = before.big === before.pup, pair = s.big === s.pup;
    const progress = move ? unit(ms/285) : 1;
    actor(false, before.big, s.big, progress, time, wasPair, pair, happy);
    if (move && move.route.length > 1) {
      const r = Math.max(0, (ms - move.follow)/210);
      const i = Math.min(Math.floor(r), move.route.length - 2);
      actor(true, move.route[i]!, move.route[i+1]!, unit(r-i), time, i === 0 && wasPair, pair && i === move.route.length-2, false);
    } else actor(true, s.pup, s.pup, progress, time, wasPair, pair, happy);
    for (const id of s.stock) {
      around(at(id));
      bundle(g);
      g.restore();
    }
    if (move?.laid && ms < 355) {
      around(at(before.big));
      g.globalAlpha = 1 - unit(ms / 145);
      bundle(g);
      g.globalAlpha = 1 - unit(ms/355);
      g.fillStyle = '#fff5b3';
      for (let i = 0; i < 11; i++) {
        const a = i*2.4, d = ms * 0.15;
        g.beginPath();
        g.arc(Math.cos(a)*d, 6 + Math.sin(a)*d - 15*Math.sin(ms/120), 1 + i%3, 0, tau);
        g.fill();
      }
      g.restore();
    }
    if (happy) {
      around(at(home));
      for (let i = 0; i < 3; i++) {
        const p = (time*0.61 + i/3)%1;
        g.save();
        g.translate(32 - i*33, -63 - p*65);
        g.globalAlpha = Math.sin(p*Math.PI);
        g.fillStyle = '#ff6548'; g.strokeStyle = '#fff2bc'; g.lineWidth = 3;
        g.stroke(heart); g.fill(heart);
        g.restore();
      }
      g.restore();
    }
  }
  return { layout, paint, at, scale: () => size };
}
