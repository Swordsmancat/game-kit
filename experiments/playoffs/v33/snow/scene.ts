import { Down, Left, Right, Up } from '../core/types';
import { label, palette as p, type View } from '../view';
import { destination, directions, drift, streams, type Snow } from './turn';

type Mode = 'stops' | 'tail' | 'floes';
const info = {
  stops: ['遇客急停', '接走后直滑穿过', '一次送回多只'],
  tail: ['每步一格', '空走可踩黄结', '踏进让开的队尾'],
  floes: ['先冲两格', '再漂向金色浪圈', '截住漂来的冰盘'],
} as const;
const X = (i: number) => 57 + (i % 7) * 76;
const Y = (i: number) => 73 + Math.floor(i / 7) * 76;
const orange = '#ff8544';
const dark = '#122337';

export function scene<S extends Snow>(mode: Mode): View<S> {
  const [rule, hint, signature] = info[mode];
  return {
    goal: '在步数用完前，把所有企鹅送到金色营灯。',
    controls: `四向划动、按方向键或点按钮，${rule}。`,
    buttons: [{ label: '上', mask: Up }, { label: '下', mask: Down }, { label: '左', mask: Left }, { label: '右', mask: Right }],
    draw(c, s) {
      c.save();
      c.fillStyle = p.bg;
      c.fillRect(0, 0, 800, 450);
      c.lineJoin = c.lineCap = 'round';
      function oval(x: number, y: number, a: number, b: number, color: string, stroke = 0) {
        c.beginPath(); c.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
        if (stroke) { c.strokeStyle = color; c.lineWidth = stroke; c.stroke(); }
        else { c.fillStyle = color; c.fill(); }
      }
      function path(color: string, width: number, ...coords: number[]) {
        c.beginPath(); c.moveTo(coords[0]!, coords[1]!);
        for (let i = 2; i < coords.length; i += 2) c.lineTo(coords[i]!, coords[i + 1]!);
        if (width) { c.strokeStyle = color; c.lineWidth = width; c.stroke(); }
        else { c.fillStyle = color; c.fill(); }
      }
      function bird(x: number, y: number, scale: number) {
        c.save(); c.translate(x, y); c.scale(scale, scale);
        oval(0, 18, 15, 4, p.gold);
        path(dark, 7, -20, 6, 0, -5, 20, 6);
        oval(0, 0, 15, 20, dark); oval(0, 6, 11, 11, p.ink);
        for (const d of [-1, 1]) {
          oval(d * 5, -7, 6, 7, p.ink); oval(d * 5, -7, 2, 3, p.bg);
        }
        path(p.gold, 0, -5, -4, 5, -4, 0, 0);
        path(p.hot, 4, -13, 0, 12, 0, 17, 8);
        c.restore();
      }
      function arrow(a: number, b: number, distance: number, color: string) {
        c.save(); c.translate(X(a), Y(a)); c.rotate(Math.atan2(Y(b) - Y(a), X(b) - X(a)));
        path(color, 4, distance - 6, -6, distance, 0, distance - 6, 6);
        c.restore();
      }
      const aurora = c.createLinearGradient(0, 0, 550, 0);
      aurora.addColorStop(0, p.mint); aurora.addColorStop(.55, p.sky); aurora.addColorStop(1, p.violet);
      c.strokeStyle = aurora; c.lineWidth = 3; c.beginPath(); c.roundRect(16, 32, 538, 386, 12); c.stroke();
      for (let i = 0; i < 35; i++) {
        c.fillStyle = i % 2 ? '#326083' : '#32597a';
        c.fillRect(X(i) - 37, Y(i) - 37, 74, 74);
      }
      if (mode === 'floes') {
        for (const loop of streams) for (const i of loop) {
          const to = drift[i]!;
          path('#4886a7', 6, X(i), Y(i), X(to), Y(to));
          arrow(i, to, 41, '#99d3f4');
        }
        for (const i of s.waiting) {
          const to = drift[i]!;
          oval(X(to), Y(to), 27, 22, p.gold, 3);
          oval(X(to), Y(to), 20, 15, p.gold, 1.5);
        }
      }
      for (const i of s.rocks) {
        const x = X(i), y = Y(i);
        path(p.line, 0, x - 29, y + 21, x - 20, y - 10, x, y - 25, x + 22, y - 9, x + 30, y + 21);
        path(p.muted, 0, x - 27, y + 14, x - 20, y - 10, x, y - 25, x + 17, y - 12, x - 6, y - 1);
        path(p.ink, 0, x - 20, y - 10, x, y - 25, x + 17, y - 12, x, y - 15);
      }
      const x = X(s.position), y = Y(s.position);
      for (const d of [-5, 5]) {
        const dx = X(s.from) === x ? d : 0, dy = dx ? 0 : d;
        if (s.frame) path('#c9e5f7', 2, X(s.from) + dx, Y(s.from) + dy, x + dx, y + dy);
      }
      const cx = X(s.camp), cy = Y(s.camp);
      oval(cx, cy, 33, 33, '#ffcd6444'); oval(cx, cy, 32, 32, p.gold, 2);
      path(p.gold, 0, cx - 26, cy - 4, cx, cy - 28, cx + 26, cy - 4, cx + 19, cy - 4, cx + 19, cy + 20, cx - 19, cy + 20, cx - 19, cy - 4);
      if (s.position !== s.camp) label(c, '营', cx, cy + 3, 22, dark);
      for (const i of s.waiting) {
        const a = X(i), b = Y(i);
        if (mode === 'floes') oval(a, b + 16, 23, 8, p.ink);
        if (mode === 'stops') for (const d of [-1, 1]) oval(a + d * 8, b + 24, 4, 6, p.sky);
        bird(a, b - 4, 1);
      }
      let prev = s.position;
      for (const i of s.train) {
        path(s.end && !s.end.won ? p.hot : p.ink, 5, X(prev), Y(prev), X(i), Y(i));
        prev = i;
      }
      for (const i of s.train) {
        const a = X(i), b = Y(i);
        path(orange, 7, a - 17, b + 13, a + 17, b + 13);
        bird(a, b - 4, .78);
        if (i === prev) {
          oval(a, b, 29, 29, p.gold, 3);
          path(p.gold, 0, a - 12, b + 19, a + 12, b + 33, a + 12, b + 19, a - 12, b + 33);
        }
      }
      if (!s.end) for (const d of directions) {
        const to = destination(s, d);
        if (to < 0) continue;
        const tail = s.train.length > 0 && to === prev;
        if (tail) {
          oval(X(to), Y(to), 24, 24, p.mint, 2);
          const future = s.train[s.train.length - 2] ?? s.position;
          oval(X(future), Y(future) + 25, 9, 5, p.gold, 2);
        }
        arrow(s.position, to, 36, tail ? p.gold : p.mint);
      }
      if (s.signature && mode === 'floes') {
        const source = drift.indexOf(s.position);
        for (const k of [.42, .52]) oval(x + (X(source) - x) * k, y + (Y(source) - y) * k, 8, 4, p.ink, 2);
      }
      oval(x, y + 16, 23, 7, dark);
      path(orange, 0, x - 23, y - 7, x + 23, y - 7, x + 16, y + 14, x - 18, y + 14);
      path(p.ink, 4, x - 20, y + 17, x + 16, y + 17, x + 23, y + 11);
      if (s.aboard && mode !== 'tail') bird(x, y - 14, .73);
      else path(p.gold, 5, x - 15, y - 7, x - 15, y - 17, x - 7, y - 17);
      label(c, '车', x, y + 4, 16, dark);
      label(c, `剩 ${s.left} 步`, 675, 59, 32, s.left <= 3 ? p.hot : p.ink);
      label(c, `到家  ${s.home} / ${s.home + s.aboard + s.waiting.length}`, 675, 114, 24, p.gold);
      label(c, `车上  ${s.aboard} 只`, 675, 153, 23, p.ink);
      path(p.line, 2, 581, 190, 769, 190);
      label(c, rule, 675, 228, 24, p.mint);
      label(c, hint, 675, 267, 20, p.ink);
      path(p.line, 2, 581, 305, 769, 305);
      const result = s.delivered ? `送回 ${s.delivered} 只` : s.picked ? `接到 ${s.picked} 只` : s.frame ? '空走一步' : '四向划动';
      label(c, result, 675, 351, 24, s.delivered || s.picked ? p.gold : p.muted);
      if (s.signature) label(c, signature, 675, 391, 20, p.mint);
      else if (mode === 'tail') label(c, '接客时队尾不动', 675, 391, 19, p.muted);
      else if (mode === 'floes') label(c, '沿途也能接客', 675, 391, 19, p.muted);
      c.restore();
    },
  };
}
