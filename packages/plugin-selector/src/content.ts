import { fields, invalid } from './actionParameters';
import { bindSemanticAction } from './actions';
import type { ContentDocument, ProjectContent } from './contentTypes';
import { checkContent } from './contentValidation';
import { selectInContext } from './context';
import { SELECTOR_LIMITS, SelectorDiagnostic } from './diagnostic';
import type { Scalar, Selection, SelectorLanguage, SelectorView } from './model';
import { projectRows, type DataRow, type EditPreview } from './operations';
import { prepareSemanticProgram } from './program';
import { createSelectorLanguage } from './pure';

interface ContentRequest {
  readonly edit?: unknown;
  readonly intent?: string;
  readonly program?: unknown;
  readonly args?: unknown;
  readonly choices?: Readonly<Record<string, string>>;
}

type Change = EditPreview['changes'][number] & { readonly table: string; readonly step: number };

export function contentLanguage(spec: ProjectContent, spoken?: ContentDocument): SelectorLanguage {
  const domain = Object.fromEntries(Object.entries(spec.tables).map(([name, { schema, create }]) => {
    const { key, terms } = schema;
    const meta = key && terms?.facts?.[key];
    if (!create || !key || !meta || !meta.values) return [name, schema];
    // A creatable key is open. Only semantic lookup needs the current names and their aliases.
    const { values, ...rest } = meta;
    const aliases = spoken?.tables[name]?.map(row => [row[key], values[String(row[key])] ?? []]);
    const field = aliases?.length ? { ...rest, values: Object.fromEntries(aliases) } : rest;
    return [name, { ...schema, terms: { ...terms, facts: { ...terms?.facts, [key]: field } } }];
  }));
  return createSelectorLanguage({ domains: { [spec.domain]: domain } });
}

function select(language: SelectorLanguage, view: SelectorView<DataRow>, kind: string, where: unknown) {
  const { domain } = view;
  if (typeof where === 'string') return language.compile(domain, where).select(view);
  fields(where, 'where');
  const all = Object.entries(where).map(([name, value]) => ({ test: [name, 'eq', value] }));
  if (!all.length) invalid('where', 'nonempty equality filter or explicit selector');
  return language.compile(domain, { version: 1, kind, domain, where: { all } }).select(view);
}

function updates(changes: unknown, rows: readonly DataRow[], selection: Selection) {
  fields(changes, 'changes');
  const entries = Object.entries(changes);
  if (!entries.length) invalid('changes', 'at least one field');
  if (!entries.some(([, value]) => typeof value === 'object')) return { edit: { op: 'set', values: changes } };
  const assignments = entries.map(([key, value]) => {
    if (typeof value !== 'object') return { key, value };
    fields(value, `changes.${key}`, ['multiply', 'add']);
    const factor = value.multiply ?? value.add;
    if (Object.keys(value).length !== 1 || typeof factor !== 'number' || !Number.isFinite(factor)) invalid(`changes.${key}`, 'one finite multiply or add');
    return { key, transform(current: Scalar | undefined) {
      if (typeof current !== 'number') invalid(`changes.${key}`, 'numeric source field');
      const next = value.multiply !== undefined ? current * factor : current + factor;
      // 100 * 1.1 is one ulp above 110. Do not round genuinely fractional results.
      const nearest = Math.round(next);
      return Number.isSafeInteger(current) && Number.isSafeInteger(nearest) && Math.abs(next - nearest) <= Number.EPSILON * Math.abs(next)
        ? nearest : next;
    } };
  });
  const patches = selection.yes.map(index => Object.fromEntries(assignments.map(({ key, transform, value }) =>
    [key, transform ? transform(rows[index]![key]) : value])) as DataRow);
  return { edit: { op: 'set', values: patches[0] }, patches };
}

/** Compile against the progressively edited tables. All targets, including no-ops, share one request budget. */
export function projectContent(spec: ProjectContent, source: ContentDocument, revision: string, input: ContentRequest) {
  const language = contentLanguage(spec, input.edit === undefined ? source : undefined);
  const tables = { ...source.tables };
  const changes: Change[] = [];
  const steps: { step: number; status: 'ready' | 'condition' | 'dependency'; table?: string; ids?: readonly Scalar[] }[] = [];
  const { domain, maxChanges } = spec;
  let count = 0;
  function view() {
    return { id: `${revision}/${steps.length}`, domain, rows: tables, fact: (row: unknown, key: string) => (row as DataRow)[key] };
  }
  function assertBudget(extra: number) {
    if (!Number.isSafeInteger(maxChanges) || count + extra > maxChanges) {
      throw new SelectorDiagnostic('BUDGET', 'edit', `at most ${maxChanges} targets including repeats`);
    }
    if (!extra) throw new SelectorDiagnostic('EMPTY', 'where', 'at least one target');
  }
  function apply(kind: string, edit: unknown, selection?: Selection, patches?: readonly DataRow[]) {
    const table = spec.tables[kind]!;
    const policy = {
      fields: Object.keys(table.fields).filter(key => table.fields[key]?.writable && key !== table.schema.key),
      maxChanges, protectedIds: (edit as { op: string }).op === 'delete' && table.requiredIds
        ? [...table.protectedIds ?? [], ...table.requiredIds] : table.protectedIds,
      create: table.create, delete: table.delete,
    };
    const result = projectRows({ language, view: view(), kind, policy, edit, selection }, patches);
    const ids = selection ? result.targets.map(target => target.id) : result.changes.map(change => change.id);
    assertBudget(ids.length);
    count += ids.length;
    const step = steps.length + 1;
    steps.push({ step, status: 'ready', table: kind, ids });
    for (const change of result.changes) changes.push({ step, table: kind, ...change });
    tables[kind] = result.rows;
  }
  function operation(item: unknown, index: number) {
    const path = `edit[${index}]`;
    fields(item, path);
    const { operation, target } = item;
    if (typeof target !== 'string' || !Object.hasOwn(spec.tables, target)) invalid(`${path}.target`, Object.keys(spec.tables).join(' | '));
    if (operation === 'create') {
      fields(item, path, ['operation', 'target', 'rows']);
      apply(target, { op: 'create', rows: item.rows });
      return;
    }
    if (operation !== 'update' && operation !== 'delete') invalid(`${path}.operation`, 'update | create | delete');
    fields(item, path, operation === 'delete' ? ['operation', 'target', 'where'] : ['operation', 'target', 'where', 'changes']);
    const selection = select(language, view(), target, item.where);
    if (selection.kind !== target || selection.status !== 'complete') invalid(`${path}.where`, `complete ${target} selection`);
    assertBudget(selection.yes.length);
    if (operation === 'delete') apply(target, { op: 'delete' }, selection);
    else {
      const { edit, patches } = updates(item.changes, tables[target]!, selection);
      apply(target, edit, selection, patches);
    }
  }
  let program;
  if (input.edit !== undefined) {
    const edits = Array.isArray(input.edit) ? input.edit : [input.edit];
    if (!edits.length || edits.length > SELECTOR_LIMITS.turns) invalid('edit', `1..${SELECTOR_LIMITS.turns} operations`);
    for (let i = 0; i < edits.length; i++) operation(Object.getOwnPropertyDescriptor(edits, i)?.value, i);
  } else {
    const prepared = prepareSemanticProgram({ intent: input.intent, program: input.program, args: input.args });
    program = prepared.program;
    const completed = new Set<string>();
    for (const { id, intent, after, when } of prepared.steps) {
      const step = steps.length + 1;
      if (after?.some(name => !completed.has(name))) {
        steps.push({ step, status: 'dependency' });
        continue;
      }
      if (when) {
        if (when.domain && when.domain !== domain) invalid('when.domain', domain);
        const condition = selectInContext(language, view(), { intent: when.exists, choices: input.choices });
        if (!condition.verifiedScope || condition.selection.status !== 'complete') invalid('when.exists', 'verified condition');
        if (Boolean(condition.selection.yes.length) === Boolean(when.not)) {
          steps.push({ step, status: 'condition' });
          continue;
        }
      }
      const binding = bindSemanticAction(spec.actions ?? [], { intent, language, view, choices: input.choices });
      const selected = binding.selection?.selection;
      if (!selected) invalid('intent', 'declared content action with stable targets');
      const patches = binding.actions.map(action => ({ [binding.kind]: action.value! }));
      apply(selected.kind, { op: 'set', values: patches[0] }, selected, patches);
      if (id) completed.add(id);
    }
  }
  const candidate: ContentDocument = { version: 1, tables };
  const { issues, links } = checkContent(spec, candidate);
  return { candidate, changes, steps, issues, links, ...(program && { program }) };
}
