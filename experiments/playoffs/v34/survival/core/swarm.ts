import type { Input } from '../../../v33/core/types';
import { costs, rules, type Point, type State as Swarm } from '../../../v33/swarm/core/game';

export type { Point, Swarm };
type Enemy = Swarm['enemies'][number];
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// V3.3 indexes its costs and card pairs with special. Only expose that meaning to V3.3.
export function baseline(s: Swarm): Swarm {
  return s.special === s.upgrades.length ? s : { ...s, special: s.upgrades.length };
}

// The caller owns a shallow copy. Let the original game advance the clock, enemies,
// movement, weapons, hazards, loot and upgrade choices exactly once.
export function advance(s: Swarm, input: Input) {
  const signature = s.special;
  s.special = s.upgrades.length;
  Object.assign(s, rules.step(s, input));
  s.special = signature;
}

// Pre-movement effects lose one frame during the swarm update. Charged follow-up
// damage is resolved on the updated state and starts with the full 14 frames.
export function reward(s: Swarm, e: Enemy, life: number) {
  s.hits++;
  s.score += e.kind === 'guard' ? 30 : 10;
  if (s.upgrades.length < costs.length) {
    if (s.drops.length >= 64) s.drops.shift();
    s.drops.push({ x: e.x, y: e.y });
  }
  s.effects.push({ kind: 'burst', x: e.x, y: e.y, radius: e.r * 2, life });
}

// Resolve a visible hit before movement. Copy shared arrays only on first impact.
export function eliminate(s: Swarm, hit: (enemy: Enemy) => boolean) {
  const enemies = s.enemies;
  const loot = s.upgrades.length < costs.length;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]!;
    if (!hit(e)) {
      if (s.enemies !== enemies) s.enemies.push(e);
      continue;
    }
    if (s.enemies === enemies) {
      s.enemies = enemies.slice(0, i);
      s.effects = s.effects.slice();
      if (loot) s.drops = s.drops.slice();
    }
    reward(s, e, 15);
  }
  return enemies.length - s.enemies.length;
}

export function cue(s: Swarm, sound: 'jump' | 'kick' | 'chain' | 'snare') {
  if (!s.end && s.sound !== 'hurt') s.sound = sound;
}
