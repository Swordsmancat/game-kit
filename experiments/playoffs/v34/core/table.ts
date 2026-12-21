import { rules as swarm } from '../../v33/swarm/core/game';
import { rules as duel } from '../../v33/duel/core/game';
import { games as survival } from '../survival/core/games';
import { games as rhythm } from '../rhythm/core/games';
import { replay as reconstruct, type Tape } from '../../v33/core/tape';
import type { Rules } from '../../v33/core/types';

export const games = { swarm, duel, ...survival, ...rhythm } satisfies Record<string, Rules>;
export { continues } from '../../v33/core/tape';
export function replay(rules: Rules, tape: Tape) {
  const result = reconstruct(rules, tape, false);
  if (!result || !('metrics' in result.state)) return result;
  return { state: result.state, stats: { ...result.stats, metrics: result.state.metrics } };
}
