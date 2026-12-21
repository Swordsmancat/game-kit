import type { Input, Rules } from '../../../v33/core/types';
import { herd, procession, type Herd } from './herd';
import { lightning, lure, type Lure } from './lure';
import { overdrive, surge, type Surge } from './surge';
import { advance } from './swarm';

export type State = Lure | Herd | Surge;
export type Variant = State['mode'];

function summary(s: State) {
  switch (s.mode) {
    case 'lure': return `引雷命中 ${s.special} 次，雷击消灭 ${s.metrics.lightningKills} 只`;
    case 'herd': return `队列击破 ${s.special} 只，折损 ${s.metrics.lost} 名`;
    case 'surge': return `引爆命中 ${s.special} 次，炸掉 ${s.metrics.blastKills} 只`;
  }
}

function step(old: State, input: Input): State {
  if (old.end) return old;
  const s = { ...old };
  if (s.choice) advance(s, input);
  else if (s.mode === 'lure') lightning(s, input);
  else if (s.mode === 'herd') procession(s, input);
  else overdrive(s, input);
  if (s.end) {
    s.end.detail = `坚持 ${Math.floor(s.tick / 60)} 秒，击破 ${s.hits} 只，升级 ${s.upgrades.length} 次。${summary(s)}`;
  }
  return s;
}

export const games: Record<Variant, Rules<State>> = {
  lure: { init: lure, step }, herd: { init: herd, step }, surge: { init: surge, step },
};
