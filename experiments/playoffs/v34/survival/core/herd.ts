import type { Input } from '../../../v33/core/types';
import { rules } from '../../../v33/swarm/core/game';
import { advance, cue, distance, eliminate, type Point, type Swarm } from './swarm';

const spacing = 7;
export const capacity = 10, sweepRadius = 21, tailRadius = 12;
export interface Herd extends Swarm {
  mode: 'herd';
  track: Point[];
  souls: number;
  protectedFor: number;
  joined: (Point & { tick: number }) | null;
  bite: (Point & { tick: number; lost: number }) | null;
  sweep: (Point & { tick: number; kills: number }) | null;
  metrics: { recruited: number; longestTrain: number; tailBites: number; lost: number; trainKills: number };
}

export function herd(seed: number): Herd {
  const base = rules.init(seed);
  return { ...base, mode: 'herd', track: [base.player], souls: 0, protectedFor: 0, joined: null, bite: null, sweep: null,
    metrics: { recruited: 0, longestTrain: 0, tailBites: 0, lost: 0, trainKills: 0 } };
}

// Keep the bends the player actually walked. Standing still doesn't reel the train in.
export function spirit(s: Herd, position: number) {
  return s.track[Math.max(0, s.track.length - 1 - position * spacing)]!;
}

// Folded or newly recruited spirits need space to attack. The distance test
// matches the draw rule, so a stationary pile cannot shield the player.
export function attacker(s: Herd, position: number, tail: Point) {
  const point = spirit(s, position);
  return distance(s.player, point) >= 19 && distance(tail, point) >= 13 ? point : null;
}

function defend(s: Herd) {
  if (s.protectedFor) { s.protectedFor--; return 0; }
  if (!s.souls) return 0;
  const tail = spirit(s, s.souls);
  const bitten = s.enemies.some(e => e.age >= 22 && distance(e, tail) <= tailRadius + e.r);
  if (!bitten) return 0;
  const lost = Math.ceil(s.souls / 3);
  s.souls -= lost;
  s.protectedFor = 42;
  s.bite = { ...tail, tick: s.tick + 1, lost };
  return lost;
}

function sweep(s: Herd) {
  if (s.souls < 2 || !s.enemies.length) return 0;
  const tail = spirit(s, s.souls);
  let point = s.player;
  const kills = eliminate(s, e => {
    if (e.age < 22) return false;
    for (let i = 1; i < s.souls; i++) {
      const p = spirit(s, i);
      const dx = e.x - p.x, dy = e.y - p.y;
      if (dx * dx + dy * dy <= (sweepRadius + e.r) ** 2 && attacker(s, i, tail)) {
        point = p;
        return true;
      }
    }
    return false;
  });
  if (kills) s.sweep = { ...point, tick: s.tick + 1, kills };
  return kills;
}

// A tight turn tucks the tail back against the rider and breaks pursuit.
export function chasing(s: Herd, tail: Point, enemy: Swarm['enemies'][number]) {
  if (enemy.age < 22 || s.souls < 2 || distance(tail, s.player) < 45) return false;
  const d = distance(enemy, tail);
  return d > 8 && d < 210 && d < distance(enemy, s.player);
}

function pursue(s: Herd) {
  const tail = spirit(s, s.souls);
  for (const e of s.enemies) {
    if (!chasing(s, tail, e)) continue;
    const d = distance(e, tail);
    e.x += (tail.x - e.x) * 4.5 / d;
    e.y += (tail.y - e.y) * 4.5 / d;
  }
}

export function procession(s: Herd, input: Input) {
  const before = s.hits;
  const lost = defend(s);
  const kills = sweep(s);
  advance(s, input);
  if (distance(s.player, s.track.at(-1)!) >= 3) {
    s.track = s.track.slice(-capacity * spacing);
    s.track.push(s.player);
  }
  const recruits = Math.min(capacity - s.souls, s.hits - before);
  s.souls += recruits;
  if (s.souls >= 2) pursue(s);
  if (recruits) {
    const burst = s.effects.find(e => e.kind === 'burst' && e.life === 14)!;
    s.joined = { x: burst.x, y: burst.y, tick: s.tick };
  }
  s.special += kills;
  if (lost || recruits || kills) {
    const m = s.metrics;
    s.metrics = { recruited: m.recruited + recruits, longestTrain: Math.max(m.longestTrain, s.souls),
      tailBites: m.tailBites + Number(lost > 0), lost: m.lost + lost, trainKills: s.special };
    if (lost) cue(s, 'snare');
    else if (kills || s.souls === recruits) cue(s, 'chain');
  }
}
