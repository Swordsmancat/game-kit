import { describe, expect, it } from 'vitest';
import { createSelectorLanguage, type Selection, type SelectorView } from '@game-kit/plugin-selector/pure';
import { applyEdit, previewEdit, type DataRow, type EditInput, type EditPolicy } from '../packages/plugin-selector/src/operations';

const domain = 'catalog/v1';
const kind = 'item';
const language = createSelectorLanguage({ domains: { [domain]: { item: {
  key: 'id', facts: { id: 'number', state: 'string', price: 'number', flagged: 'boolean', stock: 'number' },
  terms: { facts: { state: { values: { open: [], closed: [] } } } },
} } } });
const policy: EditPolicy = { fields: ['price', 'state'], mark: 'flagged', create: true, delete: true, maxChanges: 2 };

function catalog() {
  const rows = [
    { id: 9, state: 'open', price: 5, flagged: false, stock: 4 },
    { id: 3, state: 'closed', price: 20, flagged: false, stock: 1 },
    { id: 6, state: 'open', price: 2, flagged: true, stock: 7 },
  ];
  const view: SelectorView<DataRow> = { domain, id: 42, rows: { item: rows }, fact: (row, name) => row[name] };
  const selection = language.compile(domain, 'select item where price < 10').select(view);
  const base = { language, kind, view, policy };
  const input: EditInput = { ...base, selection, edit: { op: 'set', values: { price: 4 } } };
  return { rows, base, selection, input };
}

describe('controlled selector edits', () => {
  it('previews only real differences and applies a transported approval without touching source rows', () => {
    const { input, rows } = catalog();
    const mark = { ...input, edit: { op: 'mark', value: true } };
    const preview = previewEdit(mark);
    expect(preview).toMatchObject({ domain, kind, view: 42, changes: [
      { id: 9, before: rows[0], after: { ...rows[0], flagged: true } },
    ] });
    expect(preview.targets).toEqual([{ index: 0, id: 9 }, { index: 2, id: 6 }]);
    expect(Object.isFrozen(preview.changes[0]!.after)).toBe(true);
    const transported: unknown = JSON.parse(JSON.stringify(preview));
    const result = applyEdit(mark, transported);
    expect(result).toEqual([{ ...rows[0], flagged: true }, rows[1], rows[2]]);
    expect(rows[0]!.flagged).toBe(false);
    expect(Object.isFrozen(rows[0])).toBe(false);
    expect(() => applyEdit({ ...mark, policy: { ...policy, maxChanges: 1 } }, preview)).toThrow(/BUDGET/);
    expect(() => applyEdit({ ...mark, policy: { ...policy, protectedIds: [6] } }, preview)).toThrow(/FORBIDDEN/);
  });

  it('snapshots destination values and rechecks constraints on the entire prospective result at both steps', () => {
    const { input, rows } = catalog();
    const values = { price: 4, state: 'closed' };
    let maxTotal = 28;
    const request = { ...input, edit: { op: 'set', values }, policy: { ...policy, validate(data: readonly DataRow[]) {
      expect(Object.isFrozen(data)).toBe(true);
      expect(data.every(Object.isFrozen)).toBe(true);
      if (data.reduce((sum, row) => sum + Number(row.price), 0) > maxTotal) throw new Error('price cap');
    } } };
    const preview = previewEdit(request);
    expect(applyEdit(request, preview)).toEqual([{ ...rows[0], ...values }, rows[1], { ...rows[2], ...values }]);
    maxTotal = 27;
    expect(() => applyEdit(request, preview)).toThrow('price cap');
    expect(() => previewEdit(request)).toThrow('price cap');
    values.price = 1;
    expect(preview.changes[0]!.after?.price).toBe(4);
    expect(() => applyEdit(request, preview)).toThrow(/STALE/);
    expect(rows.map(row => row.price)).toEqual([5, 20, 2]);
  });

  it('requires a fresh preview on revision, row, selection, permission or approval changes', () => {
    const { input, selection, rows } = catalog();
    const preview = previewEdit(input);
    const changed = { ...input, view: { ...input.view, id: 43 } };
    expect(() => applyEdit(changed, preview)).toThrow(/STALE/);
    expect(() => applyEdit({ ...changed, selection: { ...selection, view: 43 } }, preview)).toThrow(/STALE/);
    expect(() => applyEdit({ ...input, selection: { ...selection, yes: [0] } }, preview)).toThrow(/STALE/);
    expect(() => applyEdit({ ...input, selection: { ...selection, yes: [2, 0] } }, preview)).toThrow(/STALE/);
    expect(() => applyEdit({ ...input, policy: { ...policy, fields: [] } }, preview)).toThrow(/FORBIDDEN/);
    const change = preview.changes[0]!;
    for (const forged of [undefined, { ...preview, extra: true }, { ...preview, changes: [] },
      { ...preview, changes: [{ ...change, after: { ...change.after, stock: 99 } }, preview.changes[1]] },
      { ...preview, changes: [{ ...change, before: { ...change.before, price: 4 } }, preview.changes[1]] },
      { ...preview, get changes(): never { throw new Error('executed getter'); } },
    ]) expect(() => applyEdit(input, forged)).toThrow(/STALE/);
    rows[0]!.stock = 0;
    expect(preview.changes[0]!.before?.stock).toBe(4);
    expect(() => applyEdit(input, preview)).toThrow(/STALE/);
  });

  it('creates only fresh keys and removes the selected rows by their original indices', () => {
    const { input, base, rows } = catalog();
    const added = { id: 1, state: 'open', price: 10 };
    const create = { ...base, edit: { op: 'create', rows: [added] } };
    const preview = previewEdit(create);
    expect(preview.changes).toEqual([{ id: 1, after: added }]);
    expect(applyEdit(create, preview)).toEqual([...rows, added]);
    expect(() => previewEdit({ ...input, edit: create.edit })).toThrow(/INVALID/);
    expect(() => applyEdit({ ...create, policy: { ...policy, create: false } }, preview)).toThrow(/FORBIDDEN/);
    for (const batch of [[], [{ price: 3 }], [{ ...added, id: 3 }], [added, added], [{ ...added, stock: 1 }],
      [{ ...added, state: 'sold' }], [added, { id: 2 }, { id: 4 }]]) {
      expect(() => previewEdit({ ...base, edit: { op: 'create', rows: batch } })).toThrow(/INVALID|DATA|FORBIDDEN|UNSUPPORTED|BUDGET/);
    }
    const remove = { ...input, edit: { op: 'delete' } };
    const deletion = previewEdit(remove);
    expect(deletion.changes).toEqual([{ id: 9, before: rows[0] }, { id: 6, before: rows[2] }]);
    expect(applyEdit(remove, deletion)).toEqual([rows[1]]);
    expect(() => applyEdit({ ...remove, policy: { ...policy, delete: false } }, deletion)).toThrow(/FORBIDDEN/);
    expect(rows.map(row => row.id)).toEqual([9, 3, 6]);
  });

  it('rejects incomplete, empty, ambiguous or out-of-scope targets even for handcrafted selections', () => {
    const { input, selection, rows } = catalog();
    const invalid: Partial<Selection>[] = [
      { domain: 'other' }, { kind: 'other' }, { status: 'incomplete' }, { unknown: [1] },
      { yes: [] }, { yes: [0, 0] }, { yes: [3] }, { yes: [-1] }, { yes: [0.5] },
    ];
    expect(() => previewEdit({ ...input, selection: undefined })).toThrow(/INVALID/);
    for (const patch of invalid) {
      expect(() => previewEdit({ ...input, selection: { ...selection, ...patch } })).toThrow(/STALE|INVALID|INCOMPLETE/);
    }
    rows[1]!.id = 9;
    expect(() => previewEdit(input)).toThrow(/DATA.*unique/);
  });

  it('accepts only declared scalar fields and exact, inert operation shapes', () => {
    const { input } = catalog();
    for (const values of [{}, { price: '4' }, { price: Infinity }, { price: null }, { state: 'sold' },
      { price: { value: 4 } }, { 'item.price': 5 }, { flagged: true }, { stock: 2 },
      { get price(): never { throw new Error('executed getter'); } }, JSON.parse('{"__proto__":{"price":4}}')]) {
      expect(() => previewEdit({ ...input, edit: { op: 'set', values } })).toThrow(/INVALID|UNSUPPORTED|FORBIDDEN/);
    }
    expect(() => previewEdit({ ...input, policy: { ...policy, fields: ['id'] }, edit: { op: 'set', values: { id: 7 } } })).toThrow(/FORBIDDEN/);
    expect(() => previewEdit({ ...input, edit: { op: 'delete', where: true } })).toThrow(/INVALID/);
    expect(() => previewEdit({ ...input, edit: { op: 'mark', value: 1 } })).toThrow(/INVALID/);
    expect(() => previewEdit({ ...input, edit: { op: 'mark', value: false }, policy: { fields: [], maxChanges: 2 } })).toThrow(/FORBIDDEN/);
  });
});
