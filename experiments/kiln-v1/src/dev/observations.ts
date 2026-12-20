import type { ActionPreview, ActionPreviewDelta } from '@game-kit/plugin-dev-console/pure';
import {
  applyAction, blocked, CAPACITY, HEIGHT, LIMIT, MARKS, ORDER, outcome, STACKS,
  type Action, type Closure, type State,
} from '../core/kiln';
import { minimumSteps } from './strategy';

const ends: Record<Closure, string> = {
  fulfilled: '交货足数，收窑', deadline: '步数用尽，交货不足', shortage: '余坯全烧成也不够交货',
};
const positions = ['左摞', '中摞', '右摞'];

export function previewAction(s: State, action: Action): ActionPreview {
  const reason = blocked(s, action);
  if (reason) return { legal: false, reason, deltas: [] };
  const { state, events } = applyAction(s, action);
  const deltas: ActionPreviewDelta[] = [{ targetId: '窑', field: '余步',
    before: s.stepLimit - s.steps, after: state.stepLimit - state.steps }];
  const warnings: string[] = [];
  const chainNodes: { sourceId: string; targetId: string; label: string }[] = [];
  for (const event of events) {
    if (event.kind === 'closed') {
      warnings.push(ends[event.reason]);
      continue;
    }
    const targetId = positions[event.stack]!;
    if (event.kind === 'loaded') {
      chainNodes.push({ sourceId: targetId, targetId, label: `补入${event.piece}，未受火` });
      continue;
    }
    const label = { heated: '亮印', cooled: '退印', cracked: '烧裂', delivered: '交货', red: '通红' }[event.kind];
    chainNodes.push({ sourceId: action.decision, targetId, label: `${event.piece} ${label}` });
    if (event.kind === 'red') warnings.push(`${targetId}通红，再烧即裂`);
    if (event.kind === 'cracked' || event.kind === 'cooled') warnings.push(targetId + label);
    const removed = event.kind === 'delivered' || event.kind === 'cracked';
    deltas.push({ targetId, field: removed ? '余坯' : '亮印',
      before: removed ? s.stacks[event.stack]!.pieces.length : event.before,
      after: removed ? state.stacks[event.stack]!.pieces.length : event.after,
      lethal: event.kind === 'cracked',
      tag: event.kind === 'cracked' || event.kind === 'cooled' ? 'negative' : 'positive' });
  }
  if (state.lastBatch) deltas.push({ targetId: '窑', field: '已交', before: s.delivered,
    after: state.delivered, tag: state.lastBatch > 1 ? 'synergy' : 'positive' });
  if (state.cracked > s.cracked) deltas.push({ targetId: '窑', field: '烧裂', before: s.cracked,
    after: state.cracked, tag: 'negative' });
  return { legal: true, deltas, chainNodes, warnings };
}

export function pacing(s: State) {
  const red = s.stacks.filter(stack => stack.lit === MARKS).length;
  const riskOnFire = (s.cracked + red) / (CAPACITY - ORDER + 1);
  const clock = minimumSteps(s) / Math.max(1, s.stepLimit - s.steps);
  return {
    pressure: s.delivered >= ORDER ? 0 : Math.min(1, Math.max(clock, riskOnFire)),
    output: s.lastBatch, burstValue: s.lastBatch, synergyTriggered: s.lastBatch >= 2,
  };
}

export function detectAnomaly(s: State) {
  if (![s.stepLimit, s.steps, s.delivered, s.cracked, s.lastBatch].every(Number.isInteger)
    || s.stepLimit < LIMIT.min || s.stepLimit > LIMIT.max || s.steps < 0 || s.steps > s.stepLimit) return '窑次或计数异常';
  if (s.stacks.length !== STACKS || s.lastBatch < 0 || s.lastBatch > Math.min(STACKS, s.delivered)
    || s.cracked < 0) return '交货或烧裂计数异常';
  let total = s.delivered + s.cracked;
  for (const { pieces, lit } of s.stacks) {
    if (pieces.length > HEIGHT || !Number.isInteger(lit) || lit < 0 || lit > MARKS
      || (!pieces.length && lit) || pieces.some(p => p.length !== MARKS || /[^文武]/u.test(p))) return '坯件火印异常';
    total += pieces.length;
  }
  if (total !== CAPACITY) return '坯件总数不守恒';
  return null;
}

export type Checkpoint = State & { readonly result: Closure | 'firing' };
export function checkpoint(s: State): Checkpoint {
  return { ...s, result: outcome(s) };
}
