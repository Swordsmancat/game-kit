import { Action, Pointer, type Input } from '../../../v33/core/types';
import { rules } from '../../../v33/swarm/core/game';
import { advance, cue, distance, eliminate, reward, type Point, type Swarm } from './swarm';

export const full = 12, blastRadius = 166, recovery = 120;
export const trigger = { x: 325, y: 0, w: 267, h: 51 };
export interface Surge extends Swarm {
  mode: 'surge';
  charge: number;
  weak: number;
  blast: (Point & { tick: number; kills: number }) | null;
  metrics: { volleys: number; charges: number; fullTicks: number; boostedKills: number;
    discharges: number; blastKills: number; bestBlast: number; weakTicks: number; weakHits: number };
}

export function surge(seed: number): Surge {
  return { ...rules.init(seed), mode: 'surge', charge: 0, weak: 0, blast: null,
    metrics: { volleys: 0, charges: 0, fullTicks: 0, boostedKills: 0,
      discharges: 0, blastKills: 0, bestBlast: 0, weakTicks: 0, weakHits: 0 } };
}

function fireBlast(s: Surge, input: Input) {
  const pressed = input.mask & ~s.prev;
  const tap = (pressed & Pointer) && input.x >= trigger.x && input.x < trigger.x + trigger.w &&
    input.y >= trigger.y && input.y < trigger.y + trigger.h;
  if (tap) s.lift = true;
  if (!tap && !(pressed & Action)) return;
  const center = s.player;
  const kills = eliminate(s, e => distance(e, center) <= blastRadius + e.r);
  s.blast = { ...center, tick: s.tick + 1, kills };
  if (kills) s.special++;
  s.charge = 0;
  s.weak = recovery;
  s.reload = 24;
  const m = s.metrics;
  m.discharges++;
  m.blastKills += kills;
  m.bestBlast = Math.max(m.bestBlast, kills);
}

export function overdrive(s: Surge, input: Input) {
  const hp = s.hp;
  s.metrics = { ...s.metrics };
  const m = s.metrics;
  if (s.charge === full) fireBlast(s, input);
  const charged = s.charge === full;
  const ready = !s.reload;
  advance(s, input);
  // The swarm sets reload only on a real volley, even with split shots.
  if (ready && s.reload) {
    m.volleys++;
    if (s.weak) s.reload += 14;
    else {
      s.charge = Math.min(full, s.charge + 1);
      s.reload -= Math.floor(s.charge / 3);
      if (!charged && s.charge === full) { m.charges++; cue(s, 'jump'); }
    }
  }
  if (charged) {
    m.fullTicks++;
    // Fresh impacts expose the original seven-frame hit flash. A charged hit
    // deals one more point to each surviving target once, even with chain arcs.
    let kept = 0;
    for (const e of s.enemies) {
      if (e.flash === 7) e.hp--;
      if (e.hp > 0) s.enemies[kept++] = e;
      else {
        reward(s, e, 14);
        m.boostedKills++;
        cue(s, 'chain');
      }
    }
    s.enemies.length = kept;
  }
  if (s.weak) {
    s.weak--;
    m.weakTicks++;
    m.weakHits += hp - s.hp;
    if (s.blast?.tick === s.tick) cue(s, 'kick');
    else if (!s.weak) { s.reload = 0; cue(s, 'jump'); }
  }
}
