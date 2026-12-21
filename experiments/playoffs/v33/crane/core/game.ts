import { Action, Pointer, opening, type Round, type Rules } from '../../core/types';

export const goal = 10, stock = 14, limit = 45 * 60;
export const half = 72, height = 42, deckY = 338, gravity = .43;
export const precision = 11, slip = 60, reload = 88;
export type Cargo = { x: number; y: number; vx: number; vy: number };
type Wreck = Cargo & { spin: number; angle: number };
type Load = { index: number; offset: number };
type Impact = { x: number; y: number; age: number; text: string; good: boolean };
export type State = Round & {
  seed: number; prev: number; used: number; cooldown: number;
  flight: Cargo | null; wrecks: readonly Wreck[]; impact: Impact | null;
  // Box centres relative to the moving ship, ordered from the deck upwards.
  stack: readonly number[]; lean: number; speed: number; load: Load;
  camera: number; slide: number; settling: number; stable: number;
};

export function ship(seed: number, frame: number) {
  const t = frame * (seed % 2 ? .022 : .018) + seed * 2.1;
  return 400 + 64 * Math.sin(t) + 13 * Math.sin(t * 1.8 + .7);
}

export function centre(s: State, i = s.stack.length - 1) {
  return ship(s.seed, s.frame) + (s.stack[i] ?? 0) + s.lean * (i + 1);
}

// The hoist runs on an arc. The cargo keeps both components of its velocity.
export function hook(s: State): Cargo {
  const k = (s.used * 3 + s.seed) % 5;
  const rate = .022 + k * .00165;
  const a = s.frame * rate + (s.seed % 2 ? 1.5 : -1.6) + s.used * .63;
  const reach = 220 + 9 * (k - 2);
  const sin = Math.sin(a), cos = Math.cos(a);
  return { x: 400 + reach * sin, y: 150 - 34 * sin * sin - deckY - s.camera,
    vx: reach * rate * cos, vy: -68 * rate * sin * cos };
}

// Vertical positions refer to the bottom edge, with zero at the deck.
export function flightTime(b: Cargo, layers: number) {
  return (Math.sqrt(b.vy * b.vy + 2 * gravity * (-layers * height - b.y)) - b.vy) / gravity;
}

// Each joint carries the mass of every box above it. A counterweight can
// move that combined centre back inboard even after the joint starts slipping.
function weakest(stack: readonly number[], lean: number): Load {
  let total = 0, offset = 0, index = 0;
  for (let i = stack.length - 1; i >= 0; i--) {
    total += stack[i]!;
    const n = stack.length - i;
    const d = total / n - (stack[i - 1] ?? 0) + lean * (n + 1) / 2;
    if (Math.abs(d) > Math.abs(offset)) { offset = d; index = i; }
  }
  return { index, offset };
}

function spill(s: State, index: number, direction: number) {
  const pieces = s.wrecks.slice();
  for (let i = index; i < s.stack.length; i++) {
    pieces.push({ x: centre(s, i), y: -i * height, vx: direction * (2.2 + (i - index) * .6),
      vy: -1.7, spin: direction * .065, angle: 0 });
  }
  s.impact = { x: centre(s, index), y: -index * height, age: 0,
    text: index + 1 < s.stack.length ? '偏载倒塌' : '滑落', good: false };
  s.wrecks = pieces;
  s.stack = s.stack.slice(0, index);
  s.load = weakest(s.stack, s.lean);
  s.slide = s.settling = 0;
  s.sound = 'hurt';
}

function balance(s: State, drift: number) {
  const n = s.stack.length;
  if (!n) { s.lean = s.speed = 0; return; }
  const bias = s.load.offset * .033 - drift * .45;
  s.speed = (s.speed + (bias - s.lean) * .018) * .951;
  s.lean += s.speed;
  if (s.settling) {
    const moved = s.stack.slice();
    moved[n - 1] = moved[n - 1]! + s.slide;
    s.slide *= .62;
    s.stack = moved;
  }
  s.load = weakest(s.stack, s.lean);
  const { index, offset } = s.load;
  const excess = Math.abs(offset) - slip;
  if (excess > 0) {
    const dx = Math.sign(offset) * (.012 + excess * .0027);
    s.stack = s.stack.map((x, i) => i >= index ? x + dx : x);
    if (Math.abs(offset) >= half + 6) { spill(s, index, Math.sign(offset)); return; }
  }
  if (!s.settling || --s.settling) return;
  const delta = centre(s) - centre(s, n - 2);
  const exact = n > 1 && Math.abs(delta) <= precision;
  s.hits++;
  s.score += exact ? 200 : 100;
  if (exact) { s.special++; s.speed *= .32; }
  s.sound = exact ? 'chain' : 'hit';
  s.impact = { x: centre(s), y: -(n - 1) * height, age: 0,
    text: exact ? '精准叠放 +200' : '落稳 +100', good: true };
}

function drop(s: State, b: Cargo, drift: number) {
  const n = s.stack.length, y = -n * height;
  const nextY = b.y + b.vy + gravity / 2;
  if (nextY < y) {
    s.flight = { x: b.x + b.vx, y: nextY, vx: b.vx, vy: b.vy + gravity };
    return;
  }
  const x = b.x + b.vx * flightTime(b, n);
  const dx = x - centre(s);
  s.flight = null;
  s.cooldown = reload;
  if (Math.abs(dx) > half) {
    const edge = Math.abs(dx) < half * 2;
    const dir = Math.sign(dx);
    s.wrecks = [...s.wrecks, { x, y, vx: edge ? dir * 3 : b.vx, vy: edge ? -1.5 : b.vy,
      spin: dir * (edge ? .076 : .02), angle: 0 }];
    s.impact = { x, y, age: 0, text: edge ? '擦边滑落' : '落空', good: false };
    s.sound = 'hurt';
    if (edge) s.speed += dir * .24;
    return;
  }
  s.stack = [...s.stack, x - ship(s.seed, s.frame) - (n + 1) * s.lean];
  s.slide = (b.vx - drift) * .42;
  s.speed += dx * .009 + s.slide * .042;
  s.settling = 10;
  s.load = weakest(s.stack, s.lean);
  s.sound = 'kick';
}

export const rules: Rules<State> = {
  init: seed => ({ ...opening, seed, prev: 0, used: 0, cooldown: 0, flight: null, wrecks: [],
    impact: null, stack: [], lean: 0, speed: 0, load: { index: 0, offset: 0 },
    camera: 0, slide: 0, settling: 0, stable: 0 }),
  step(old, input) {
    if (old.end) return old;
    const prev = input.mask & (Action | Pointer);
    const s: State = { ...old, prev, frame: old.frame + 1, sound: null,
      cooldown: Math.max(0, old.cooldown - 1) };
    if (old.impact) s.impact = old.impact.age < 52 ? { ...old.impact, age: old.impact.age + 1 } : null;
    if (old.wrecks.length) {
      s.wrecks = old.wrecks.filter(w => w.y + old.camera < 220).map(w => ({ ...w,
        x: w.x + w.vx, y: w.y + w.vy + gravity / 2, vy: w.vy + gravity, angle: w.angle + w.spin }));
    }
    if (prev && !old.prev && !old.flight && !old.cooldown && old.used < stock) {
      s.flight = hook(old);
      s.used++;
    }
    const drift = ship(s.seed, s.frame) - ship(s.seed, old.frame);
    balance(s, drift);
    if (s.flight) drop(s, s.flight, drift);
    s.camera += (s.stack.length * height - s.camera) * .088;
    const steady = s.stack.length >= goal && !s.settling && Math.abs(s.load.offset) <= slip;
    s.stable = steady ? old.stable + 1 : 0;
    const won = s.stable >= 36;
    const spent = !s.flight && !s.settling && stock - s.used + s.stack.length < goal;
    if (won || s.frame >= limit || (spent && s.cooldown < reload - 36) ||
        (s.used === stock && !s.flight && !s.cooldown && !steady)) {
      s.end = { won, title: won ? '满载出港' : s.frame >= limit ? '装船时间到' : '剩余货箱不足',
        detail: `船上 ${s.stack.length} / ${goal} 层 · 精准叠放 ${s.special} 次` };
      if (won) s.sound = 'win';
    }
    return s;
  },
};
