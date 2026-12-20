import type { ActionPreview, ActionPreviewDelta } from '@game-kit/plugin-dev-console/pure';
import { DEADLINE, distance, type State } from '../core/cave';
import { applyAction, illegalReason, type Action } from '../core/rules';

export function previewAction(state: State, action: Action): ActionPreview {
  const reason = illegalReason(state, action);
  if (reason) return { legal: false, reason, deltas: [] };
  const { state: next, events } = applyAction(state, action);
  const deltas: ActionPreviewDelta[] = [{
    targetId: 'cave', field: 'beatsLeft', before: DEADLINE - state.beat, after: DEADLINE - next.beat,
  }];
  const warnings: string[] = [];
  const chainNodes: { sourceId: string; targetId: string; label: string }[] = [];
  for (const event of events) {
    switch (event.kind) {
      case 'turn':
        chainNodes.push({ sourceId: event.fork, targetId: event.toward, label: 'turn' });
        break;
      case 'echo': {
        const { route } = event;
        for (let i = 1; i < route.length; i++) {
          chainNodes.push({ sourceId: route[i - 1]!, targetId: route[i]!, label: 'whistle' });
        }
        for (let i = route.length - 1; i > 0; i--) {
          chainNodes.push({ sourceId: route[i]!, targetId: route[i - 1]!, label: i === route.length - 1 ? event.reflection : 'echo' });
        }
        break;
      }
      case 'step':
      case 'rescue': {
        const targetId = `miner${event.miner}`;
        chainNodes.push({ sourceId: targetId, targetId: event.to, label: event.kind });
        deltas.push({
          targetId, field: 'distance', before: distance(event.from), after: distance(event.to),
          tag: next.lastMoved > 1 ? 'synergy' : 'positive',
        });
        break;
      }
      case 'lock':
      case 'release':
        deltas.push({ targetId: event.fork, field: 'locked', before: Number(event.kind === 'release'), after: Number(event.kind === 'lock') });
        if (event.kind === 'lock') warnings.push(`${event.fork} locked toward ${next[event.fork]}`);
        break;
      case 'collapse':
        deltas.push({ targetId: event.cell, field: 'blocked', before: 0, after: 1, tag: 'risk' });
        warnings.push(`${event.cell} collapses after movement`);
        break;
      case 'buried':
      case 'cut-off':
        deltas.push({ targetId: `miner${event.miner}`, field: 'canEscape', before: 1, after: 0, lethal: true, tag: 'negative' });
        warnings.push(`miner${event.miner} ${event.kind} at ${event.cell}`);
        break;
      case 'end':
        chainNodes.push({ sourceId: 'cave', targetId: 'rescue', label: event.result });
        if (event.result === 'timeout') warnings.push('The cave seals with miners still inside');
        break;
    }
  }
  return { legal: true, deltas, chainNodes, warnings };
}
