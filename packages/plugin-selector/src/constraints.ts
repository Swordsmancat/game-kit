import { SelectorDiagnostic, type Span } from './diagnostic';
import { interpret, type ConstraintSource } from './intent';
import type { Expression, SelectorLanguage, SelectorRule } from './model';

export interface UnresolvedFragment extends Span { readonly text: string }
export interface IntentCoverage {
  /** Paths index the returned, normalized rule. Offsets refer to the original utterance. */
  readonly sources: readonly ConstraintSource[];
  readonly unresolved: readonly UnresolvedFragment[];
}

// Reorder siblings only. Moving a condition across a negation or a relationship changes its meaning.
function signature(node: Expression): string {
  if ('all' in node || 'any' in node) {
    const parts = 'all' in node ? node.all : node.any;
    return ('all' in node ? 'and(' : 'or(') + parts.map(signature).sort().join(',') + ')';
  }
  if ('some' in node) return `some ${node.some[0]}(${signature(node.some[1])})`;
  if ('not' in node) return `not(${signature(node.not)})`;
  return JSON.stringify(node);
}

function discrepancy(expected: Expression, actual: Expression, path: string): string | undefined {
  if (signature(expected) === signature(actual)) return;
  if ('not' in expected && 'not' in actual) return discrepancy(expected.not, actual.not, `${path}.not`);
  if ('some' in expected && 'some' in actual && expected.some[0] === actual.some[0]) {
    return discrepancy(expected.some[1], actual.some[1], `${path}.some[1]`);
  }
  if ('all' in expected || 'any' in expected) {
    const op = 'all' in expected ? 'all' : 'any';
    const required = 'all' in expected ? expected.all : expected.any;
    const proposed = op === 'all' && 'all' in actual ? actual.all : op === 'any' && 'any' in actual ? actual.any : [actual];
    const keys = new Set(proposed.map(signature));
    const missing = required.findIndex(part => !keys.has(signature(part)));
    if (missing >= 0) return `${path}.${op}[${missing}]`;
  }
  return path;
}

export function checkConstraints(intent: string, expected: SelectorRule, actual: SelectorRule,
  sources: readonly ConstraintSource[], expression: string) {
  const path = expected.kind !== actual.kind ? '$.kind' : discrepancy(expected.where, actual.where, '$.where')
    ?? (expected.orderBy?.[0] !== actual.orderBy?.[0] || expected.orderBy?.[1] !== actual.orderBy?.[1] ? '$.orderBy'
      : expected.limit !== actual.limit ? '$.limit' : undefined);
  if (!path) return;
  const source = sources.find(part => part.path === path) ?? sources.find(part => part.path.startsWith(`${path}.`));
  const reason = 'some' in expected.where && 'all' in actual.where
    ? `keep the conditions on one ${expected.where.some[0]} target`
    : source ? `preserve “${source.text}”` : 'preserve grouping and relation scope';
  throw new SelectorDiagnostic('INTENT_MISMATCH', path, `${reason}: ${expression}`, intent, source);
}

/** A free-form candidate can still be checked against independently understood clauses.
 * Never split a group or report a partially interpreted sentence as fully grounded. */
export function partialCoverage(language: SelectorLanguage, intent: string, rule: SelectorRule,
  choices?: Readonly<Record<string, string>>): IntentCoverage {
  const sources: ConstraintSource[] = [], unresolved: UnresolvedFragment[] = [];
  const schema = language.describe(rule.domain);
  const groups = /[()（）]|或者|或是|还是|或/u.test(intent);
  const fragments = groups ? [] : [...intent.matchAll(/(?:(?!并且|而且)[^，,；;且])+/gu)];
  if (fragments.length > 1 && fragments.length <= 32) {
    for (const fragment of fragments) {
      const text = fragment[0], offset = fragment.index;
      if (!text.trim()) continue;
      try {
        const part = interpret(schema, text, { kind: rule.kind, choices });
        const expected = language.analyze(rule.domain, part.expression);
        const source = part.sources.map(s => ({ ...s, start: s.start + offset, end: s.end + offset }));
        if (expected.kind !== rule.kind || (expected.limit !== undefined && rule.limit !== expected.limit) ||
            (expected.orderBy && (expected.orderBy[0] !== rule.orderBy?.[0] || expected.orderBy[1] !== rule.orderBy[1]))) {
          throw new SelectorDiagnostic('INTENT_MISMATCH', 'intent', `preserve ${part.expression}`, intent, { start: offset, end: offset + text.length });
        }
        const predicates = 'all' in expected.where ? expected.where.all : [expected.where];
        const actual = 'all' in rule.where ? rule.where.all : [rule.where];
        const keys = actual.map(signature);
        for (const [i, node] of predicates.entries()) {
          if ('constant' in node) continue;
          const index = keys.indexOf(signature(node));
          if (index < 0) throw new SelectorDiagnostic('INTENT_MISMATCH', 'intent', `preserve ${part.expression}`, intent,
            { start: offset, end: offset + text.length });
          const oldPath = 'all' in expected.where ? `$.where.all[${i}]` : '$.where';
          const newPath = 'all' in rule.where ? `$.where.all[${index}]` : '$.where';
          for (const s of source) if (s.path === oldPath || s.path.startsWith(`${oldPath}.`)) {
            sources.push({ ...s, path: newPath + s.path.slice(oldPath.length) });
          }
        }
        sources.push(...source.filter(s => !s.path.startsWith('$.where')));
      } catch (error) {
        if (!(error instanceof SelectorDiagnostic)) throw error;
        if (error.code === 'AMBIGUOUS' && error.span) {
          throw new SelectorDiagnostic(error.code, error.path, error.expected, intent,
            { start: offset + error.span.start, end: offset + error.span.end }, error.clarification);
        }
        if (error.code !== 'UNRESOLVED' && error.code !== 'UNSUPPORTED') throw error;
        unresolved.push({ text, start: offset, end: offset + text.length });
      }
    }
  }
  if (!unresolved.length) unresolved.push({ text: intent, start: 0, end: intent.length });
  return { sources, unresolved };
}
