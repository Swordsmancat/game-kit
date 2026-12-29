import { typed } from './analyze';
import { SELECTOR_LIMITS, SelectorDiagnostic } from './diagnostic';
import type { CompiledSelector, Expression, Selection, SelectorDomain, SelectorRule, SelectorView } from './model';

type Predicate = <Row>(view: SelectorView<Row>, row: Row, charge: () => void) => boolean | undefined;

function bindExpression(schema: SelectorDomain, kind: string, expr: Expression, path: string): Predicate {
  const scope = schema[kind]!;
  if ('constant' in expr) return () => true;
  if ('test' in expr) {
    const [fact, op, expected] = expr.test;
    const type = scope.facts[fact]!;
    const values = scope.terms?.facts?.[fact]?.values;
    return (view, row) => {
      const actual = view.fact(row, fact, kind);
      if (actual === undefined) return undefined;
      if (!typed(actual, type)) throw new SelectorDiagnostic('DATA', `${path}.test[0]`, `${kind}.${fact} of type ${type}`);
      if (values && !Object.hasOwn(values, String(actual))) {
        throw new SelectorDiagnostic('DATA', `${path}.test[0]`, `${kind}.${fact} expects ${Object.keys(values).join(' | ')}`);
      }
      switch (op) {
        case 'eq': return actual === expected;
        case 'ne': return actual !== expected;
        case 'gt': return actual > expected;
        case 'gte': return actual >= expected;
        case 'lt': return actual < expected;
        case 'lte': return actual <= expected;
      }
    };
  }
  if ('not' in expr) {
    const child = bindExpression(schema, kind, expr.not, `${path}.not`);
    return (view, row, charge) => {
      const result = child(view, row, charge);
      return result === undefined ? undefined : !result;
    };
  }
  if ('some' in expr) {
    const [relation, body] = expr.some;
    const child = bindExpression(schema, scope.relations![relation]!, body, `${path}.some[1]`);
    return (view, row, charge) => {
      if (!view.links || !Object.hasOwn(view.links, relation)) {
        throw new SelectorDiagnostic('DATA', `${path}.some[0]`, `reader for ${kind}.${relation}`);
      }
      const linked = view.links[relation]!(row, kind, charge);
      if (linked === undefined) return undefined;
      let answer: boolean | undefined = false;
      for (const other of linked) {
        charge();
        const value = child(view, other, charge);
        if (value === true) return true;
        if (value === undefined) answer = undefined;
      }
      return answer;
    };
  }
  // Only a definite false (all) or true (any) can settle an unknown branch.
  const decisive = 'any' in expr;
  const parts = decisive ? expr.any : expr.all;
  const children = parts.map((part, i) => bindExpression(schema, kind, part, `${path}.${decisive ? 'any' : 'all'}[${i}]`));
  return (view, row, charge) => {
    let answer: boolean | undefined = !decisive;
    for (const child of children) {
      const value = child(view, row, charge);
      if (value === decisive) return decisive;
      if (value === undefined) answer = undefined;
    }
    return answer;
  };
}

interface RankedRow { index: number; value: string | number; key: string | number }

export function compileRule(schema: SelectorDomain, rule: SelectorRule): CompiledSelector {
  const { kind, domain, orderBy, limit } = rule;
  const matches = bindExpression(schema, kind, rule.where, '$.where');
  const root = schema[kind]!;
  const key = root.key!;
  function select<Row>(view: SelectorView<Row>, scope?: readonly number[]): Selection {
    if (view.domain !== domain) throw new SelectorDiagnostic('UNSUPPORTED', 'view.domain', domain);
    const rows = view.rows[kind];
    if (!Array.isArray(rows)) throw new SelectorDiagnostic('DATA', 'view.rows', `${kind} array`);
    if (scope !== undefined && !Array.isArray(scope)) throw new SelectorDiagnostic('INVALID', 'scope', 'array of indices');
    let remaining = SELECTOR_LIMITS.probes;
    function charge() {
      if (--remaining < 0) throw new SelectorDiagnostic('BUDGET', 'view.links', `at most ${SELECTOR_LIMITS.probes} relation probes`);
    }
    const yes: number[] = [], unknown: number[] = [];
    const ranked: RankedRow[] | undefined = orderBy && [];
    const keys = orderBy && new Set<string | number>();
    for (const index of scope === undefined ? rows.keys() : new Set(scope)) {
      if (!Number.isInteger(index) || index < 0 || index >= rows.length) {
        throw new SelectorDiagnostic('INVALID', 'scope', `${kind} index in view`);
      }
      const row = rows[index]!;
      const answer = matches(view, row, charge);
      if (answer === undefined) unknown.push(index);
      if (!answer) continue;
      if (!orderBy) {
        yes.push(index);
        continue;
      }
      const field = orderBy[0];
      const id = view.fact(row, key, kind);
      const value = field === key ? id : view.fact(row, field, kind);
      if (value === undefined || id === undefined) {
        unknown.push(index);
        continue;
      }
      if (!typed(id, root.facts[key]!) || typeof id === 'boolean' || keys!.has(id)) {
        throw new SelectorDiagnostic('DATA', `view.rows.${kind}[${index}].${key}`, 'unique stable key');
      }
      if (!typed(value, root.facts[field]!) || typeof value === 'boolean') {
        throw new SelectorDiagnostic('DATA', `view.rows.${kind}[${index}].${field}`, root.facts[field]!);
      }
      keys!.add(id);
      ranked!.push({ index, value, key: id });
    }
    // A missing candidate might outrank every known candidate. Never expose a speculative top K.
    if (ranked && !unknown.length) {
      const direction = orderBy![1] === 'desc' ? -1 : 1;
      ranked.sort((a, b) => a.value === b.value ? (a.key < b.key ? -1 : a.key === b.key ? 0 : 1)
        : a.value < b.value ? -direction : direction);
      const count = limit === undefined ? ranked.length : Math.min(ranked.length, limit);
      for (let i = 0; i < count; i++) yes.push(ranked[i]!.index);
    }
    return { view: view.id, domain, kind, status: unknown.length ? 'incomplete' : 'complete', yes, unknown };
  }
  return { rule, select };
}

export function consume(selection: Selection, view: Pick<SelectorView<unknown>, 'domain' | 'id'>): readonly number[] {
  if (selection.domain !== view.domain || selection.view !== view.id) {
    throw new SelectorDiagnostic('STALE', 'selection.view', 'current view');
  }
  if (selection.status !== 'complete') throw new SelectorDiagnostic('INCOMPLETE', 'selection.status', 'complete');
  return selection.yes;
}
