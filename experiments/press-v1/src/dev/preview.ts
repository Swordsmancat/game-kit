import type { ActionPreview, ActionPreviewDelta } from '@game-kit/plugin-dev-console/pure';
import { columnSize, type Action, type State } from '../core/model';
import { applyAction, blocked } from '../core/rules';

export function previewAction(state: State, action: Action): ActionPreview {
  const reason = blocked(state, action);
  if (reason) return { legal: false, reason, deltas: [] };
  const { state: next, events } = applyAction(state, action);
  const deltas: ActionPreviewDelta[] = [
    { targetId: 'deadline', field: 'beatsLeft', before: state.beatsLeft, after: next.beatsLeft },
  ];
  const chainNodes: { sourceId: string; targetId: string; label: string }[] = [];
  const warnings: string[] = [];
  for (const event of events) {
    switch (event.kind) {
      case 'printed': {
        const { side, matched } = event;
        const before = columnSize - state.columns[side].remaining.length;
        deltas.push({ targetId: side, field: 'printed', before, after: before + matched.length,
          tag: matched.length > 1 ? 'synergy' : 'positive' });
        chainNodes.push({ sourceId: matched.charAt(0), targetId: side, label: `印中${matched}` });
        break;
      }
      case 'jammed':
        deltas.push({ targetId: event.side, field: 'red', before: 0, after: event.red.length, tag: 'negative' });
        warnings.push(`${event.expected ? `下一字应为${event.expected}` : '印出纸边'}，${event.red}堵栏，撕纸需一拍`);
        break;
      case 'welded': {
        const length = event.word.length;
        const root = event.word.charAt(0);
        deltas.push({ targetId: root, field: 'length', before: length - 1, after: length });
        chainNodes.push({ sourceId: event.from, targetId: root, label: `回手焊成${event.word}` });
        break;
      }
      case 'trimmed': {
        const root = event.before.charAt(0);
        deltas.push({ targetId: root, field: 'length', before: event.before.length, after: event.after.length });
        chainNodes.push({ sourceId: root, targetId: root, label: `${event.before}剪成${event.after}` });
        break;
      }
      case 'cleared':
        deltas.push({ targetId: event.side, field: 'red', before: event.red.length, after: 0, tag: 'positive' });
        chainNodes.push({ sourceId: event.side, targetId: event.side, label: `撕掉${event.red}` });
        break;
      case 'delivered':
        chainNodes.push({ sourceId: action.decision, targetId: 'deadline', label: '两栏交齐' });
        break;
      case 'expired':
        warnings.push('已到交稿期限，急件未交齐');
        break;
    }
  }
  return { legal: true, deltas, chainNodes, warnings };
}
