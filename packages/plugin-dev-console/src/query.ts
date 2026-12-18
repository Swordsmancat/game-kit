/**
 * Safe restricted path queries, assertions, and bounded state diffs.
 * Rejects prototype-pollution segments and arbitrary code execution.
 * ZERO DOM / ZERO Node I/O.
 */
import type { AssertionOp, PlanAssertion } from './protocol';

const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

export const VALID_ASSERTION_OPS: ReadonlySet<AssertionOp> = new Set([
  'equals',
  'notEquals',
  'contains',
  'gte',
  'lte',
  'gt',
  'lt',
  'exists',
]);

export function parsePathSegments(path: string): readonly string[] | null {
  if (typeof path !== 'string' || path.trim().length === 0) return null;
  const segments = path.split('.');
  for (const seg of segments) {
    if (seg.length === 0 || FORBIDDEN_SEGMENTS.has(seg)) return null;
  }
  return segments;
}

export function getByPath(root: unknown, path: string): { readonly found: boolean; readonly value: unknown } {
  const segments = parsePathSegments(path);
  if (!segments) return { found: false, value: undefined };
  let cur: unknown = root;
  for (const seg of segments) {
    if (cur === null || cur === undefined || typeof cur !== 'object') {
      return { found: false, value: undefined };
    }
    if (Array.isArray(cur)) {
      const idx = Number(seg);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) {
        return { found: false, value: undefined };
      }
      cur = cur[idx];
    } else {
      const rec = cur as Record<string, unknown>;
      if (!Object.prototype.hasOwnProperty.call(rec, seg)) {
        return { found: false, value: undefined };
      }
      cur = rec[seg];
    }
  }
  return { found: true, value: cur };
}

export function selectFields(root: unknown, fields: readonly string[]): Readonly<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const path of fields) {
    const res = getByPath(root, path);
    out[path] = res.found ? res.value : undefined;
  }
  return out;
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const recA = a as Record<string, unknown>;
    const recB = b as Record<string, unknown>;
    const keysA = Object.keys(recA);
    const keysB = Object.keys(recB);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (!Object.prototype.hasOwnProperty.call(recB, k)) return false;
      if (!deepEqual(recA[k], recB[k])) return false;
    }
    return true;
  }
  return false;
}

export function evaluateAssertion(
  state: unknown,
  assertion: PlanAssertion,
): { readonly ok: boolean; readonly actual: unknown; readonly message: string } {
  const resolved = getByPath(state, assertion.path);
  const actual = resolved.value;
  const expected = assertion.value;

  switch (assertion.op) {
    case 'exists': {
      const ok = resolved.found && actual !== undefined && actual !== null;
      return { ok, actual, message: ok ? 'ok' : `Expected path "${assertion.path}" to exist` };
    }
    case 'equals': {
      const ok = resolved.found && deepEqual(actual, expected);
      return {
        ok,
        actual,
        message: ok ? 'ok' : `Assertion failed at "${assertion.path}": expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
      };
    }
    case 'notEquals': {
      const ok = resolved.found && !deepEqual(actual, expected);
      return {
        ok,
        actual,
        message: ok ? 'ok' : `Assertion failed at "${assertion.path}": expected value not equal to ${JSON.stringify(expected)}`,
      };
    }
    case 'contains': {
      let ok = false;
      if (Array.isArray(actual)) {
        ok = actual.some((item) => deepEqual(item, expected));
      } else if (typeof actual === 'string' && typeof expected === 'string') {
        ok = actual.includes(expected);
      }
      return {
        ok,
        actual,
        message: ok ? 'ok' : `Assertion failed at "${assertion.path}": expected ${JSON.stringify(actual)} to contain ${JSON.stringify(expected)}`,
      };
    }
    case 'gte':
    case 'lte':
    case 'gt':
    case 'lt': {
      if (typeof actual !== 'number' || typeof expected !== 'number') {
        return {
          ok: false,
          actual,
          message: `Assertion failed at "${assertion.path}": numeric comparison requires numbers`,
        };
      }
      const ok =
        assertion.op === 'gte'
          ? actual >= expected
          : assertion.op === 'lte'
            ? actual <= expected
            : assertion.op === 'gt'
              ? actual > expected
              : actual < expected;
      return {
        ok,
        actual,
        message: ok ? 'ok' : `Assertion failed at "${assertion.path}": expected ${actual} ${assertion.op} ${expected}`,
      };
    }
  }
}

export interface StateDiffEntry {
  readonly path: string;
  readonly before: unknown;
  readonly after: unknown;
}

export interface StateDiffResult {
  readonly changes: readonly StateDiffEntry[];
  readonly truncated: boolean;
}

export function computeStateDiff(
  before: unknown,
  after: unknown,
  prefix = '',
  maxEntries = 64,
): StateDiffResult {
  const changes: StateDiffEntry[] = [];
  let truncated = false;

  const visit = (a: unknown, b: unknown, path: string): void => {
    if (changes.length >= maxEntries) {
      truncated = true;
      return;
    }
    if (deepEqual(a, b)) return;
    if (
      a !== null &&
      b !== null &&
      typeof a === 'object' &&
      typeof b === 'object' &&
      !Array.isArray(a) &&
      !Array.isArray(b)
    ) {
      const recA = a as Record<string, unknown>;
      const recB = b as Record<string, unknown>;
      const keys = Array.from(new Set([...Object.keys(recA), ...Object.keys(recB)])).sort();
      for (const k of keys) {
        visit(recA[k], recB[k], path ? `${path}.${k}` : k);
        if (truncated) return;
      }
      return;
    }
    changes.push({ path: path || '$', before: a, after: b });
  };

  visit(before, after, prefix);
  return { changes, truncated };
}
