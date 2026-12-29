import { fields, identifier, invalid } from './actionParameters';
import { typed } from './analyze';
import type { ContentDocument, ContentIssue, ProjectContent } from './contentTypes';
import type { DataRow } from './operations';

export interface ContentLink {
  readonly table: string;
  readonly id: string | number;
  readonly field: string;
  readonly target: string;
  readonly key: string | number;
}

/** Validate shape before running game code. Missing fields are never interpreted as wildcard predicates. */
export function checkContent(spec: ProjectContent, catalog: ContentDocument) {
  fields(catalog, 'document', ['version', 'tables']);
  if (catalog.version !== 1) invalid('document.version', '1');
  const tables = Object.keys(spec.tables);
  fields(catalog.tables, 'tables', tables);
  const issues: ContentIssue[] = [];
  const links: ContentLink[] = [];
  const keys = new Map<string, Set<string | number>>();
  for (const table of tables) {
    const { schema: { key, facts, terms }, fields: constraints } = spec.tables[table]!;
    const names = Object.keys(facts);
    const rows = catalog.tables[table];
    if (!identifier(table) || !key || !Object.hasOwn(facts, key) || !names.every(identifier) || !Array.isArray(rows)) {
      invalid(`tables.${table}`, 'declared table array with stable key and named fields');
    }
    const ids = new Set<string | number>();
    keys.set(table, ids);
    for (const [index, row] of rows.entries() as IterableIterator<[number, DataRow]>) {
      const path = `tables.${table}[${index}]`;
      fields(row, path, names);
      const id = row[key];
      if ((typeof id !== 'string' || !id.trim()) && (typeof id !== 'number' || !Number.isFinite(id))) invalid(`${path}.${key}`, 'stable key');
      if (ids.has(id)) invalid(`${path}.${key}`, `unique key, duplicate ${id}`);
      ids.add(id);
      for (const field of names) {
        const actual = row[field];
        const type = facts[field]!;
        if (!Object.hasOwn(row, field) || !typed(actual, type)) invalid(`${path}.${field}`, type);
        const allowed = field === key && spec.tables[table]!.create ? undefined : terms?.facts?.[field]?.values;
        if (allowed && !Object.hasOwn(allowed, String(actual))) invalid(`${path}.${field}`, Object.keys(allowed).join(' | '));
        const rule = constraints[field];
        if (!rule) continue;
        if (typeof actual === 'number') {
          const { min, max, integer } = rule;
          if ((integer && !Number.isSafeInteger(actual)) || (min !== undefined && actual < min) || (max !== undefined && actual > max)) {
            issues.push({ code: 'RANGE', table, id, field, actual, expected: `${integer ? 'integer' : 'number'} ${min ?? '-∞'}..${max ?? '∞'}` });
          }
        }
        if (rule.references && !(rule.optional && actual === '')) {
          if (typeof actual === 'boolean') invalid(`${path}.${field}`, 'reference key');
          links.push({ table, id, field, target: rule.references, key: actual });
        }
      }
      Object.freeze(row);
    }
    for (const id of spec.tables[table]!.requiredIds ?? []) {
      if (!ids.has(id)) issues.push({ code: 'REQUIRED', table, id, expected: 'required stable row' });
    }
    Object.freeze(rows);
  }
  for (const { table, id, field, target, key } of links) {
    if (!keys.get(target)?.has(key)) issues.push({ code: 'REFERENCE', table, id, field, expected: `existing ${target} key`, actual: key });
  }
  Object.freeze(catalog.tables);
  Object.freeze(catalog);
  // Only simulate once all values and references are safe to consume.
  if (!issues.length && spec.validate) issues.push(...spec.validate(catalog));
  return { issues, links };
}
