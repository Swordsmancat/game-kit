interface Anchor {
  readonly level: number;
  readonly value: number;
}

interface GrowthColumn {
  readonly unit: string;
  readonly curve: 'linear' | 'geometric' | 'step';
  readonly anchors: readonly Anchor[];
  readonly rounding: 'round' | 'floor' | 'ceil' | 'none';
  readonly overrides?: Readonly<Record<string, number>>;
  readonly cumulative?: boolean;
}

export interface GrowthTableSpec {
  readonly version: string;
  readonly levels: number;
  readonly columns: Readonly<Record<string, GrowthColumn>>;
}

export interface GrowthTable {
  readonly version: string;
  readonly units: Readonly<Record<string, string>>;
  readonly rows: readonly {
    readonly level: number;
    readonly values: Readonly<Record<string, number>>;
    /** Inclusive running totals for additive columns only. */
    readonly cumulative: Readonly<Record<string, number>>;
  }[];
}

interface ChangedCell {
  readonly column: string;
  readonly level: number;
  readonly before: number;
  readonly after: number;
  readonly cumulativeBefore: number | null;
  readonly cumulativeAfter: number | null;
}

interface ChangedRange {
  readonly column: string;
  readonly fromLevel: number;
  readonly toLevel: number;
}

export interface GrowthTableDiff {
  readonly beforeVersion: string;
  readonly afterVersion: string;
  readonly addedColumns: readonly string[];
  readonly removedColumns: readonly string[];
  readonly addedLevels: readonly number[];
  readonly removedLevels: readonly number[];
  readonly unitChanges: readonly { readonly column: string; readonly before: string; readonly after: string }[];
  /** Inclusive contiguous runs, including levels where only a running total changed. */
  readonly changedRanges: readonly ChangedRange[];
  readonly changedCells: readonly ChangedCell[];
}

const maxLevels = 100_000;
const maxCells = 1_000_000;

function record(value: unknown, path: string, allowed?: readonly string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) {
    throw new Error(`${path} must be a JSON object`);
  }
  if (allowed) {
    for (const key in value) {
      if (!allowed.includes(key)) throw new Error(`${path}.${key} is unknown`);
    }
  }
}

function text(value: unknown, path: string): asserts value is string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${path} must be a nonempty string`);
}

function finite(value: unknown, path: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${path} must be finite`);
}

function dimensions(levels: unknown, keys: string[], path: string): asserts levels is number {
  if (typeof levels !== 'number' || !Number.isInteger(levels) || levels < 1 || levels > maxLevels) {
    throw new Error(`${path} must be an integer in 1..${maxLevels}`);
  }
  if (!keys.length || keys.length > 1024 || keys.length * levels > maxCells) {
    throw new Error(`${path} requires 1..1024 columns and at most ${maxCells} cells`);
  }
  for (const key of keys) text(key, `${path} column name`);
}

function validateColumn(value: unknown, levels: number, path: string): asserts value is GrowthColumn {
  record(value, path, ['unit', 'curve', 'anchors', 'rounding', 'overrides', 'cumulative']);
  text(value.unit, `${path}.unit`);
  const { curve, rounding, anchors, overrides, cumulative } = value;
  if (curve !== 'linear' && curve !== 'geometric' && curve !== 'step') {
    throw new Error(`${path}.curve must be linear, geometric or step`);
  }
  if (rounding !== 'round' && rounding !== 'floor' && rounding !== 'ceil' && rounding !== 'none') {
    throw new Error(`${path}.rounding must be round, floor, ceil or none`);
  }
  if (cumulative !== undefined && typeof cumulative !== 'boolean') throw new Error(`${path}.cumulative must be boolean`);
  if (!Array.isArray(anchors) || !anchors.length || anchors.length > levels) {
    throw new Error(`${path}.anchors must contain 1..${levels} entries`);
  }
  let previous = 0;
  for (let i = 0; i < anchors.length; i++) {
    const at = `${path}.anchors[${i}]`;
    const anchor: unknown = anchors[i];
    record(anchor, at, ['level', 'value']);
    const level = anchor.level;
    if (typeof level !== 'number' || !Number.isInteger(level) || level <= previous || level > levels || (!i && level !== 1)) {
      throw new Error(`${at}.level must start at 1 and increase strictly through ${levels}`);
    }
    finite(anchor.value, `${at}.value`);
    if (curve === 'geometric' && anchor.value <= 0) throw new Error(`${at}.value must be positive for geometric curves`);
    previous = level;
  }
  if (anchors.length > 1 && previous !== levels) throw new Error(`${path}.anchors must end at level ${levels}`);
  if (overrides !== undefined) {
    record(overrides, `${path}.overrides`);
    for (const key in overrides) {
      if (!/^[1-9]\d*$/.test(key) || Number(key) > levels) throw new Error(`${path}.overrides.${key} must name a level in 1..${levels}`);
      finite(overrides[key], `${path}.overrides.${key}`);
    }
  }
}

function interpolate(a: Anchor, b: Anchor, level: number, curve: GrowthColumn['curve']): number {
  const span = b.level - a.level;
  const offset = level - a.level;
  const t = offset / span;
  if (curve === 'linear') {
    // Weight before dividing so whole-number breakpoints survive a repeating fraction.
    const weighted = a.value * (span - offset) + b.value * offset;
    return Number.isFinite(weighted) ? weighted / span : a.value * (1 - t) + b.value * t;
  }
  const ratio = b.value / a.value;
  return Number.isFinite(ratio) && ratio >= 2 ** -1022
    ? a.value * ratio ** t
    : Math.exp(Math.log(a.value) * (1 - t) + Math.log(b.value) * t);
}

function settle(value: number, mode: GrowthColumn['rounding'], interpolated: boolean): number {
  if (mode === 'none') return value;
  // Correct interpolation noise at the relevant decision boundary only. Never move explicit inputs.
  if (interpolated) {
    const boundary = mode === 'round' ? Math.floor(value) + 0.5 : Math.round(value);
    if (Math.abs(value - boundary) <= Math.min(1e-9, 8 * Number.EPSILON * Math.abs(value))) value = boundary;
  }
  const result = Math[mode](value);
  return result === 0 ? 0 : result;
}

// Compensated summation keeps small contributions across large, cancelling adjustments.
class RunningTotal {
  private sum = 0;
  private correction = 0;

  add(value: number): number {
    const next = this.sum + value;
    this.correction += Math.abs(this.sum) >= Math.abs(value) ? (this.sum - next) + value : (value - next) + this.sum;
    this.sum = next;
    return next + this.correction;
  }
}

/** Generates a forecast. Overrides replace a single input to rounding, never a segment endpoint. */
export function compileGrowthTable(input: unknown): GrowthTable {
  record(input, 'growth', ['version', 'levels', 'columns']);
  const { version, levels, columns } = input;
  text(version, 'growth.version');
  record(columns, 'growth.columns');
  const keys = Object.keys(columns);
  dimensions(levels, keys, 'growth.levels');
  const units: Record<string, string> = Object.create(null);
  const series = keys.map(key => {
    const column = columns[key];
    validateColumn(column, levels, `growth.columns.${key}`);
    units[key] = column.unit;
    return { key, column, index: 0, total: column.cumulative ? new RunningTotal() : null };
  });
  const rows = Array.from({ length: levels }, (_, i) => {
    const level = i + 1;
    const values: Record<string, number> = Object.create(null);
    const cumulative: Record<string, number> = Object.create(null);
    for (const state of series) {
      const { key, column, total } = state;
      const { anchors, curve, overrides } = column;
      if (anchors[state.index + 1]?.level === level) state.index++;
      const a = anchors[state.index]!;
      const b = anchors[state.index + 1];
      const override = overrides?.[level];
      const between = override === undefined && curve !== 'step' && b !== undefined && level !== a.level && a.value !== b.value;
      const value = settle(between ? interpolate(a, b, level, curve) : override ?? a.value, column.rounding, between);
      if (!Number.isFinite(value)) throw new Error(`growth.columns.${key} overflow at level ${level}`);
      values[key] = value;
      if (total) {
        const sum = total.add(value);
        if (!Number.isFinite(sum)) throw new Error(`growth.columns.${key}.cumulative overflow at level ${level}`);
        cumulative[key] = sum;
      }
    }
    return { level, values, cumulative };
  });
  return { version, units, rows };
}

function validateTable(table: GrowthTable, path: string): string[] {
  record(table, path, ['version', 'units', 'rows']);
  text(table.version, `${path}.version`);
  record(table.units, `${path}.units`);
  const keys = Object.keys(table.units);
  if (!Array.isArray(table.rows)) throw new Error(`${path}.rows must be an array`);
  dimensions(table.rows.length, keys, `${path}.rows.length`);
  for (const key of keys) text(table.units[key], `${path}.units.${key}`);
  const totals = new Map<string, RunningTotal>();
  for (let i = 0; i < table.rows.length; i++) {
    const at = `${path}.rows[${i}]`;
    const row = table.rows[i]!;
    record(row, at, ['level', 'values', 'cumulative']);
    if (row.level !== i + 1) throw new Error(`${at}.level must be ${i + 1}`);
    record(row.values, `${at}.values`);
    record(row.cumulative, `${at}.cumulative`);
    for (const key in row.values) {
      if (!Object.hasOwn(table.units, key)) throw new Error(`${at}.values.${key} has no unit`);
    }
    for (const key in row.cumulative) {
      if (!Object.hasOwn(table.units, key) || (i && !totals.has(key))) throw new Error(`${at}.cumulative.${key} is unknown`);
      if (!i) totals.set(key, new RunningTotal());
    }
    for (const key of keys) {
      const value = row.values[key];
      finite(value, `${at}.values.${key}`);
      const total = totals.get(key);
      if (total) {
        const sum = row.cumulative[key];
        finite(sum, `${at}.cumulative.${key}`);
        if (sum !== total.add(value)) throw new Error(`${at}.cumulative.${key} does not match the running total`);
      }
    }
  }
  return keys;
}

function extraLevels(count: number, other: number): number[] {
  return Array.from({ length: Math.max(0, count - other) }, (_, i) => other + i + 1);
}

/** Structural changes are separate from numeric comparisons on shared levels with matching units. */
export function diffGrowthTables(before: GrowthTable, after: GrowthTable): GrowthTableDiff {
  const oldKeys = validateTable(before, 'before');
  const newKeys = validateTable(after, 'after');
  const unitChanges: { column: string; before: string; after: string }[] = [];
  const changedRanges: ChangedRange[] = [];
  const changedCells: ChangedCell[] = [];
  const shared = Math.min(before.rows.length, after.rows.length);
  for (const column of oldKeys) {
    if (!Object.hasOwn(after.units, column)) continue;
    if (before.units[column] !== after.units[column]) {
      unitChanges.push({ column, before: before.units[column]!, after: after.units[column]! });
      continue;
    }
    let fromLevel = 0;
    for (let i = 0; i < shared; i++) {
      const a = before.rows[i]!;
      const b = after.rows[i]!;
      const left = a.values[column]!;
      const right = b.values[column]!;
      const cumulativeBefore = Object.hasOwn(a.cumulative, column) ? a.cumulative[column]! : null;
      const cumulativeAfter = Object.hasOwn(b.cumulative, column) ? b.cumulative[column]! : null;
      if (left !== right || cumulativeBefore !== cumulativeAfter) {
        if (!fromLevel) fromLevel = a.level;
        changedCells.push({ column, level: a.level, before: left, after: right, cumulativeBefore, cumulativeAfter });
      } else if (fromLevel) {
        changedRanges.push({ column, fromLevel, toLevel: i });
        fromLevel = 0;
      }
    }
    if (fromLevel) changedRanges.push({ column, fromLevel, toLevel: shared });
  }
  return {
    beforeVersion: before.version, afterVersion: after.version,
    addedColumns: newKeys.filter(key => !Object.hasOwn(before.units, key)),
    removedColumns: oldKeys.filter(key => !Object.hasOwn(after.units, key)),
    addedLevels: extraLevels(after.rows.length, before.rows.length),
    removedLevels: extraLevels(before.rows.length, after.rows.length),
    unitChanges, changedRanges, changedCells,
  };
}
