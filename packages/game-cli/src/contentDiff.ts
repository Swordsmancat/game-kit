import { isDeepStrictEqual } from 'node:util';
import type { ContentDocument, ProjectContent } from '@game-kit/plugin-selector/pure';
import type { ContentChanges } from './contentImpact';
import type { DirectChanges } from '../../../scripts/content-verification/plan.mjs';
import type { DispatchRequest } from './dispatcher';

type Change = ContentChanges[number] & { index?: number };

export function changedRecords(changes: ContentChanges) {
  return changes.map(({ table, id, before, after }) => {
    if (!before || !after) return { table, id, operation: before ? 'delete' : 'create' };
    const fields = Object.keys(after).filter(field => before[field] !== after[field]);
    for (const field of Object.keys(before)) if (!Object.hasOwn(after, field)) fields.push(field);
    return { table, id, operation: 'update', fields };
  });
}

// Scope is an assertion on the entire delta, never a filter on the verification plan.
export function checkChangeScope({ group, id, fields }: DispatchRequest, rows: ReturnType<typeof changedRecords>,
  { files, reordered }: DirectChanges) {
  const missing = new Set(fields);
  const outside = [];
  let matched = false;
  for (const row of rows) {
    if (row.table !== group || (id !== undefined && String(row.id) !== id)) {
      outside.push(row);
      continue;
    }
    matched = true;
    if (!fields) continue;
    if (!row.fields) {
      outside.push(row);
      continue;
    }
    const extra = row.fields.filter(field => !fields.includes(field));
    if (extra.length) outside.push({ ...row, fields: extra });
    for (const field of row.fields) missing.delete(field);
  }
  const ok = matched && !missing.size && !outside.length && !files.length && !reordered.length;
  return { ok, group, id, fields, ...(!ok && { matched, missingFields: [...missing], outside, files, reordered }) };
}

/** Both documents have already passed the schema and unique-key checks. */
export function contentDiff(spec: ProjectContent, before: ContentDocument, after: ContentDocument) {
  const changes: Change[] = [];
  const reordered: string[] = [];
  for (const [table, definition] of Object.entries(spec.tables)) {
    const key = definition.schema.key!;
    const previous = before.tables[table]!;
    const next = after.tables[table]!;
    const indices = new Map(previous.map((row, i) => [row[key] as string | number, i]));
    const edits: Change[] = [];
    let last = -1, moved = false;
    for (const [index, row] of next.entries()) {
      const id = row[key] as string | number;
      const prior = indices.get(id);
      if (prior === undefined) {
        edits.push({ step: 1, table, id, after: row, index });
      } else {
        indices.delete(id);
        if (prior < last) moved = true;
        last = prior;
        const original = previous[prior]!;
        if (!isDeepStrictEqual(original, row)) edits.push({ step: 1, table, id, before: original, after: row });
      }
    }
    // Delete before inserting at final indices. Moving surviving rows is a distinct change.
    for (const [id, index] of indices) changes.push({ step: 1, table, id, before: previous[index]! });
    for (const edit of edits) changes.push(edit);
    if (moved) reordered.push(table);
  }
  return { changes, reordered };
}
