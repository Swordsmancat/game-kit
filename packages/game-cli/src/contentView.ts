import { basename } from 'node:path';
import { SelectorDiagnostic, type ContentDocument, type ProjectContent } from '@game-kit/plugin-selector/pure';
import { contentLanguage, describeSemanticActions, type ContentLink } from '@game-kit/plugin-selector/generate';
import type { DispatchRequest } from './dispatcher';
import { contentGuide, findContent } from './contentGuide';

const operations = {
  update: '{operation:"update", target, where, changes} — nonempty filter or selector, values or {add:n}/{multiply:n}',
  create: '{operation:"create", target, rows} — complete records', delete: '{operation:"delete", target, where}',
  batch: 'ordered array, validated together',
};
const next = {
  cli: 'Keep --project/--game. Direct edits: content verify --view summary (snapshot first without Git HEAD). Need approval or undo? See content --help.',
  mcp: 'Direct edits: verify=true, previous=snapshot.data without Git HEAD. For transactions review the preview, apply=preview.data, undo=receipt.data.undo.',
};

export function describeContent(spec: ProjectContent, doc: ContentDocument, links: readonly ContentLink[],
  { game, group, id, query, view = 'detail' }: DispatchRequest) {
  const { domain, maxChanges, tables } = spec;
  if (group && !Object.hasOwn(tables, group)) {
    const names = Object.keys(tables);
    const file = basename(spec.source);
    if ((view !== 'guide' && query === undefined) || names.length !== 1 || (group !== file && group !== basename(file, '.json'))) {
      throw new SelectorDiagnostic('UNSUPPORTED', 'group', names.join(' | '));
    }
    group = names[0]!;
  }
  if (query !== undefined) return findContent(spec, doc, query, group);
  const compact = view === 'summary' || view === 'focus';
  if (!group) {
    if (view === 'guide') return contentGuide(spec, doc, links, game);
    const actions = compact ? spec.actions?.map(a => a.kind) : describeSemanticActions(spec.actions ?? [], contentLanguage(spec, doc));
    return { domain, maxChanges, actions,
      tables: Object.fromEntries(Object.entries(tables).map(([name, table]) => [name, {
        count: doc.tables[name]!.length, key: table.schema.key,
        writable: Object.keys(table.fields).filter(field => field !== table.schema.key && table.fields[field]?.writable),
        create: !!table.create, delete: !!table.delete,
        ...(!compact && { consumers: table.consumers, checks: table.checks }),
      }])), operations: view === 'summary' ? Object.keys(operations) : operations, next };
  }
  const definition = tables[group]!;
  const rows = doc.tables[group]!;
  const { schema, fields, protectedIds, requiredIds, create, delete: deletable } = definition;
  const key = schema.key!;
  const index = id === undefined ? -1 : rows.findIndex(row => String(row[key]) === id);
  if (id !== undefined && index < 0) throw new SelectorDiagnostic('EMPTY', 'id', `existing ${group} key`);
  const row = rows[index];
  if (view === 'guide') return contentGuide(spec, doc, links, game, group, row);
  const target = row?.[key] as string | number | undefined;
  const selection = row ? { row, pointer: `/tables/${group}/${index}` } : { count: rows.length };
  const edit = { operation: 'update', target: group, where: { [key]: target ?? 'KEY' }, changes: { FIELD: 'VALUE' } };
  const locked = target !== undefined && !!protectedIds?.includes(target);
  const canDelete = !!deletable && !locked && (target === undefined || !requiredIds?.includes(target));
  if (view === 'summary') return { group, key, ...selection, create: !!create, delete: canDelete,
    writable: locked ? [] : Object.keys(fields).filter(name => name !== key && fields[name]?.writable) };
  const refs = row ? { outgoing: links.filter(link => link.table === group && link.id === target),
    incoming: links.filter(link => link.target === group && link.key === target) } : { rows };
  const guidance = locked ? {} : { next: { preview: { edit } } };
  if (view !== 'focus') return { group, definition, ...selection, ...refs, ...guidance };
  const constraints = Object.fromEntries(Object.entries(schema.facts).map(([name, type]) => {
    const values = name === key && create ? undefined : schema.terms?.facts?.[name]?.values;
    return [name, { type, ...fields[name], ...(locked && { writable: false }), ...(values && { values: Object.keys(values) }) }];
  }));
  return { group, key, ...selection, ...refs, ...guidance, constraints, create: !!create, delete: canDelete,
    ...(!row && { protectedIds, requiredIds }), checks: definition.checks };
}
