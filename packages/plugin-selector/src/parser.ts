import { SELECTOR_LIMITS, SelectorDiagnostic, type Span } from './diagnostic';
import type { Comparison, Expression, Scalar, SelectorRule } from './model';

const operators: Readonly<Record<string, Comparison>> = {
  '==': 'eq', '!=': 'ne', '>': 'gt', '>=': 'gte', '<': 'lt', '<=': 'lte',
};
const identifier = /^[\p{ID_Start}_][\p{ID_Continue}_]*$/u;
const reserved = /^(?:select|where|and|or|not|some|true|false|order|by|asc|desc|limit)$/u;
export const isName = (text: string) => identifier.test(text) && !reserved.test(text);

interface Token extends Span { text: string }
export interface Parsed {
  readonly rule: SelectorRule;
  readonly source: string;
  /** Each expression stores its tokens in argument order. The rule stores kind, ordering and limit. */
  readonly spans: Map<object, Span[]>;
}

function lexer(source: string) {
  // Sticky scanning rejects the first unmatched character instead of skipping it.
  const pattern = /\s+|[\p{ID_Start}_][\p{ID_Continue}_]*|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?|"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"|==|!=|[<>]=?|[()]/uy;
  let cursor = 0;
  return (): Token => {
    while (cursor < source.length) {
      const start = cursor;
      pattern.lastIndex = cursor;
      const match = pattern.exec(source);
      if (!match) throw new SelectorDiagnostic('SYNTAX', '$', 'identifier, operator, literal or parenthesis', source,
        { start, end: start + (source.codePointAt(start)! > 0xffff ? 2 : 1) });
      cursor = pattern.lastIndex;
      if (/^[-\d]/u.test(match[0]) && /^[\p{ID_Start}_]/u.test(source[cursor] ?? '')) {
        throw new SelectorDiagnostic('SYNTAX', '$', 'separator after number', source, { start: cursor, end: cursor + 1 });
      }
      if (!/^\s/u.test(match[0])) return { text: match[0], start, end: cursor };
    }
    return { text: '', start: cursor, end: cursor };
  };
}

export function parse(domain: string, source: string, maxNodes: number): Parsed {
  const { characters, depth } = SELECTOR_LIMITS;
  if (source.length > characters) throw new SelectorDiagnostic('BUDGET', '$', `length <= ${characters}`, source,
    { start: characters, end: source.length });
  const next = lexer(source);
  let token = next();
  const spans = new Map<object, Span[]>();
  let remaining = maxNodes;
  function fail(expected: string, code = 'SYNTAX', at = token): never {
    throw new SelectorDiagnostic(code, '$', expected, source, at);
  }
  function take(expected?: string): Token {
    if (expected !== undefined && token.text !== expected) fail(expected);
    const item = token;
    token = next();
    return item;
  }
  function name(): Token {
    if (!isName(token.text)) fail('identifier');
    return take();
  }
  function expression(node: Expression, ...at: Token[]): Expression {
    if (--remaining < 0) fail(`nodes <= ${maxNodes}`, 'BUDGET', at[0]);
    spans.set(node, at);
    return node;
  }
  function atom(level: number): Expression {
    if (level > depth) fail(`nesting <= ${depth}`, 'BUDGET');
    if (token.text === '(') {
      take();
      const inside = group(level + 1);
      take(')');
      return inside;
    }
    if (token.text === 'true') return expression({ constant: true }, take());
    if (token.text === 'not') {
      const start = take();
      return expression({ not: atom(level + 1) }, start);
    }
    if (token.text === 'some') {
      take();
      const relation = name();
      take('(');
      const child = group(level + 1);
      take(')');
      return expression({ some: [relation.text, child] }, relation);
    }
    const fact = name();
    if (!Object.hasOwn(operators, token.text)) return expression({ test: [fact.text, 'eq', true] }, fact, fact, fact);
    const op = take();
    if (!/^(?:["\d-]|true$|false$)/u.test(token.text)) fail('number, double-quoted string or boolean');
    const value = take();
    return expression({ test: [fact.text, operators[op.text]!, JSON.parse(value.text) as Scalar] }, fact, op, value);
  }
  function group(level: number, join: 'and' | 'or' = 'or'): Expression {
    const first = join === 'and' ? atom(level) : group(level, 'and');
    if (token.text !== join) return first;
    const start = token;
    const children = [first];
    while (token.text === join) {
      take();
      children.push(join === 'and' ? atom(level) : group(level, 'and'));
    }
    return expression(join === 'and' ? { all: children } : { any: children }, start);
  }

  take('select');
  const kind = name();
  take('where');
  const where = group(1);
  let orderBy: SelectorRule['orderBy'];
  let limit: number | undefined;
  const root = [kind];
  if (token.text === 'order') {
    take();
    take('by');
    const order = name();
    root.push(order);
    const direction = token.text as string;
    if (direction === 'asc' || direction === 'desc') take();
    orderBy = [order.text, direction === 'desc' ? 'desc' : 'asc'];
  }
  if (token.text === 'limit') {
    if (!orderBy) fail('order by before limit');
    take();
    if (!/^[1-9]\d*$/u.test(token.text)) fail('positive integer');
    root.push(token);
    limit = Number(take().text);
  }
  if (token.text) fail('end of query');
  const rule: SelectorRule = { version: 1, domain, kind: kind.text, where,
    ...(orderBy && { orderBy }), ...(limit !== undefined && { limit }) };
  spans.set(rule, root);
  return { rule, source, spans };
}
