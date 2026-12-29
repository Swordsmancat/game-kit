import { SELECTOR_LIMITS, SelectorDiagnostic } from './diagnostic';
import { parse } from './parser';
import type { Comparison, Comparisons, Expression, FactType, Scalar, SelectorDomain, SelectorRule } from './model';

export function record(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function typed(value: unknown, type: FactType): value is Scalar {
  return type === 'number' ? Number.isFinite(value) : typeof value === type;
}

/** Validate even unreachable branches. Rebuild external data so edits cannot change a bound rule. */
export function analyze(domain: string, schema: SelectorDomain, types: Comparisons, input: unknown, maxNodes: number): SelectorRule {
  const { depth, nodes } = SELECTOR_LIMITS;
  if (!Number.isInteger(maxNodes) || maxNodes < 1 || maxNodes > nodes) {
    throw new SelectorDiagnostic('INVALID', 'maxNodes', `integer 1..${nodes}`);
  }
  const parsed = typeof input === 'string' ? parse(domain, input, maxNodes) : undefined;
  const rule = parsed?.rule ?? input;
  function fail(code: string, path: string, expected: string, node?: object, slot = 0): never {
    throw new SelectorDiagnostic(code, path, expected, parsed?.source, node && parsed?.spans.get(node)?.[slot]);
  }
  function lookup<T>(table: Readonly<Record<string, T>> | undefined, key: unknown, path: string, node: object, context: string): T {
    if (typeof key !== 'string') fail('INVALID', path, 'string', node);
    if (!table || !Object.hasOwn(table, key)) {
      fail('UNSUPPORTED', path, `${context} (got ${JSON.stringify(key)}), available: ${Object.keys(table ?? {}).join(' | ') || 'none'}`, node);
    }
    return table[key]!;
  }
  const required = ['version', 'domain', 'kind', 'where'];
  if (!record(rule) || !required.every(k => Object.hasOwn(rule, k)) ||
      Object.keys(rule).some(k => !required.includes(k) && k !== 'orderBy' && k !== 'limit')) {
    fail('INVALID', '$', 'version, domain, kind, where, optional orderBy and limit');
  }
  if (rule.version !== 1) fail('VERSION', '$.version', 'version 1');
  if (rule.domain !== domain) fail('UNSUPPORTED', '$.domain', domain);
  const root = lookup(schema, rule.kind, '$.kind', rule, 'result kind');
  const kind = rule.kind as string;
  let remaining = maxNodes;

  function visit(node: unknown, current: string, path: string, level: number): Expression {
    if (!record(node) || Object.keys(node).length !== 1) fail('INVALID', path, 'one expression key');
    if (level > depth) fail('BUDGET', path, `depth <= ${depth}`, node);
    if (--remaining < 0) fail('BUDGET', path, `nodes <= ${maxNodes}`, node);
    const op = Object.keys(node)[0]!;
    const args = node[op];
    const p = `${path}.${op}`;
    const scope = schema[current]!;
    if (op === 'constant') {
      if (args !== true) fail('INVALID', p, 'true', node);
      return Object.freeze({ constant: true });
    }
    if (op === 'test') {
      if (!Array.isArray(args) || args.length !== 3) fail('INVALID', p, '[fact, comparison, value]', node);
      const [name, comparison, value] = args;
      const type = lookup(scope.facts, name, `${p}[0]`, node, `fact of ${current}`);
      if (!types[type].includes(comparison)) fail('UNSUPPORTED', `${p}[1]`, `${type}: ${types[type].join(' | ')}`, node, 1);
      if (!typed(value, type)) fail('INVALID', `${p}[2]`, `${current}.${name} expects ${type}`, node, 2);
      const values = scope.terms?.facts?.[name]?.values;
      if (values && !Object.hasOwn(values, String(value))) {
        fail('UNSUPPORTED', `${p}[2]`, `${current}.${name} expects ${Object.keys(values).join(' | ')}`, node, 2);
      }
      return Object.freeze({ test: Object.freeze([name as string, comparison as Comparison, value] as const) });
    }
    if (op === 'some') {
      if (!Array.isArray(args) || args.length !== 2) fail('INVALID', p, '[relation, expression]', node);
      const target = lookup(scope.relations, args[0], `${p}[0]`, node, `relation from ${current}`);
      const child = visit(args[1], target, `${p}[1]`, level + 1);
      return Object.freeze({ some: Object.freeze([args[0] as string, child] as const) });
    }
    if (op === 'not') return Object.freeze({ not: visit(args, current, p, level + 1) });
    if (op !== 'all' && op !== 'any') fail('UNSUPPORTED', p, 'test | all | any | not | some | constant', node);
    if (!Array.isArray(args) || !args.length) fail('INVALID', p, 'nonempty expression array', node);
    if (args.length > remaining) fail('BUDGET', p, `nodes <= ${maxNodes}`, node);
    const children: Expression[] = [];
    for (let i = 0; i < args.length; i++) children.push(visit(args[i], current, `${p}[${i}]`, level + 1));
    return Object.freeze(op === 'all' ? { all: Object.freeze(children) } : { any: Object.freeze(children) });
  }

  const where = visit(rule.where, kind, '$.where', 1);
  const base = { version: 1, domain, kind, where } as const;
  if (!Object.hasOwn(rule, 'orderBy')) {
    if (Object.hasOwn(rule, 'limit')) fail('INVALID', '$.limit', 'orderBy before limit');
    return Object.freeze(base);
  }
  const order = rule.orderBy;
  if (!Array.isArray(order) || order.length !== 2 || (order[1] !== 'asc' && order[1] !== 'desc')) {
    fail('INVALID', '$.orderBy', '[fact, asc | desc]', rule, 1);
  }
  if (!root.key) fail('UNSUPPORTED', '$.orderBy', `stable key declared for ${kind}`, rule, 1);
  const field = order[0];
  if (typeof field !== 'string' || !Object.hasOwn(root.facts, field) || root.facts[field] === 'boolean') {
    fail('UNSUPPORTED', '$.orderBy[0]', `number or string fact of ${kind}`, rule, 1);
  }
  const orderBy = Object.freeze([field, order[1] as 'asc' | 'desc'] as const);
  if (!Object.hasOwn(rule, 'limit')) return Object.freeze({ ...base, orderBy });
  const limit = rule.limit;
  if (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit <= 0) fail('INVALID', '$.limit', 'positive safe integer', rule, 2);
  return Object.freeze({ ...base, orderBy, limit });
}
