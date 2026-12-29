import { record, typed } from './analyze';
import { SelectorDiagnostic } from './diagnostic';
import { consume } from './evaluate';
import type { Scalar, Selection, SelectorKind, SelectorLanguage, SelectorView } from './model';

export type DataRow = Readonly<Record<string, Scalar>>;
export interface EditPolicy {
  /** Writable fields for set and create. A new row must also supply its key. */
  readonly fields: readonly string[];
  readonly mark?: string;
  readonly create?: boolean;
  readonly delete?: boolean;
  /** Caps the entire request, including targets already at the desired value. */
  readonly maxChanges: number;
  readonly protectedIds?: readonly (string | number)[];
  readonly validate?: (rows: readonly DataRow[]) => void;
}
export type SelectorEdit =
  | { readonly op: 'mark'; readonly value: boolean }
  | { readonly op: 'set'; readonly values: DataRow }
  | { readonly op: 'create'; readonly rows: readonly DataRow[] }
  | { readonly op: 'delete' };
export interface EditInput {
  readonly language: SelectorLanguage;
  readonly view: SelectorView<DataRow>;
  readonly kind: string;
  readonly policy: EditPolicy;
  readonly selection?: Selection;
  readonly edit: unknown;
}
interface Change {
  readonly id: string | number;
  readonly before?: DataRow;
  readonly after?: DataRow;
}
export interface EditPreview extends Pick<Selection, 'domain' | 'kind' | 'view'> {
  readonly edit: SelectorEdit;
  readonly targets: readonly { readonly index: number; readonly id: string | number }[];
  readonly changes: readonly Change[];
}

function fail(code: string, path: string, expected: string): never {
  throw new SelectorDiagnostic(code, path, expected);
}

function safeName(name: string): boolean {
  return name !== '__proto__' && name !== 'prototype' && name !== 'constructor';
}

// Only JSON data properties may cross the edit/approval boundary. In particular,
// do not invoke accessors or toJSON when inspecting an untrusted preview.
function dataProperty(value: object, key: PropertyKey): boolean {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return !!descriptor?.enumerable && Object.hasOwn(descriptor, 'value');
}
function plain(value: unknown): value is Record<string, unknown> {
  return record(value) && Reflect.ownKeys(value).every(key =>
    typeof key === 'string' && safeName(key) && dataProperty(value, key));
}
function list(value: unknown): value is readonly unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype ||
      Reflect.ownKeys(value).length !== value.length + 1) return false;
  for (let i = 0; i < value.length; i++) if (!dataProperty(value, i)) return false;
  return true;
}
function shape(value: unknown, path: string, required: readonly string[], optional: readonly string[] = []): void {
  if (!plain(value) || required.some(key => !Object.hasOwn(value, key)) ||
      Object.keys(value).some(key => !required.includes(key) && !optional.includes(key))) {
    fail('INVALID', path, `plain record with ${required.join(', ')}${optional.length ? ` and optional ${optional.join(', ')}` : ''}`);
  }
}
function identifier(value: unknown): value is string | number {
  return typeof value === 'string' ? !!value.trim() : Number.isFinite(value);
}
function snapshot(row: DataRow): DataRow {
  return Object.isFrozen(row) ? row : Object.freeze({ ...row });
}

function checkPolicy(policy: EditPolicy, scope: SelectorKind): void {
  shape(policy, 'policy', ['fields', 'maxChanges'], ['mark', 'create', 'delete', 'protectedIds', 'validate']);
  if (!Number.isSafeInteger(policy.maxChanges) || policy.maxChanges < 1) fail('INVALID', 'policy.maxChanges', 'positive safe integer');
  if (!list(policy.fields) || policy.fields.some(k => typeof k !== 'string' || !safeName(k) || !Object.hasOwn(scope.facts, k))) {
    fail('INVALID', 'policy.fields', 'declared fields');
  }
  const { mark, protectedIds, validate } = policy;
  if (mark !== undefined && (typeof mark !== 'string' || !safeName(mark) || !Object.hasOwn(scope.facts, mark) || scope.facts[mark] !== 'boolean')) {
    fail('INVALID', 'policy.mark', 'declared boolean field');
  }
  for (const op of ['create', 'delete'] as const) {
    if (policy[op] !== undefined && typeof policy[op] !== 'boolean') fail('INVALID', `policy.${op}`, 'boolean');
  }
  if (protectedIds !== undefined && (!list(protectedIds) || protectedIds.some(id => !identifier(id) || typeof id !== scope.facts[scope.key!]))) {
    fail('INVALID', 'policy.protectedIds', 'stable keys of this kind');
  }
  if (validate !== undefined && typeof validate !== 'function') fail('INVALID', 'policy.validate', 'validation function');
}

function checkFields(value: unknown, scope: SelectorKind, path: string, writable?: readonly string[]): asserts value is DataRow {
  if (!plain(value)) fail('INVALID', path, 'flat data record');
  for (const field of Object.keys(value)) {
    const p = `${path}.${field}`;
    if (!Object.hasOwn(scope.facts, field)) fail('UNSUPPORTED', p, 'declared field');
    if (writable && !writable.includes(field)) fail('FORBIDDEN', p, 'writable field');
    const type = scope.facts[field]!;
    if (!typed(value[field], type)) fail('INVALID', p, type);
    const values = scope.terms?.facts?.[field]?.values;
    if (values && !Object.hasOwn(values, String(value[field]))) fail('UNSUPPORTED', p, Object.keys(values).join(' | '));
  }
}

function checkCount(count: number, max: number, path: string): void {
  if (!count) fail('INVALID', path, 'nonempty array');
  if (count > max) fail('BUDGET', path, `at most ${max} targets`);
}

function readEdit(edit: unknown, scope: SelectorKind, policy: EditPolicy): SelectorEdit {
  if (!plain(edit) || !Object.hasOwn(edit, 'op')) fail('INVALID', 'edit', 'operation record');
  switch (edit.op) {
    case 'mark':
      shape(edit, 'edit', ['op', 'value']);
      if (!policy.mark) fail('FORBIDDEN', 'edit.op', 'mark permission');
      if (typeof edit.value !== 'boolean') fail('INVALID', 'edit.value', 'boolean');
      return Object.freeze({ op: 'mark', value: edit.value });
    case 'set': {
      shape(edit, 'edit', ['op', 'values']);
      const { values } = edit;
      checkFields(values, scope, 'edit.values', policy.fields);
      if (!Object.keys(values).length) fail('INVALID', 'edit.values', 'at least one field');
      if (Object.hasOwn(values, scope.key!)) fail('FORBIDDEN', 'edit.values', 'stable key cannot change');
      return Object.freeze({ op: 'set', values: snapshot(values) });
    }
    case 'create': {
      shape(edit, 'edit', ['op', 'rows']);
      if (policy.create !== true) fail('FORBIDDEN', 'edit.op', 'create permission');
      if (!list(edit.rows)) fail('INVALID', 'edit.rows', 'array of data records');
      checkCount(edit.rows.length, policy.maxChanges, 'edit.rows');
      const fields = [...policy.fields, scope.key!];
      const rows = edit.rows.map((row, i) => {
        checkFields(row, scope, `edit.rows[${i}]`, fields);
        return snapshot(row);
      });
      return Object.freeze({ op: 'create', rows: Object.freeze(rows) });
    }
    case 'delete':
      shape(edit, 'edit', ['op']);
      if (policy.delete !== true) fail('FORBIDDEN', 'edit.op', 'delete permission');
      return Object.freeze({ op: 'delete' });
    default:
      fail('UNSUPPORTED', 'edit.op', 'mark | set | create | delete');
  }
}

function selectedIndices(input: EditInput, edit: SelectorEdit, size: number): Map<number, number> {
  const { selection, kind, view, policy } = input;
  const indices = new Map<number, number>();
  if (edit.op === 'create') {
    if (selection !== undefined) fail('INVALID', 'selection', 'no selection for create');
    return indices;
  }
  if (!selection) fail('INVALID', 'selection', 'selection required');
  shape(selection, 'selection', ['domain', 'view', 'kind', 'status', 'yes', 'unknown']);
  const yes = consume(selection, view);
  if (selection.kind !== kind) fail('STALE', 'selection.kind', kind);
  if (!list(selection.unknown) || selection.unknown.length) fail('INCOMPLETE', 'selection.unknown', 'no unknown rows');
  if (!list(yes)) fail('INVALID', 'selection.yes', 'array of indices');
  checkCount(yes.length, policy.maxChanges, 'selection.yes');
  for (const index of yes) {
    if (!Number.isInteger(index) || index < 0 || index >= size || indices.has(index)) {
      fail('INVALID', 'selection.yes', 'distinct indices in view');
    }
    indices.set(index, indices.size);
  }
  return indices;
}

// Walk the trusted, bounded-depth snapshot. Key order can change across a JSON round trip.
function matches(expected: unknown, supplied: unknown): boolean {
  if (expected === supplied) return true;
  if (Array.isArray(expected)) {
    return list(supplied) && expected.length === supplied.length && expected.every((item, i) => matches(item, supplied[i]));
  }
  if (!record(expected) || !plain(supplied)) return false;
  const keys = Object.keys(expected);
  return keys.length === Object.keys(supplied).length && keys.every(key =>
    Object.hasOwn(supplied, key) && matches(expected[key], supplied[key]));
}

interface Projection {
  readonly patches?: readonly DataRow[];
}

function prepare(input: EditInput, approval?: { preview: unknown }, projection?: Projection) {
  shape(input, 'input', ['language', 'view', 'kind', 'policy', 'edit'], ['selection']);
  const { language, kind, view, policy } = input;
  if (!identifier(view.id)) fail('INVALID', 'view.id', 'nonempty string or finite revision number');
  const schema = language.describe(view.domain);
  if (typeof kind !== 'string' || !Object.hasOwn(schema, kind)) fail('UNSUPPORTED', 'kind', 'declared kind');
  const scope = schema[kind]!;
  const key = scope.key;
  if (!key || !safeName(key)) fail('UNSUPPORTED', 'kind', 'stable key required');
  checkPolicy(policy, scope);
  const edit = readEdit(input.edit, scope, policy);
  const rows = view.rows[kind];
  if (!Object.hasOwn(view.rows, kind) || !list(rows)) fail('DATA', `view.rows.${kind}`, 'array of data records');
  const selected = selectedIndices(input, edit, rows.length);
  const protectedIds = new Set(policy.protectedIds);
  const seen = new Set<string | number>();
  function register(row: DataRow, field: string, path: string, target: boolean) {
    const id = row[field];
    if (!Object.hasOwn(row, field) || !identifier(id) || seen.has(id)) fail('DATA', `${path}.${field}`, 'unique stable key');
    if (target && protectedIds.has(id)) fail('FORBIDDEN', `${path}.${field}`, 'unprotected key');
    seen.add(id);
    return id;
  }

  const uniform = edit.op === 'mark' ? { [policy.mark!]: edit.value } : edit.op === 'set' ? edit.values : undefined;
  const patches = projection?.patches;
  if (patches && (edit.op !== 'set' || patches.length !== selected.size)) fail('INVALID', 'patches', 'one set per selected row');
  const fields = uniform && Object.keys(uniform);
  const changes: Change[] = [];
  const targets: { index: number; id: string | number }[] = [];
  const result: DataRow[] | undefined = approval || policy.validate || projection ? [] : undefined;
  for (let index = 0; index < rows.length; index++) {
    const path = `view.rows.${kind}[${index}]`;
    const row = rows[index]!;
    checkFields(row, scope, path);
    const rank = selected.get(index);
    const id = register(row, key, path, rank !== undefined);
    if (view.fact(row, key, kind) !== id) fail('DATA', `${path}.${key}`, 'stable key matching the view');
    if (rank !== undefined) {
      // Preserve ranked selection order in the approval and source order in the result.
      targets[rank] = Object.freeze({ index, id });
      if (edit.op === 'delete') {
        changes.push(Object.freeze({ id, before: snapshot(row) }));
        continue;
      }
      const patch = patches ? patches[rank] : uniform;
      if (patches) {
        checkFields(patch, scope, `patches[${rank}]`, policy.fields);
        if (Object.hasOwn(patch, key) || Object.keys(patch).length !== fields!.length || fields!.some(k => !Object.hasOwn(patch, k))) {
          fail('FORBIDDEN', `patches[${rank}]`, 'same mutable fields on every target');
        }
      }
      if (patch && fields!.some(field => row[field] !== patch[field])) {
        const after = Object.freeze({ ...row, ...patch });
        changes.push(Object.freeze({ id, before: snapshot(row), after }));
        result?.push(after);
        continue;
      }
    }
    result?.push(snapshot(row));
  }
  if (edit.op === 'create') {
    for (const [index, after] of edit.rows.entries()) {
      const id = register(after, key, `edit.rows[${index}]`, true);
      changes.push(Object.freeze({ id, after }));
      result?.push(after);
    }
  }
  const preview: EditPreview = Object.freeze({ domain: view.domain, kind, view: view.id, edit,
    targets: Object.freeze(targets), changes: Object.freeze(changes) });
  if (approval && !matches(preview, approval.preview)) fail('STALE', 'preview', 'exact current edit preview');
  if (result) {
    Object.freeze(result);
    policy.validate?.(result);
  }
  return { preview, rows: result ?? rows };
}

/** A private candidate for a larger transaction. Its owner approves the final document, never an intermediate step. */
export function projectRows(input: EditInput, patches?: readonly DataRow[]) {
  const { preview: { changes, targets }, rows } = prepare(input, undefined, { patches });
  return { changes, targets, rows };
}

export function previewEdit(input: EditInput): EditPreview {
  return prepare(input).preview;
}

/** Recompute against the current view and permissions. Only recomputed rows can be returned. */
export function applyEdit(input: EditInput, preview: unknown): readonly DataRow[] {
  return prepare(input, { preview }).rows;
}
