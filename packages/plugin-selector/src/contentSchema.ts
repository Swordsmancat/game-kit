import { identifier, invalid } from './actionParameters';
import { contentLanguage } from './content';
import type { ContentField, ProjectContent } from './contentTypes';
import type { SelectorKind } from './model';

function closedObject<T extends object>(properties: T) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } as const;
}

function fieldSchema(spec: ProjectContent, schema: SelectorKind, name: string, rule: ContentField, path: string) {
  const type = schema.facts[name]!;
  const values = schema.terms?.facts?.[name]?.values;
  const { references, min, max } = rule;
  const key = name === schema.key;
  const empty = references && rule.optional && !key && type === 'string' && !values;
  let description = rule.description;
  if (references) {
    const target = spec.tables[references]?.schema;
    if (!target?.key || target.facts[target.key] !== type) invalid(path, `matching key in ${references}`);
    const hint = `引用 ${references}.${target.key}${empty ? '，无引用时填空字符串 ""' : ''}。`;
    description = description ? `${description}\n${hint}` : hint;
  }
  if (type === 'number' && ((min !== undefined && !Number.isFinite(min)) || (max !== undefined && !Number.isFinite(max)))) {
    invalid(path, 'finite numeric bounds');
  }
  const integer = type === 'number' && rule.integer;
  return {
    type: integer ? 'integer' : type,
    ...(description !== undefined && { description }),
    ...(values && { enum: Object.keys(values) }),
    ...(type === 'string' && (key || references) && (empty
      ? { anyOf: [{ const: '' }, { pattern: '\\S' }] } : { pattern: '\\S' })),
    ...(type === 'number' && (integer || min !== undefined) && {
      minimum: integer ? Math.max(Number.MIN_SAFE_INTEGER, min ?? Number.MIN_SAFE_INTEGER) : min,
    }),
    ...(type === 'number' && (integer || max !== undefined) && {
      maximum: integer ? Math.min(Number.MAX_SAFE_INTEGER, max ?? Number.MAX_SAFE_INTEGER) : max,
    }),
  };
}

/** Export the document shape only. Never sample rows or run project validation. */
export function contentJsonSchema(spec: ProjectContent) {
  // Use the authoring vocabulary: unlike a lookup against live rows, creatable keys are open.
  const domain = contentLanguage(spec).describe(spec.domain);
  const tables = Object.fromEntries(Object.entries(domain).map(([table, schema]) => {
    if (!identifier(table) || !schema.key) invalid(`tables.${table}`, 'named table with a stable key');
    const rules = spec.tables[table]!.fields;
    const fields = Object.fromEntries(Object.keys(schema.facts).map(name => {
      const path = `tables.${table}.${name}`;
      if (!identifier(name)) invalid(path, 'named field');
      return [name, fieldSchema(spec, schema, name, rules[name] ?? {}, path)];
    }));
    return [table, { type: 'array', items: closedObject(fields) }];
  }));
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: `${spec.domain} — ${spec.source}`,
    description: '仅提示文件结构和字段约束。不检查跨行唯一性、引用存在性、循环、版本差异、写权限或玩法可达性。改后仍须运行 content verify。',
    ...closedObject({ version: { type: 'integer', const: 1 }, tables: closedObject(tables) }),
  };
}
