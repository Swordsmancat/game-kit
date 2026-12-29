import { isSelectorDiagnostic, projectContent } from '@game-kit/plugin-selector/generate';
import type { ContentDocument, DataRow, ProjectContent, Scalar } from '@game-kit/plugin-selector/pure';

/** Suggest only bounded corrections on the requested targets. Never invent a foreign key or discard an unrelated operation. */
export function suggestRepair(spec: ProjectContent, source: ContentDocument, revision: string, plan: ReturnType<typeof projectContent>) {
  const edits: unknown[] = [];
  const covered = new Set();
  for (const { table, id, before, after } of plan.changes) {
    const { schema: { key }, fields } = spec.tables[table]!;
    if (!after) {
      edits.push({ operation: 'delete', target: table, where: { [key!]: id } });
      continue;
    }
    const patch: Record<string, Scalar> = {};
    for (const [field, value] of Object.entries(after)) {
      if (before && before[field] === value) continue;
      let next = value;
      for (const issue of plan.issues) {
        if (issue.table !== table || issue.id !== id || issue.field !== field || issue.actual !== value) continue;
        if (issue.code === 'RANGE' && typeof value === 'number') {
          const { min, max, integer } = fields[field]!;
          next = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, integer ? Math.round(value) : value));
        } else if (issue.code === 'REFERENCE' && before) next = before[field]!;
        else continue;
        covered.add(issue);
      }
      if (!before || next !== before[field]) patch[field] = next;
    }
    if (!before) edits.push({ operation: 'create', target: table, rows: [patch as DataRow] });
    else if (Object.keys(patch).length) edits.push({ operation: 'update', target: table, where: { [key!]: id }, changes: patch });
  }
  if (!covered.size || !edits.length) return;
  try {
    const replay = projectContent(spec, source, revision, { edit: edits });
    if (!replay.issues.length && replay.changes.length) {
      return { verified: true, edit: edits, changes: replay.changes, checks: ['schema', 'references', 'permissions', 'project'] };
    }
  } catch (error) {
    if (!isSelectorDiagnostic(error)) throw error;
  }
}
