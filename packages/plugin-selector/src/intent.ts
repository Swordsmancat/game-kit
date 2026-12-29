import type { SelectorDomain } from './model';
import { SELECTOR_LIMITS, SelectorDiagnostic, type Span } from './diagnostic';
import { count, nouns, terms, type Meaning, type Term } from './intentTerms';

export interface ConstraintSource extends Span {
  readonly path: string;
  readonly text: string;
}
export interface Interpretation {
  readonly expression: string;
  readonly sources: readonly ConstraintSource[];
}
interface Options {
  readonly choices?: Readonly<Record<string, string>>;
  readonly kind?: string;
}

type Node = Span & (
  | { tag: 'predicate'; text: string }
  | { tag: 'not'; child: Node }
  | { tag: 'some'; link: string; child: Node }
  | { tag: 'all' | 'any'; children: Node[] }
);
const negative = /^(?:排除|没有|不是|并非|未|非|不(?!超过|低于|高于|等于|少于|到))/u;
const connector = /^(?:或者|或是|或|并且|而且|且|和|与|、|，|,)/u;
const prefix = /^(?:请)?(?:帮我)?(?:找出|查找|选出|选择|筛选出|筛选|找|选|显示)?(?:所有|全部)?(?:在?地图上)?/u;

/** Keep a UTF-16 offset for each non-space code unit, including both halves of a surrogate pair. */
function compact(intent: string) {
  const offsets: number[] = [];
  for (let i = 0; i < intent.length; i++) if (!/\s/u.test(intent[i]!)) offsets.push(i);
  const text = intent.replace(/\s+/gu, '').replace(/[。！!]$/u, '');
  function span(start: number, end: number): Span {
    const first = offsets[start] ?? intent.length;
    return { start: first, end: end > start ? offsets[end - 1]! + 1 : first };
  }
  return { text, span };
}

function group(tag: 'all' | 'any', children: Node[]): Node {
  return children.length === 1 ? children[0]! : { tag, children, start: children[0]!.start, end: children.at(-1)!.end };
}

/** Resolve one term at a time. A reply is data, never an expression to splice into the query. */
export function interpret(schema: SelectorDomain, intent: string, options: Options = {}): Interpretation {
  const { characters, nodes, depth } = SELECTOR_LIMITS;
  if (intent.length > characters) throw new SelectorDiagnostic('BUDGET', 'intent', `length <= ${characters}`, intent,
    { start: characters, end: intent.length });
  const { text, span } = compact(intent);
  const sources: ConstraintSource[] = [];
  function source(path: string, at: Span) {
    const { start, end } = span(at.start, at.end);
    sources.push({ path, start, end, text: intent.slice(start, end) });
  }
  function fail(message: string, start: number, end: number, code = 'UNRESOLVED'): never {
    throw new SelectorDiagnostic(code, 'intent', message, intent, span(start, end));
  }
  function choose<T extends Meaning>(matches: T[], at: number, identity: (item: T) => string): T {
    const unique = new Map(matches.map(item => [identity(item), item]));
    if (unique.size === 1) return matches[0]!;
    const term = matches[0]!.word;
    const variants = [...unique.values()];
    const choices = variants.map(item => ({
      value: variants.some(other => other !== item && other.value === item.value) ? identity(item) : item.value,
      label: variants.some(other => other !== item && other.label === item.label) ? `${item.label} (${item.value})` : item.label,
    }));
    if (options.choices && Object.hasOwn(options.choices, term)) {
      const index = choices.findIndex(choice => choice.value === options.choices![term]);
      if (index >= 0) return variants[index]!;
    }
    const question = `“${term}”指的是${choices.map(choice => choice.label).join('，还是')}？`;
    throw new SelectorDiagnostic('AMBIGUOUS', 'intent', question, intent, span(at, at + term.length), { term, question, options: choices });
  }

  const start = prefix.exec(text)![0].length;
  if (options.kind !== undefined && !Object.hasOwn(schema, options.kind)) {
    fail(`unknown result kind ${options.kind}`, start, text.length, 'UNSUPPORTED');
  }
  if (start === text.length) fail('expected a result noun or condition', 0, text.length);
  // A comma after the noun starts a separate exclusion. Commas inside parentheses stay local.
  const exclusions: number[] = [];
  let nesting = 0;
  for (let i = start; i < text.length; i++) {
    if ('(（'.includes(text[i]!)) {
      if (++nesting > depth) fail(`nesting <= ${depth}`, i, i + 1, 'BUDGET');
    } else if (')）'.includes(text[i]!)) {
      if (--nesting < 0) fail('unexpected closing parenthesis', i, i + 1);
    } else if (!nesting && '，,'.includes(text[i]!) && text.startsWith('排除', i + 1)) {
      if (exclusions.length || options.kind || nouns(schema, text.slice(start, i)).length) exclusions.push(i);
    }
  }
  if (nesting) fail('expected closing parenthesis', text.length, text.length);
  const head = exclusions[0] ?? text.length;
  let roots = nouns(schema, text.slice(start, head));
  const size = roots.reduce((max, noun) => Math.max(max, noun.word.length), 0);
  roots = roots.filter(noun => noun.word.length === size);
  const nounStart = head - size;
  // With no separating 的, an enum is part of the phrase (稀有钥匙, 非钥匙, or scoped 持有钥匙).
  const inline = roots.length > 0 && roots.every(noun => noun.enumValue) && text[nounStart - 1] !== '的';
  if (options.kind !== undefined && inline) roots = [];
  if (options.kind !== undefined && roots.length) {
    roots = roots.filter(noun => noun.kind === options.kind);
    if (!roots.length) fail(`expected result kind ${options.kind}`, nounStart, head, 'UNSUPPORTED');
  }
  const noun = roots.length ? choose(roots, nounStart, item => inline ? item.kind : item.value) : undefined;
  const kind = noun?.kind ?? options.kind;
  if (kind === undefined) return fail(`expected a result noun from ${Object.keys(schema).join(', ')}`, start, head);
  if (noun) source('$.kind', { start: nounStart, end: head });

  let order: (Span & { text: string }) | undefined;
  let limit: (Span & { value: number }) | undefined;
  let atoms = 0;
  function segment(from: number, end: number, exclusion: boolean): Node | undefined {
    let cursor = from;
    const rest = () => text.slice(cursor, end);
    const closing = () => cursor < end && ')）'.includes(text[cursor]!);
    function unknown(name: string): never {
      const raw = rest().split(/的|或|且|和|[，、,()（）]/u, 1)[0]!.slice(0, 80) || rest().slice(0, 1);
      const units = Object.values(schema[name]!.terms?.facts ?? {}).flatMap(fact => fact.unit ? [fact.unit] : []);
      const unit = /^(-?\d+(?:\.\d+)?)(.+?)(?:以内|以下|以上|内)/u.exec(raw);
      if (unit) fail(`unrecognized unit ${unit[2]} for ${name}, expected ${units.join(' | ') || 'a declared unit'}`,
        cursor + unit[1]!.length, cursor + unit[1]!.length + unit[2]!.length);
      const hint = units.length ? ` (declared units: ${units.join(' | ')})` : '';
      fail(`unrecognized ${name} constraint: ${raw || 'missing condition'}${hint}`, cursor, cursor + raw.length);
    }
    function check(level: number) {
      if (level > depth) fail(`nesting <= ${depth}`, cursor, Math.min(cursor + 1, end), 'BUDGET');
      if (++atoms > nodes) fail(`nodes <= ${nodes}`, cursor, end, 'BUDGET');
    }
    function term(name: string, allowOrder: boolean): Term {
      const matches = terms(schema[name]!, rest(), allowOrder);
      if (!matches.length) return unknown(name);
      const longest = matches.reduce((max, match) => Math.max(max, match.length), 0);
      const best = matches.filter(match => match.length === longest);
      return choose(best, cursor + rest().indexOf(best[0]!.word), item =>
        'order' in item ? `order ${item.order}` : 'link' in item ? `some ${item.link}` : item.predicate);
    }
    function atom(name: string, level: number, allowOrder: boolean): Node | undefined {
      check(level);
      const at = cursor;
      if (rest().startsWith('正在')) cursor += 2;
      const negation = negative.exec(rest())?.[0];
      // A declared word such as 不透明 is a single term, even when 透明 also exists.
      if (negation && !terms(schema[name]!, rest(), allowOrder).some(match => match.length > negation.length)) {
        cursor += negation.length;
        const child = atom(name, level + 1, false)!;
        return { tag: 'not', child, start: at, end: cursor };
      }
      if (/^[（(]/u.test(rest())) {
        const open = cursor++;
        const nested = clause(name, level + 1, false)!;
        if (!closing() || text[cursor] !== (text[open] === '(' ? ')' : '）')) fail('expected matching parenthesis', open, cursor);
        cursor++;
        return nested;
      }
      if (/^在(?=-?\d)/u.test(rest())) cursor++;
      const begin = cursor;
      const match = term(name, allowOrder);
      cursor += match.length;
      if ('predicate' in match) return { tag: 'predicate', text: match.predicate, start: begin, end: cursor };
      if ('link' in match) {
        // Explicit parentheses delimit a witness. An ungrouped witness consumes consecutive terms of its own kind.
        const child = /^[（(]/u.test(rest()) ? atom(match.target, level + 1, false)! : clause(match.target, level + 1, false, name)!;
        return { tag: 'some', link: match.link, child, start: begin, end: cursor };
      }
      if (order) fail('expected a single ordering', begin, cursor);
      order = { text: match.order, start: begin, end: cursor };
      const quantity = count(rest());
      if (quantity) {
        limit = { start: cursor + quantity.offset, end: cursor + quantity.length, value: quantity.value };
        if (!Number.isSafeInteger(limit.value)) fail('expected a positive safe integer', limit.start, limit.end);
        cursor = limit.end;
      }
    }
    function clause(name: string, level: number, allowOrder: boolean, parent?: string): Node | undefined {
      const alternatives: Node[] = [];
      let conditions: Node[] = [];
      for (;;) {
        const child = atom(name, level, allowOrder);
        if (child) conditions.push(child);
        if (cursor === end || closing()) break;
        const mark = cursor;
        if (text[cursor] === '的') cursor++;
        if (cursor === end || closing()) {
          if (parent) cursor = mark;
          break;
        }
        const join = connector.exec(rest())?.[0] ?? '';
        cursor += join.length;
        if (parent) {
          // Return to the caller for an outer condition, e.g. 持有钥匙且燃烧. Keep 稀有且钥匙 together.
          const pending = rest().replace(/^正在/u, '');
          const next = terms(schema[name]!, pending, false).length ? pending : pending.replace(negative, '').replace(/^正在/u, '');
          if (!terms(schema[name]!, next, false).length || (cursor !== mark && terms(schema[parent]!, next, true).length)) {
            cursor = mark;
            break;
          }
        }
        if (join.startsWith('或')) {
          if (!conditions.length) fail('expected a condition before 或', mark, cursor);
          alternatives.push(group('all', conditions));
          conditions = [];
        }
        if (allowOrder && text[from] === '在' && !join) {
          const verb = /^(?:选择|选出|选)/u.exec(rest())?.[0];
          if (verb) {
            cursor += verb.length;
            if (cursor === end && noun) break;
          }
        }
        if (cursor === end || closing()) fail('missing condition after separator', mark, cursor);
      }
      if (!conditions.length) {
        if (alternatives.length) fail('expected a condition after 或', from, end);
        return;
      }
      alternatives.push(group('all', conditions));
      return group('any', alternatives);
    }
    const result = clause(kind!, 1, !exclusion);
    if (cursor !== end) unknown(kind!);
    return result;
  }

  const conditions: Node[] = [];
  if (noun?.condition && !inline) conditions.push({ tag: 'predicate', text: noun.condition, start: nounStart, end: head });
  const bodyEnd = noun && !inline ? nounStart : head;
  if (start < bodyEnd) {
    const body = segment(start, bodyEnd, false);
    if (body?.tag === 'all') conditions.push(...body.children);
    else if (body) conditions.push(body);
  } else if (!noun) fail('expected a condition', start, head);
  for (const [i, comma] of exclusions.entries()) {
    const end = exclusions[i + 1] ?? text.length;
    const child = segment(comma + 3, end, true)!;
    conditions.push({ tag: 'not', child, start: comma + 1, end });
  }

  // Render and assign paths in the same traversal. Parentheses preserve the exact grouping used by the DSL parser.
  let remaining = nodes;
  function render(node: Node, path: string, level: number, parent?: Node['tag']): string {
    if (level > depth || --remaining < 0) fail(`depth <= ${depth}, nodes <= ${nodes}`, node.start, node.end, 'BUDGET');
    if ('children' in node) {
      const parts = node.children.map((child, i) => render(child, `${path}.${node.tag}[${i}]`, level + 1, node.tag));
      const joined = parts.join(node.tag === 'all' ? ' and ' : ' or ');
      return parent === 'not' || parent === 'all' || parent === node.tag ? `(${joined})` : joined;
    }
    source(path, node);
    if (node.tag === 'predicate') return node.text;
    if (node.tag === 'some') return `some ${node.link}(${render(node.child, `${path}.some[1]`, level + 1)})`;
    return `not ${render(node.child, `${path}.not`, level + 1, 'not')}`;
  }
  const where = conditions.length ? render(group('all', conditions), '$.where', 1) : 'true';
  if (order) source('$.orderBy', order);
  if (limit) source('$.limit', limit);
  const sorting = order ? ` order by ${order.text}${limit ? ` limit ${limit.value}` : ''}` : '';
  return { expression: `select ${kind} where ${where}${sorting}`, sources };
}
