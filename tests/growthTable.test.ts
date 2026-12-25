import { describe, expect, it } from 'vitest';
import { compileGrowthTable, diffGrowthTables, type GrowthTableSpec } from '@game-kit/sim-tools';

type Column = GrowthTableSpec['columns'][string];
const price: Column = {
  unit: 'coins', curve: 'linear', rounding: 'round', cumulative: true,
  anchors: [{ level: 1, value: 1.4 }, { level: 3, value: 4.4 }, { level: 5, value: 2.4 }],
};
const spec = { version: 'a', levels: 5, columns: { price } } satisfies GrowthTableSpec;

function values(column: Partial<Column>, levels = 5) {
  return compileGrowthTable({ ...spec, levels, columns: { price: { ...price, ...column } } })
    .rows.map(row => row.values.price);
}

describe('Growth forecasts', () => {
  it('rounds each level before accumulation and keeps overrides local even on a shared anchor', () => {
    const table = compileGrowthTable({ ...spec, columns: {
      price: { ...price, overrides: { 3: 0.6 } },
      armor: { ...price, unit: 'points', curve: 'step', rounding: 'none', cumulative: false },
    } });
    expect(table.units).toEqual({ price: 'coins', armor: 'points' });
    expect(table.rows.map(row => [row.level, row.values.price, row.values.armor, row.cumulative])).toEqual([
      [1, 1, 1.4, { price: 1 }], [2, 3, 1.4, { price: 4 }], [3, 1, 4.4, { price: 5 }],
      [4, 3, 4.4, { price: 8 }], [5, 2, 2.4, { price: 10 }],
    ]);
  });

  it('holds a single anchor and applies Math.round ties toward positive infinity', () => {
    expect(values({ anchors: [{ level: 1, value: -1.5 }], overrides: { 2: -0.5, 3: 1.5 } }))
      .toEqual([-1, 0, 2, -1, -1]);
    expect(values({ anchors: [{ level: 1, value: 0.01 }], rounding: 'ceil' }, 1)).toEqual([1]);
  });

  it('preserves exact geometric endpoints and corrects arithmetic noise at interior integer boundaries', () => {
    const anchors = [{ level: 1, value: 1 }, { level: 4, value: 1000 }, { level: 7, value: 1 }];
    for (const rounding of ['floor', 'ceil'] as const) {
      expect(values({ anchors, curve: 'geometric', rounding }, 7)).toEqual([1, 10, 100, 1000, 100, 10, 1]);
    }
    expect(values({ anchors: [{ level: 1, value: 1 - Number.EPSILON }], rounding: 'floor',
      overrides: { 2: 2 - Number.EPSILON } }, 2)).toEqual([0, 1]);
    expect(values({ anchors: [{ level: 1, value: 1e-20 }, { level: 3, value: 2e-20 }], rounding: 'ceil' }, 3))
      .toEqual([1, 1, 1]);
  });

  it('interpolates finite extreme endpoints without overflowing intermediate ratios or differences', () => {
    const max = Number.MAX_VALUE;
    expect(values({ anchors: [{ level: 1, value: -max }, { level: 3, value: max }] }, 3)).toEqual([-max, 0, max]);
    expect(values({ curve: 'geometric', rounding: 'none', anchors: [{ level: 1, value: 1e-300 }, { level: 3, value: 1e300 }] }, 3))
      .toEqual([1e-300, 1, 1e300]);
  });

  it('retains small contributions after cancellation and supports arbitrary JSON column names', () => {
    const column = { ...price, anchors: [{ level: 1, value: 1e16 }], overrides: { 2: 1, 3: -1e16 } };
    const table = compileGrowthTable({ ...spec, levels: 3, columns: { ['__proto__']: column } });
    expect(table.rows[2]!.cumulative['__proto__']).toBe(1);
    expect(diffGrowthTables(table, JSON.parse(JSON.stringify(table))).changedCells).toEqual([]);
  });

  it.each([
    [{ unit: ' ' }, 'unit'], [{ curve: 'power' }, 'curve'], [{ rounding: 'bankers' }, 'rounding'],
    [{ round: true }, 'round'], [{ cumulative: 1 }, 'cumulative'], [{ anchors: [] }, 'anchors'],
    [{ anchors: [{ level: 2, value: 1 }] }, 'anchors[0].level'],
    [{ anchors: [{ level: 1, value: 1, rate: 2 }] }, 'anchors[0].rate'],
    [{ anchors: [{ level: 1, value: 1 }, { level: 1, value: 2 }] }, 'anchors[1].level'],
    [{ anchors: [{ level: 1, value: 1 }, { level: 4, value: 2 }] }, 'anchors'],
    [{ anchors: [{ level: 1, value: Infinity }] }, 'anchors[0].value'],
    [{ curve: 'geometric', anchors: [{ level: 1, value: 0 }] }, 'anchors[0].value'],
    [{ overrides: { '01': 2 } }, 'overrides.01'], [{ overrides: { 6: 0 } }, 'overrides.6'],
    [{ overrides: { 2: NaN } }, 'overrides.2'], [{ overrides: [] }, 'overrides'],
    [{ anchors: [{ level: 1, value: Number.MAX_VALUE }] }, 'cumulative overflow at level 2'],
  ] as const)('rejects malformed columns with a field path for %o', (patch, path) => {
    expect(() => compileGrowthTable({ ...spec, columns: { price: { ...price, ...patch } } }))
      .toThrow(`growth.columns.price.${path}`);
  });

  it('rejects invalid declarations and bounds dense allocation before generating rows', () => {
    expect(() => compileGrowthTable({ ...spec, version: '' })).toThrow('version');
    expect(() => compileGrowthTable({ ...spec, level: 5 })).toThrow('growth.level is unknown');
    expect(() => compileGrowthTable({ ...spec, columns: {} })).toThrow('columns');
    for (const levels of [0, 1.5, 2 ** 32]) expect(() => compileGrowthTable({ ...spec, levels })).toThrow('levels');
    const columns = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [i, price]));
    expect(() => compileGrowthTable({ ...spec, levels: 100_000, columns })).toThrow('cells');
  });
});

describe('Growth forecast comparisons', () => {
  it('reports downstream cumulative changes, splitting ranges when totals converge again', () => {
    const flat = { ...price, anchors: [{ level: 1, value: 10 }] };
    const before = compileGrowthTable({ ...spec, columns: { price: flat } });
    const after = compileGrowthTable({ ...spec, version: 'b', columns: {
      price: { ...flat, overrides: { 1: 8, 3: 12, 5: 11 } },
    } });
    const diff = diffGrowthTables(before, after);
    expect(diff.changedRanges).toEqual([
      { column: 'price', fromLevel: 1, toLevel: 3 }, { column: 'price', fromLevel: 5, toLevel: 5 },
    ]);
    expect(diff.changedCells).toEqual([
      { column: 'price', level: 1, before: 10, after: 8, cumulativeBefore: 10, cumulativeAfter: 8 },
      { column: 'price', level: 2, before: 10, after: 10, cumulativeBefore: 20, cumulativeAfter: 18 },
      { column: 'price', level: 3, before: 10, after: 12, cumulativeBefore: 30, cumulativeAfter: 30 },
      { column: 'price', level: 5, before: 10, after: 11, cumulativeBefore: 50, cumulativeAfter: 51 },
    ]);
  });

  it('separates structural and unit changes from numeric changes in either direction', () => {
    const flat = { ...price, anchors: [{ level: 1, value: 1 }] };
    const before = compileGrowthTable({ ...spec, columns: { price, old: flat } });
    const after = compileGrowthTable({ version: 'b', levels: 3, columns: { price: { ...flat, unit: 'gems' }, next: flat } });
    expect(diffGrowthTables(before, after)).toEqual({
      beforeVersion: 'a', afterVersion: 'b', addedColumns: ['next'], removedColumns: ['old'],
      addedLevels: [], removedLevels: [4, 5], unitChanges: [{ column: 'price', before: 'coins', after: 'gems' }],
      changedCells: [], changedRanges: [],
    });
    expect(diffGrowthTables(after, before).addedLevels).toEqual([4, 5]);
  });

  it('distinguishes absent totals from zero and rejects corrupted imported rows', () => {
    const zero = { ...price, anchors: [{ level: 1, value: 0 }] };
    const a = compileGrowthTable({ ...spec, levels: 1, columns: { price: zero } });
    const b = compileGrowthTable({ ...spec, levels: 1, columns: { price: { ...zero, cumulative: false } } });
    expect(diffGrowthTables(a, b).changedCells[0]).toMatchObject({ cumulativeBefore: 0, cumulativeAfter: null });
    const row = a.rows[0]!;
    expect(() => diffGrowthTables(a, { ...b, rows: [{ ...row, level: 2 }] })).toThrow('after.rows[0].level');
    expect(() => diffGrowthTables({ ...a, rows: [{ ...row, cumulative: { price: 1 } }] }, b)).toThrow('before.rows[0].cumulative.price');
    expect(() => diffGrowthTables(a, { ...b, rows: [{ ...row, values: {} }] })).toThrow('after.rows[0].values.price');
  });
});
