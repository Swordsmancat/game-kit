import { Action, Pointer, opening } from '../../core/types';
import type { Rules, Round } from '../../core/types';

export type Dock = { left: number; right: number; y: number; gold: number };
export type State = Round & {
  docks: readonly Dock[];
  dock: number;
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  held: boolean;
  grace: number;
  buffer: number;
  boost: number;
  chain: number;
  flash: number;
  rings: number;
  rescue: number;
};

export const sea = 392, goldRadius = 36, run = 4.5, rescueTime = 48;
const jumpWindow = 8, foot = 7;

// Each leg returns to the same height so the order can change between runs.
type Leg = readonly [gap: number, heightY: number, width: number, target: number][];
const inlet: Leg = [
  [106, 310, 338, 116], [140, 282, 304, 92], [184, 322, 296, 104],
  [122, 260, 314, 74], [160, 268, 278, 122], [210, 300, 326, 108],
];
const channel: Leg = [
  [168, 294, 320, 114], [114, 238, 274, 80], [148, 334, 246, 96],
  [224, 330, 322, 78], [98, 256, 292, 84], [234, 300, 304, 104],
];
const ships: Leg = [
  [135, 250, 302, 92], [258, 330, 280, 90], [176, 302, 254, 76],
  [104, 246, 270, 92], [120, 316, 250, 70], [196, 300, 332, 80],
];
const narrows: Leg = [
  [242, 328, 284, 92], [128, 270, 266, 76], [172, 244, 302, 72],
  [136, 332, 246, 80], [180, 306, 278, 88], [212, 300, 372, 88],
];

function course(seed: number) {
  const docks: Dock[] = [{ left: 0, right: 412, y: 300, gold: 0 }];
  const legs = seed % 2 ? [channel, narrows, inlet, ships] : [inlet, ships, channel, narrows];
  let edge = docks[0]!.right;
  for (const leg of legs) {
    for (const [gap, y, width, target] of leg) {
      const left = edge + gap;
      edge = left + width;
      docks.push({ left, right: edge, y, gold: left + target });
    }
  }
  return docks;
}

function land(s: State, index: number, dock: Dock) {
  s.grounded = true;
  s.y = dock.y;
  s.vy = 0;
  s.grace = jumpWindow;
  if (index === s.dock) return;
  s.dock = index;
  s.hits++;
  s.flash = 30;
  if (Math.abs(s.x - dock.gold) <= goldRadius) {
    s.special++;
    s.chain++;
    s.boost = 30;
    s.score += 100 + 50 * s.chain;
    s.sound = 'chain';
  } else {
    s.chain = 0;
    s.score += 100;
    s.sound = 'hit';
  }
  if (index === s.docks.length - 1) {
    s.sound = 'win';
    s.end = { won: true, title: '冲上终点码头！', detail: `安全落地 ${s.hits} 次 · 精准 ${s.special} 次 · 剩余救生圈 ${s.rings}` };
  }
}

function advance(s: State) {
  const dock = s.docks[s.dock]!;
  if (s.rescue) {
    // Reel back to the takeoff deck. A rescue never advances the route.
    s.x += (dock.left + 52 - s.x) / s.rescue;
    const t = 1 - --s.rescue / rescueTime;
    s.y = sea + (dock.y - sea) * t - 480 * t * (1 - t);
    if (!s.rescue) land(s, s.dock, dock);
    return;
  }

  if (s.buffer && s.grace) {
    s.grounded = false;
    s.vy = -9.4;
    s.buffer = s.grace = s.boost = s.flash = 0;
    s.sound = 'jump';
  }
  s.x += run + (s.boost ? 2 : 0);
  if (s.boost) s.boost--;
  if (s.grounded) {
    if (s.x <= dock.right + foot) return;
    s.grounded = false;
    s.boost = 0;
  }

  const oldY = s.y;
  if (s.grace) {
    s.grace--;
    s.vy += 0.4;
  } else if (s.held) {
    s.vy = Math.min(2.1, s.vy + 0.38);
  } else {
    s.vy = Math.min(12, Math.max(4, s.vy) + 1);
  }
  s.y += s.vy;
  for (let i = s.dock; i < s.docks.length; i++) {
    const d = s.docks[i]!;
    if (d.left - foot > s.x) break;
    if (d.right + foot >= s.x && oldY <= d.y && s.y >= d.y) {
      land(s, i, d);
      return;
    }
  }
  if (s.y < sea) return;
  s.y = sea;
  s.vy = s.chain = s.flash = 0;
  s.sound = 'hurt';
  if (s.rings) {
    s.rings--;
    s.rescue = rescueTime;
  } else {
    s.end = { won: false, title: '救生圈用完了', detail: `抵达第 ${s.dock} 座浮台 · 按住飞过缺口，靠近金区再松手` };
  }
}

export const rules: Rules<State> = {
  init(seed) {
    const docks = course(seed);
    return { ...opening, docks, dock: 0, x: 134, y: docks[0]!.y, vy: 0, grounded: true,
      held: false, grace: jumpWindow, buffer: 0, boost: 0, chain: 0, flash: 0, rings: 3, rescue: 0 };
  },
  step(state, input) {
    if (state.end) return state;
    const held = !!(input.mask & (Action | Pointer));
    const s: State = { ...state, frame: state.frame + 1, held, sound: null,
      buffer: held && !state.held ? jumpWindow : Math.max(0, state.buffer - 1),
      flash: Math.max(0, state.flash - 1) };
    advance(s);
    if (!s.end && s.frame >= 3600) {
      s.end = { won: false, title: '潮水淹没了码头', detail: `已到达 ${s.dock} / ${s.docks.length - 1} 座浮台` };
    }
    return s;
  },
};
