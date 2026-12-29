import type { ContentDocument, ContentTable, DataRow, ProjectContent, Scalar } from '@game-kit/plugin-selector/pure';
import type { ContentLink } from '@game-kit/plugin-selector/generate';
import { contentSteps } from './commandHelp';

const limit = 12;
const maxFields = 24;
const sensitive = /(?:password|secret|private_?key|api_?key|access_?token|auth_?token|^token)$/iu;
const short = (value: Scalar) => typeof value !== 'string' || value.length <= 160;
type Key = string | number;

interface KeySample {
  key: string;
  count: number;
  keys: Key[];
  omitted?: number;
}

function keySample(table: ContentTable, rows: readonly DataRow[]): KeySample {
  const key = table.schema.key!;
  const keys = sensitive.test(key) ? [] : rows.slice(0, limit).map(row => row[key] as Key).filter(short);
  return { key, count: rows.length, keys, ...(rows.length > keys.length && { omitted: rows.length - keys.length }) };
}

function visibleFields(table: ContentTable, tables: ProjectContent['tables']) {
  const { key, facts } = table.schema;
  const all = Object.keys(facts);
  const names = [key!, ...all.filter(name => name !== key)].filter(name => {
    const ref = table.fields[name]?.references;
    return !sensitive.test(name) && !(ref && sensitive.test(tables[ref]?.schema.key ?? ''));
  }).slice(0, maxFields);
  return { names, omittedFields: all.length - names.length };
}

function visibleRow(row: DataRow, names: readonly string[], omitted: Record<string, number>) {
  const record: Record<string, Scalar> = {};
  for (const name of names) {
    const value = row[name]!;
    if (short(value)) record[name] = value;
    else omitted.cells = (omitted.cells ?? 0) + 1;
  }
  return record;
}

// A dependency is not a second name for the referenced object. Show it in the row, not as a search hit.
export function findContent(spec: ProjectContent, doc: ContentDocument, query: string, group?: string) {
  const needle = query.trim().toLowerCase();
  const matches = [];
  const omitted: Record<string, number> = {};
  let total = 0, exact = 0;
  for (const name of group ? [group] : Object.keys(spec.tables)) {
    const table = spec.tables[name]!;
    const key = table.schema.key!;
    const { names, omittedFields } = visibleFields(table, spec.tables);
    if (omittedFields) omitted.fields = (omitted.fields ?? 0) + omittedFields;
    if (!names.includes(key)) continue;
    const searchable = names.filter(field => field === key ||
      (table.schema.facts[field] === 'string' && !table.fields[field]?.references));
    const writable = names.filter(field => field !== key && table.fields[field]?.writable);
    for (const [index, row] of doc.tables[name]!.entries()) {
      const id = row[key] as Key;
      if (!short(id)) { omitted.cells = (omitted.cells ?? 0) + 1; continue; }
      let matched, isKey = false;
      for (const field of searchable) {
        const value = row[field];
        if (value === undefined || !short(value)) continue;
        const text = String(value).toLowerCase();
        if (!text.includes(needle)) {
          const aliases = table.schema.terms?.facts?.[field]?.values;
          const token = String(value);
          if (!aliases || !Object.hasOwn(aliases, token) || !aliases[token]!.some(alias => alias.toLowerCase().includes(needle))) continue;
        }
        matched = field;
        isKey = field === key && text === needle;
        break;
      }
      if (matched === undefined) continue;
      total++;
      if (matches.length === limit) {
        if (!isKey || exact === limit) continue;
        matches.pop();
      }
      const pointer = `/tables/${name.replaceAll('~', '~0').replaceAll('/', '~1')}/${index}`;
      const match = { group: name, key, id, pointer, matched, row: visibleRow(row, names, omitted),
        writableFields: table.protectedIds?.includes(id) ? [] : writable };
      if (isKey) matches.splice(exact++, 0, match);
      else matches.push(match);
    }
  }
  if (total > matches.length) omitted.matches = total - matches.length;
  return { query, total, matches, ...(Object.keys(omitted).length && { omitted }) };
}

// Reuse a complete live record when possible. Never suggest a partial create or a protected/duplicate key.
function createRow(table: ContentTable, rows: readonly DataRow[], seed: DataRow | undefined,
  names: readonly string[], references: ReadonlyMap<string, KeySample>) {
  const { schema, fields } = table;
  const key = schema.key!;
  const result: Record<string, Scalar> = {};
  for (const name of names) {
    if (name === key) continue;
    const field = fields[name];
    if (!field?.writable) return;
    let value: Scalar | undefined;
    if (seed) value = seed[name];
    else if (field.references) {
      const allowed = schema.terms?.facts?.[name]?.values;
      value = field.optional && schema.facts[name] === 'string' && !allowed ? ''
        : references.get(field.references)?.keys.find(id => typeof id === schema.facts[name] && (!allowed || Object.hasOwn(allowed, id)));
    } else if (schema.facts[name] === 'number') {
      value = field.min ?? Math.min(0, field.max ?? 0);
      if (field.integer) value = field.min === undefined ? Math.floor(value) : Math.ceil(value);
      if (field.max !== undefined && value > field.max) return;
    } else if (schema.facts[name] === 'boolean') value = false;
    else value = Object.keys(schema.terms?.facts?.[name]?.values ?? {})[0] ?? 'new';
    if (value === undefined || !short(value)) return;
    result[name] = value;
  }
  const rule = fields[key];
  if (rule?.references) return;
  const numeric = schema.facts[key] === 'number';
  const start = rule?.min === undefined ? Math.floor(Math.min(1, rule?.max ?? 1)) : Math.ceil(rule.min);
  const step = rule?.min === undefined && rule?.max !== undefined ? -1 : 1;
  const first = numeric ? start : 'new-item';
  if (!table.protectedIds?.includes(first) && !rows.some(row => row[key] === first)) result[key] = first;
  else {
    const used = new Set<Scalar>(table.protectedIds);
    for (const row of rows) used.add(row[key]!);
    for (let i = 1; i <= used.size; i++) {
      const candidate = numeric ? start + step * i : `new-item-${i + 1}`;
      if (!used.has(candidate)) { result[key] = candidate; break; }
    }
  }
  const id = result[key];
  if (id === undefined || (typeof id === 'number' && (!Number.isSafeInteger(id) || id > (rule?.max ?? Infinity)))) return;
  return result;
}

export function contentGuide(spec: ProjectContent, doc: ContentDocument, links: readonly ContentLink[],
  game?: string, group?: string, selected?: DataRow) {
  const { domain, maxChanges, tables } = spec;
  const next = { cli: contentSteps(game, group),
    mcp: 'game_content 每次传 game。查询用 view="guide", group, id。预览传 edit，获批后传 apply=preview.data，撤销传 undo=receipt.data.undo。写入需 writable=true。' };
  if (!group) {
    const all = Object.keys(tables);
    return { domain, maxChanges, tables: Object.fromEntries(all.slice(0, limit).map(name => {
      const table = tables[name]!;
      const fields = Object.keys(table.schema.facts).filter(field => field !== table.schema.key);
      const sample = fields.slice(0, maxFields);
      return [name, { ...keySample(table, doc.tables[name]!),
        writable: sample.filter(field => table.fields[field]?.writable), readOnly: sample.filter(field => !table.fields[field]?.writable),
        ...(table.protectedIds?.length && { protectedCount: table.protectedIds.length }),
        ...(table.requiredIds?.length && { requiredCount: table.requiredIds.length }),
        ...(fields.length > sample.length && { omittedFields: fields.length - sample.length }),
        create: !!table.create, delete: !!table.delete }];
    })), ...(all.length > limit && { omittedTables: all.length - limit }), next };
  }

  const table = tables[group]!;
  const { schema, fields, protectedIds = [], requiredIds = [] } = table;
  const key = schema.key!;
  const rows = doc.tables[group]!;
  const target = selected?.[key] as Key | undefined;
  const locked = target !== undefined && protectedIds.includes(target);
  const required = target !== undefined && requiredIds.includes(target);
  const canDelete = !!table.delete && !locked && !required;
  const omitted: Record<string, number> = {};
  const { names, omittedFields } = visibleFields(table, tables);
  if (omittedFields) omitted.fields = omittedFields;
  const writableFields = locked ? [] : names.filter(name => name !== key && fields[name]?.writable);
  const references = new Map<string, KeySample>();
  const constraints = Object.fromEntries(names.map(name => {
    const { min, max, integer, optional, references: ref, description } = fields[name] ?? {};
    if (ref && !references.has(ref) && Object.hasOwn(tables, ref)) references.set(ref, keySample(tables[ref]!, doc.tables[ref]!));
    const terms = name === key && table.create ? undefined : schema.terms?.facts?.[name]?.values;
    const allowed = terms && Object.keys(terms);
    const values = allowed?.slice(0, limit).filter(short);
    return [name, { type: schema.facts[name], writable: writableFields.includes(name), min, max, integer, optional, references: ref,
      description: description && description.length > 240 ? description.slice(0, 240) + '…' : description, values,
      ...(allowed && values && allowed.length > values.length && { omitted: allowed.length - values.length }) }];
  }));

  const sample = selected ? [selected] : rows.slice(0, limit);
  if (!selected && rows.length > sample.length) omitted.rows = rows.length - sample.length;
  const live = sample.map(row => visibleRow(row, names, omitted));
  function ids(name: string, list: readonly Key[]) {
    const shown = sensitive.test(key) ? [] : list.slice(0, limit).filter(short);
    if (list.length > shown.length) omitted[name] = list.length - shown.length;
    return shown;
  }
  const selection = selected ? { row: live[0], locked, required } : { rows: live,
    protectedIds: ids('protectedIds', protectedIds), requiredIds: ids('requiredIds', requiredIds) };
  const incoming: (Pick<ContentLink, 'table' | 'id' | 'field'> & { key?: Key })[] = [];
  const editable = live.filter(row => Object.hasOwn(row, key) && !protectedIds.includes(row[key] as Key));
  const deletable = new Set(canDelete ? editable.map(row => row[key] as Key).filter(id => !requiredIds.includes(id)) : []);
  for (const link of links) {
    if (link.target !== group || (selected && link.key !== target)) continue;
    if (link.table !== group || link.id !== link.key) deletable.delete(link.key);
    if (incoming.length < limit && short(link.id) && short(link.key) && !sensitive.test(key) && !sensitive.test(tables[link.table]!.schema.key!)) {
      incoming.push({ table: link.table, id: link.id, field: link.field, ...(!selected && { key: link.key }) });
    } else omitted.incoming = (omitted.incoming ?? 0) + 1;
  }
  const update = editable[0];
  const field = update && (writableFields.find(name => typeof update[name] === 'number')
    ?? writableFields.find(name => Object.hasOwn(update, name)));
  const remove = deletable.values().next().value;
  const create = table.create && !locked && !omitted.fields && createRow(table, rows, live[0], names, references);
  const edits = {
    ...(update && field && { update: { operation: 'update', target: group, where: { [key]: update[key] }, changes: { [field]: update[field] } } }),
    ...(create && { create: { operation: 'create', target: group, rows: [create] } }),
    ...(remove !== undefined && { delete: { operation: 'delete', target: group, where: { [key]: remove } } }),
  };
  if (table.checks.length > limit) omitted.checks = table.checks.length - limit;
  return { group, key, count: rows.length, maxChanges, ...selection, writableFields, create: !!table.create, delete: canDelete,
    constraints, references: Object.fromEntries(references), incoming,
    checks: table.checks.slice(0, limit).map(check => check.length > 240 ? check.slice(0, 240) + '…' : check),
    ...(Object.keys(omitted).length && { omitted }), edits,
    next: { ...next, edit: '复制所需模板到 edit.json，替换示例值（update 沿用当前值）。多步按序放进数组。完整表用 --group TABLE --view focus 查看。' } };
}
