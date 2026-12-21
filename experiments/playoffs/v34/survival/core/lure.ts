import type { Input } from '../../../v33/core/types';
import { dangerRadius, rules } from '../../../v33/swarm/core/game';
import { advance, cue, distance, eliminate, type Point, type Swarm } from './swarm';

export const pullRadius = 270;
export interface Lure extends Swarm {
  mode: 'lure';
  armed: boolean;
  impact: (Point & { tick: number; kills: number; caught: boolean }) | null;
  metrics: { strikes: number; charged: number; chargedKills: number; lightningKills: number; bestStrike: number; caught: number };
}

export function lure(seed: number): Lure {
  return { ...rules.init(seed), mode: 'lure', armed: false, impact: null,
    metrics: { strikes: 0, charged: 0, chargedKills: 0, lightningKills: 0, bestStrike: 0, caught: 0 } };
}

export function lightning(s: Lure, input: Input) {
  const storm = s.storm;
  if (storm?.delay !== 1) {
    advance(s, input);
    // Crossing a live warning charges it until impact. Only the enemies inside
    // its reach are pulled. The player's own escape remains under their control.
    const target = s.storm;
    if (!target) return;
    if (!storm) cue(s, 'jump');
    if (!s.armed && distance(s.player, target) <= dangerRadius) {
      s.armed = true;
      cue(s, 'chain');
    }
    if (s.armed) for (const e of s.enemies) {
      const d = distance(e, target);
      if (d > pullRadius || d <= e.r) continue;
      const pull = Math.min(1, 6.5 / d);
      e.x += (target.x - e.x) * pull;
      e.y += (target.y - e.y) * pull;
    }
    return;
  }
  const kills = eliminate(s, e => distance(e, storm) <= dangerRadius + e.r);
  advance(s, input);
  // Player damage is still decided by the original strike, after movement.
  const caught = distance(s.player, storm) <= dangerRadius;
  s.impact = { x: storm.x, y: storm.y, tick: s.tick, kills, caught };
  const m = s.metrics;
  s.metrics = { strikes: m.strikes + 1, charged: m.charged + Number(s.armed), chargedKills: m.chargedKills + (s.armed ? kills : 0),
    lightningKills: m.lightningKills + kills, bestStrike: Math.max(m.bestStrike, kills), caught: m.caught + Number(caught) };
  s.armed = false;
  if (kills) s.special++;
  cue(s, 'kick');
}
