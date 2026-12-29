import { analyze, record } from './analyze';
import { SELECTOR_LIMITS, SelectorDiagnostic } from './diagnostic';
import { compileRule } from './evaluate';
import { isName } from './parser';
import { snapshotTerms } from './terms';
import type { Comparisons, FactType, SelectorDomain, SelectorKind, SelectorLanguage, SelectorOptions } from './model';

export type * from './model';
export type * from './actionTypes';
export type * from './contentTypes';
export { SELECTOR_LIMITS, SelectorDiagnostic, type Span, type Clarification } from './diagnostic';
export * from './operations';
export * from './spatial';
export { consume } from './evaluate';

const allowed: Comparisons = Object.freeze({
  number: Object.freeze(['eq', 'ne', 'lt', 'lte', 'gt', 'gte'] as const),
  string: Object.freeze(['eq', 'ne'] as const),
  boolean: Object.freeze(['eq', 'ne'] as const),
});

function comparisons(input: Comparisons): Comparisons {
  const result = {} as Record<FactType, Comparisons[FactType]>;
  if (!record(input) || Object.keys(input).length !== 3) throw new SelectorDiagnostic('INVALID', 'types', 'number, string, boolean');
  for (const type of ['number', 'string', 'boolean'] as const) {
    const values = input[type];
    if (!Array.isArray(values) || !values.length || !values.every(op => allowed[type].includes(op))) {
      throw new SelectorDiagnostic('INVALID', `types.${type}`, allowed[type].join(' | '));
    }
    result[type] = Object.freeze([...values]);
  }
  return Object.freeze(result);
}

function vocabulary(domain: string, kinds: SelectorDomain): SelectorDomain {
  const path = `domains.${domain}`;
  if (typeof domain !== 'string' || !domain.trim() || !record(kinds) || !Object.keys(kinds).length) {
    throw new SelectorDiagnostic('INVALID', path, 'nonempty domain name and kind dictionary');
  }
  const result: Record<string, SelectorKind> = Object.create(null);
  for (const [name, kind] of Object.entries(kinds)) {
    const p = `${path}.${name}`;
    if (!isName(name) || !record(kind) || !record(kind.facts) ||
        Object.keys(kind).some(k => !['facts', 'key', 'relations', 'terms'].includes(k))) {
      throw new SelectorDiagnostic('INVALID', p, 'kind identifier with facts and optional relations, key');
    }
    for (const [field, type] of Object.entries(kind.facts)) {
      if (!isName(field) || typeof type !== 'string' || !Object.hasOwn(allowed, type)) {
        throw new SelectorDiagnostic('INVALID', `${p}.facts.${field}`, 'identifier and number | string | boolean');
      }
    }
    const { relations, key } = kind;
    if (key !== undefined && (typeof key !== 'string' || !Object.hasOwn(kind.facts, key) || kind.facts[key] === 'boolean')) {
      throw new SelectorDiagnostic('INVALID', `${p}.key`, 'declared number or string fact');
    }
    if (relations !== undefined) {
      if (!record(relations)) throw new SelectorDiagnostic('INVALID', `${p}.relations`, 'relation dictionary');
      for (const [relation, target] of Object.entries(relations)) {
        if (!isName(relation) || Object.hasOwn(kind.facts, relation) || typeof target !== 'string' || !Object.hasOwn(kinds, target)) {
          throw new SelectorDiagnostic('INVALID', `${p}.relations.${relation}`, 'identifier and declared target kind');
        }
      }
    }
    result[name] = Object.freeze({ facts: Object.freeze({ ...kind.facts }),
      ...(kind.terms !== undefined && { terms: snapshotTerms(kind, `${p}.terms`) }),
      ...(relations && { relations: Object.freeze({ ...relations }) }), ...(key && { key }) });
  }
  return Object.freeze(result);
}

/** The registry belongs to its caller. A versioned name has one meaning throughout the registry's lifetime. */
export function createSelectorLanguage(options: SelectorOptions = {}): SelectorLanguage {
  const domains = new Map<string, SelectorDomain>();
  const types = options.types === undefined ? allowed : comparisons(options.types);
  function register(domain: string, kinds: SelectorDomain) {
    if (domains.has(domain)) throw new SelectorDiagnostic('DUPLICATE', `domains.${domain}`, 'unused domain');
    domains.set(domain, vocabulary(domain, kinds));
  }
  if (options.domains !== undefined) {
    if (!record(options.domains)) throw new SelectorDiagnostic('INVALID', 'domains', 'domain dictionary');
    for (const [name, kinds] of Object.entries(options.domains)) register(name, kinds);
  }
  function describe(domain: string): SelectorDomain {
    const schema = domains.get(domain);
    if (!schema) throw new SelectorDiagnostic('UNSUPPORTED', '$.domain', [...domains.keys()].join(' | ') || 'registered domain');
    return schema;
  }
  return {
    register, describe, types, domains: () => [...domains.keys()],
    analyze(domain, input, maxNodes = SELECTOR_LIMITS.nodes) {
      return analyze(domain, describe(domain), types, input, maxNodes);
    },
    compile(domain, input, maxNodes = SELECTOR_LIMITS.nodes) {
      const schema = describe(domain);
      return compileRule(schema, analyze(domain, schema, types, input, maxNodes));
    },
  };
}
