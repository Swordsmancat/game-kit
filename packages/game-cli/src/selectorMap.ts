import { hash } from 'node:crypto';
import {
  applyEdit, createSelectorLanguage, previewEdit, SelectorDiagnostic, spatialDomain, spatialKinds, spatialView,
  type EditPolicy, type SelectorEdit, type SelectorLanguage, type SpatialBoard, type SpatialRow,
} from '@game-kit/plugin-selector/pure';
import { describeSelectors, selectInContext } from '@game-kit/plugin-selector/generate';
import type { DispatchRequest } from './dispatcher';

export interface MapDocument {
  readonly board: SpatialBoard;
  readonly rows: readonly SpatialRow[];
  readonly protectedIds?: readonly string[];
  readonly revision?: number;
}

const fields = ['type', 'x', 'y', 'width', 'height', 'facing', 'opaque', 'marked'];
const permissions = Object.freeze({ fields: Object.freeze(fields), mark: 'marked', create: true, delete: true, maxChanges: 128 });
let mapLanguage: SelectorLanguage | undefined;

/** A verb can request a preview. Only a separate approval can produce the edited document. */
function mapIntent(text: string): { intent: string; edit?: SelectorEdit } {
  const suffix = /(取消标记|(?<!已|未)标记出来|删除|的(?:屋顶)?朝向改为(?:朝)?([东西南北]))[。！!\s]*$/u.exec(text);
  const prefix = /^\s*(删除|取消标记|标记)/u.exec(text);
  if (!suffix && !prefix) return { intent: text };
  if (suffix && prefix) throw new SelectorDiagnostic('AMBIGUOUS', 'intent', 'one operation at a time');
  const verb = suffix?.[1] ?? prefix![1];
  const direction = suffix?.[2];
  const target = text.slice(0, suffix?.index).replace(/^\s*(?:把|将|删除|取消标记|标记)/u, part => ' '.repeat(part.length));
  if (!target.trim()) throw new SelectorDiagnostic('UNRESOLVED', 'intent', 'selection for this operation');
  if (direction) {
    const facing = direction === '东' ? 'east' : direction === '西' ? 'west' : direction === '南' ? 'south' : 'north';
    return { intent: target, edit: { op: 'set', values: { facing } } };
  }
  return { intent: target, edit: verb === '删除' ? { op: 'delete' } : { op: 'mark', value: verb !== '取消标记' } };
}

export function runMapSelector(req: DispatchRequest) {
  const language = mapLanguage ??= createSelectorLanguage({ domains: { [spatialDomain]: spatialKinds } });
  const { map, choices, candidate, from, saveAs, approve } = req;
  if (!map) return { ...describeSelectors(language), permissions, example: {
    board: { width: 20, height: 20, near: 2 }, rows: [
      { id: 'hall', type: 'building', x: 1, y: 2, width: 4, height: 3, facing: 'south', opaque: true, marked: false },
    ],
  } };
  const { board, rows, revision = 0, protectedIds = [] } = map;
  const id = hash('sha256', JSON.stringify([revision, board, protectedIds, rows]));
  const view = spatialView(rows, board, id);
  const action = req.intent === undefined ? undefined : mapIntent(req.intent);
  if (action?.edit && req.edit !== undefined) throw new SelectorDiagnostic('AMBIGUOUS', 'edit', 'use a verb or an edit, not both');
  const edit = action?.edit ?? req.edit;
  const result = action && selectInContext(language, view, { intent: action.intent, choices, candidate, from, saveAs }, req.context);
  const data = result && { intent: req.intent, ...result, ids: result.selection.yes.map(i => rows[i]!.id) };
  if (edit === undefined) {
    if (approve !== undefined) throw new SelectorDiagnostic('INVALID', 'approve', 'repeat the edit with its preview');
    return data;
  }
  if (result && !result.verifiedScope) throw new SelectorDiagnostic('UNRESOLVED', 'edit', 'fully interpreted scope required for editing');
  const policy: EditPolicy = { ...permissions, protectedIds, validate(next) { spatialView(next, board, id); } };
  const input = { language, view, kind: 'object', policy, selection: result?.selection, edit };
  if (approve === undefined) return { ...data, preview: previewEdit(input) };
  if (!Number.isSafeInteger(revision + 1)) throw new SelectorDiagnostic('BUDGET', 'map.revision', 'safe next revision');
  const next = applyEdit(input, approve);
  return { applied: true, map: { board, protectedIds, revision: revision + 1, rows: next } };
}
