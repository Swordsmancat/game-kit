import { record } from './analyze';
import { SelectorDiagnostic } from './diagnostic';
import type { FactTerms, SelectorKind, SelectorTerms } from './model';

/** Copy declared data only. The object handed to a model must never include view readers or state. */
export function snapshotTerms(kind: SelectorKind, path: string): SelectorTerms {
  function invalid(field: string, expected: string): never {
    throw new SelectorDiagnostic('INVALID', `${path}.${field}`, expected);
  }
  function names(field: string, value: unknown): readonly string[] {
    if (!Array.isArray(value) || value.some(v => typeof v !== 'string' || !v.trim())) invalid(field, 'array of names');
    return Object.freeze([...value]);
  }
  function dictionary(field: string, value: unknown) {
    if (!record(value)) invalid(field, 'dictionary');
    return Object.entries(value);
  }
  const terms = kind.terms!;
  if (!record(terms) || Object.keys(terms).some(k => !['names', 'facts', 'relations', 'subjects'].includes(k))) {
    invalid('terms', 'names, facts, relations or subjects');
  }
  const facts: Record<string, FactTerms> = Object.create(null);
  const relations: Record<string, readonly string[]> = Object.create(null);
  const subjects: Record<string, string> = Object.create(null);
  for (const [word, field] of dictionary('subjects', terms.subjects === undefined ? {} : terms.subjects)) {
    if (!word.trim() || typeof field !== 'string' || kind.facts[field] !== 'boolean') invalid(`subjects.${word}`, 'declared boolean fact');
    subjects[word] = field;
  }
  for (const [field, words] of dictionary('relations', terms.relations === undefined ? {} : terms.relations)) {
    if (!kind.relations || !Object.hasOwn(kind.relations, field)) invalid(`relations.${field}`, 'declared relation');
    relations[field] = names(`relations.${field}`, words);
  }
  for (const [field, meta] of dictionary('facts', terms.facts === undefined ? {} : terms.facts)) {
    const p = `facts.${field}`;
    if (!Object.hasOwn(kind.facts, field) || !record(meta)) invalid(p, 'declared fact and metadata');
    const type = kind.facts[field];
    const copy: Record<string, unknown> = Object.create(null);
    for (const [name, value] of Object.entries(meta)) {
      if (name === 'names' || ((name === 'asc' || name === 'desc') && type !== 'boolean' && kind.key)) {
        copy[name] = names(`${p}.${name}`, value);
      } else if (name === 'derived' || (name === 'unit' && type === 'number')) {
        if (typeof value !== 'string' || !value.trim()) invalid(`${p}.${name}`, 'nonempty string');
        copy[name] = value;
      } else if (name === 'values' && type === 'string') {
        const entries = dictionary(`${p}.values`, value);
        if (!entries.length) invalid(`${p}.values`, 'at least one value');
        copy.values = Object.freeze(Object.fromEntries(entries.map(([key, aliases]) => {
          if (!key.trim()) invalid(`${p}.values`, 'nonempty value');
          return [key, names(`${p}.values.${key}`, aliases)];
        })));
      } else invalid(`${p}.${name}`, `supported metadata for ${type}`);
    }
    facts[field] = Object.freeze(copy);
  }
  return Object.freeze({
    ...(terms.names !== undefined && { names: names('names', terms.names) }),
    ...(terms.facts !== undefined && { facts: Object.freeze(facts) }),
    ...(terms.relations !== undefined && { relations: Object.freeze(relations) }),
    ...(terms.subjects !== undefined && { subjects: Object.freeze(subjects) }),
  });
}
