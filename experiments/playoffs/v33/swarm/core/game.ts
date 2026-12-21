import { Down, Left, Pointer, Right, Up, opening } from '../../core/types';
import type { Input, Round, Rules } from '../../core/types';

export const duration = 32 * 60, choiceTime = 195, maxHp = 5;
export const field = { left: 22, right: 778, top: 76, bottom: 428 };
export const dangerRadius = 67;
export const costs = [3, 8, 16, 26];
export const cards = [
  { x: 68, key: Left, label: '左' }, { x: 416, key: Right, label: '右' },
];
export const cardY = 155, cardW = 316, cardH = 132;
type Skill = 'split' | 'pulse' | 'rapid' | 'arc';
export const names = { split: '分裂箭', pulse: '震荡波', rapid: '连射', arc: '闪电链' };
const pairs = [['split', 'pulse'], ['rapid', 'arc']] as const;
export function options(s: State) {
  return pairs[(s.special + (s.seed & 1)) % 2]!;
}
export type Point = { x: number; y: number };
type Enemy = Point & { kind: 'drone' | 'guard' | 'rush'; hp: number; r: number; speed: number; age: number; flash: number };
type Shot = Point & { dx: number; dy: number; life: number };
type Effect = Point & { kind: 'zap' | 'burst' | 'ring' | 'loot' | 'strike'; life: number; radius: number; to?: Point };
export interface State extends Round {
  seed: number; tick: number; spawned: number; prev: number; lift: boolean;
  player: Point; hp: number; invul: number; enemies: Enemy[]; shots: Shot[];
  drops: Point[]; effects: Effect[]; storm: (Point & { delay: number }) | null;
  xp: number; choice: number; skills: Record<Skill, number>; gained: Skill | null; banner: number;
  upgrades: readonly { skill: string; automatic: boolean }[];
  reload: number; pulse: number;
}

function dist(a: Point, b: Point) { return Math.hypot(a.x - b.x, a.y - b.y); }
function enemy(x: number, y: number, kind: Enemy['kind'], tick: number): Enemy {
  const heavy = kind === 'guard', fast = kind === 'rush';
  return { x, y, kind, hp: heavy ? 3 : 1, r: heavy ? 16 : fast ? 9 : 12,
    speed: (heavy ? 0.82 : fast ? 2.08 : 1.18) + 0.11 * Math.floor(tick / 480), age: 0, flash: 0 };
}
function init(seed: number): State {
  const enemies: Enemy[] = [];
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4 + seed * 0.81;
    const d = i < 3 ? 91 + i * 26 : 181;
    const e = enemy(400 + Math.cos(angle) * d * (i < 3 ? 1 : 1.43), 252 + Math.sin(angle) * d,
      i === 4 + (seed & 1) ? 'guard' : 'drone', 0);
    e.age = 30;
    enemies.push(e);
  }
  return { ...opening, seed, tick: 0, spawned: 0, prev: 0, lift: false, upgrades: [],
    player: { x: 400, y: 252 }, hp: maxHp, invul: 0, enemies, shots: [], drops: [], effects: [], storm: null,
    xp: 0, choice: 0, skills: { split: 0, pulse: 0, rapid: 0, arc: 0 }, gained: null, banner: 0, reload: 0, pulse: 0 };
}
function spawn(s: State) {
  const phase = Math.floor(s.tick / 480);
  const interval = phase === 0 ? 15 : phase === 1 ? 11 : phase === 2 ? 9 : 6;
  if (s.tick % interval !== 0 || s.enemies.length >= 80) return;
  const i = s.spawned++;
  // Each wave brings small groups from the same side, then rotates the approach.
  const side = (Math.floor(i / (phase >= 2 ? 4 : 2)) * 3 + s.seed) & 3;
  const along = ((i * 383 + s.seed * 173) % 997) / 997;
  const x = side === 0 ? 10 : side === 2 ? 790 : 16 + along * 768;
  const y = side === 1 ? 64 : side === 3 ? 440 : 70 + along * 364;
  const group = (i + s.seed * 3) % 10;
  const heavy = group < (phase === 0 ? 1 : 2 + (s.seed & 1));
  const rush = group >= (phase === 0 ? 8 : phase === 1 ? 7 : 6 - phase + (s.seed & 1));
  s.enemies.push(enemy(x, y, heavy ? 'guard' : rush ? 'rush' : 'drone', s.tick));
}
function move(s: State, input: Input) {
  const { mask, x, y } = input, p = s.player;
  const touch = (mask & Pointer) && !s.lift;
  const dx = touch ? x - p.x : Number(!!(mask & Right)) - Number(!!(mask & Left));
  const dy = touch ? y - p.y : Number(!!(mask & Down)) - Number(!!(mask & Up));
  const d = Math.hypot(dx, dy);
  if (!d) return;
  const factor = touch && d < 3.5 ? 1 : 3.5 / d;
  s.player = {
    x: Math.min(field.right, Math.max(field.left, p.x + dx * factor)),
    y: Math.min(field.bottom, Math.max(field.top, p.y + dy * factor)),
  };
}
function closest(s: State, p: Point, range: number, skip?: Enemy, second?: Enemy) {
  let best: Enemy | undefined;
  for (const e of s.enemies) {
    if (e.hp <= 0 || e === skip || e === second) continue;
    const d = dist(p, e);
    if (d < range) { range = d; best = e; }
  }
  return best;
}
function fire(s: State) {
  if (s.reload > 0) { s.reload--; return; }
  let first: Enemy | undefined, second: Enemy | undefined;
  for (let i = 0; i <= s.skills.split; i++) {
    const e = closest(s, s.player, Infinity, first, second);
    if (!e) break;
    if (i === 0) first = e;
    else second = e;
    const d = dist(s.player, e) || 1;
    s.shots.push({ ...s.player, dx: 11 * (e.x - s.player.x) / d, dy: 11 * (e.y - s.player.y) / d, life: 82 });
    s.reload = 16 - 4 * s.skills.rapid;
  }
}
function damage(s: State, e: Enemy, amount: number) {
  e.hp -= amount;
  e.flash = 7;
  if (e.hp > 0) return;
  s.hits++;
  s.score += e.kind === 'guard' ? 30 : 10;
  s.sound = s.sound ? 'chain' : 'hit';
  if (s.special < costs.length) {
    if (s.drops.length >= 64) s.drops.shift();
    s.drops.push({ x: e.x, y: e.y });
  }
  s.effects.push({ kind: 'burst', x: e.x, y: e.y, radius: e.r * 2, life: 14 });
}
function attack(s: State) {
  if (s.skills.pulse && --s.pulse <= 0) {
    const radius = s.skills.pulse === 1 ? 118 : 156;
    s.pulse = s.skills.pulse === 1 ? 86 : 64;
    s.effects.push({ ...s.player, kind: 'ring', radius, life: 14 });
    for (const e of s.enemies) if (dist(e, s.player) <= radius + e.r) damage(s, e, 2);
  }
  fire(s);
  let count = 0;
  for (const b of s.shots) {
    const x = b.x + b.dx, y = b.y + b.dy;
    const target = s.enemies.find(e => e.hp > 0 && Math.hypot(x - e.x, y - e.y) <= e.r + 5);
    if (target) {
      damage(s, target, 1);
      let last = target;
      for (let i = 0; i < s.skills.arc; i++) {
        const next = closest(s, last, 128, target, last);
        if (!next) break;
        s.effects.push({ kind: 'zap', x: last.x, y: last.y, to: next, radius: 0, life: 14 });
        damage(s, next, 1);
        last = next;
      }
    } else if (b.life > 1 && x > -5 && x < 805 && y > 45 && y < 455) {
      s.shots[count++] = { ...b, x, y, life: b.life - 1 };
    }
  }
  s.shots.length = count;
  s.enemies = s.enemies.filter(e => e.hp > 0);
}
function hurt(s: State) {
  if (s.invul > 0) return;
  s.hp--;
  s.invul = 72;
  s.sound = 'hurt';
}
function hazards(s: State, before: Point) {
  if (s.tick % (s.tick < 1440 ? 156 : 96) === 60) {
    // The first bolt teaches the warning. Later bolts lead runners and lock on the ground.
    const lead = s.tick === 60 ? 0 : 50;
    s.storm = {
      x: Math.min(field.right, Math.max(field.left, s.player.x + (s.player.x - before.x) * lead)),
      y: Math.min(field.bottom, Math.max(field.top, s.player.y + (s.player.y - before.y) * lead)),
      delay: 58,
    };
  }
  if (s.storm) {
    const { x, y, delay } = s.storm;
    if (delay > 1) s.storm = { x, y, delay: delay - 1 };
    else {
      if (dist(s.player, s.storm) <= dangerRadius) hurt(s);
      s.effects.push({ x, y, life: 14, kind: 'strike', radius: dangerRadius });
      s.storm = null;
    }
  }
  for (const e of s.enemies) {
    if (e.age >= 22 && dist(s.player, e) <= e.r + 10) hurt(s);
  }
}
function collect(s: State) {
  let count = 0;
  for (const g of s.drops) {
    const d = dist(s.player, g);
    if (d <= 19) {
      s.xp++;
      if (!s.sound) s.sound = 'pick';
      s.effects.push({ ...g, life: 14, radius: 18, kind: 'loot' });
    } else if (d < 66) {
      s.drops[count++] = { x: g.x + 8 * (s.player.x - g.x) / d, y: g.y + 8 * (s.player.y - g.y) / d };
    } else s.drops[count++] = g;
  }
  s.drops.length = count;
  const cost = costs[s.special];
  if (cost !== undefined && s.xp >= cost) s.choice = choiceTime;
}
function choose(s: State, input: Input, pressed: number) {
  s.choice--;
  const i = cards.findIndex(c => (pressed & c.key) || ((pressed & Pointer) && input.x >= c.x && input.x <= c.x + cardW &&
    input.y >= cardY && input.y <= cardY + cardH));
  if (i < 0 && s.choice > 0) return;
  const key = options(s)[i < 0 ? 0 : i]!;
  s.skills = { ...s.skills, [key]: s.skills[key] + 1 };
  s.gained = key;
  s.upgrades = [...s.upgrades, { skill: names[key], automatic: i < 0 }];
  s.banner = 78;
  s.choice = 0;
  s.xp -= costs[s.special]!;
  s.special++;
  if (s.special === costs.length) { s.drops = []; s.xp = 0; }
  s.lift = !!(input.mask & Pointer) && i >= 0;
  s.reload = 0;
  if (key === 'pulse') s.pulse = 0;
  s.sound = 'chain';
}
function step(old: State, input: Input): State {
  if (old.end) return old;
  const s: State = { ...old, frame: old.frame + 1, prev: input.mask, lift: old.lift && !!(input.mask & Pointer), sound: null };
  if (s.choice > 0) { choose(s, input, input.mask & ~old.prev); return s; }
  s.tick++;
  if (s.invul > 0) s.invul--;
  if (s.banner > 0) s.banner--;
  move(s, input);
  s.enemies = old.enemies.map(e => {
    const k = e.age < 22 ? 0 : e.speed / Math.max(1, dist(s.player, e));
    return { ...e, age: e.age + 1, flash: Math.max(0, e.flash - 1),
      x: e.x + k * (s.player.x - e.x), y: e.y + k * (s.player.y - e.y) };
  });
  s.effects = [];
  for (const fx of old.effects) if (fx.life > 1) s.effects.push({ ...fx, life: fx.life - 1 });
  s.shots = old.shots.slice();
  s.drops = old.drops.slice();
  spawn(s);
  attack(s);
  hazards(s, old.player);
  collect(s);
  if (!s.hp || s.tick >= duration) {
    const won = s.hp > 0;
    if (won) s.sound = 'win';
    s.choice = 0;
    s.end = { won, title: won ? '挺过风暴！' : '被风暴吞没',
      detail: `坚持 ${Math.floor(s.tick / 60)} 秒 · 击破 ${s.hits} · 升级 ${s.special} 次` };
  }
  return s;
}
export const rules: Rules<State> = { init, step };
