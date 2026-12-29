import { fields, identifier, invalid, numericArgument, readParameters, words } from './actionParameters';
import type { SemanticActionSpec, SemanticBinding, SemanticParameter } from './actionTypes';
import { record } from './analyze';
import { selectInContext, type ContextSelection } from './context';
import { SELECTOR_LIMITS, SelectorDiagnostic } from './diagnostic';
import { count, nouns, terms } from './intentTerms';
import type { Scalar, SelectorDomain, SelectorLanguage, SelectorView } from './model';

type Target = NonNullable<SemanticBinding['target']>;
type Choices = Readonly<Record<string, string>>;
type Action = { readonly kind: string } & Readonly<Record<string, Scalar>>;
interface Request {
  readonly intent: string;
  readonly language?: SelectorLanguage;
  readonly view?: (domain: string) => SelectorView<unknown>;
  readonly choices?: Choices;
  readonly context?: unknown;
}
interface BoundAction {
  kind: string;
  actions: readonly Action[];
  targetIds: readonly (number | string)[];
  selection?: ContextSelection;
}
interface Declaration {
  kind: string;
  semantic: SemanticBinding;
  templates: readonly { pattern: string; parts: readonly string[] }[];
}
interface Match {
  kind: string;
  semantic: SemanticBinding;
  pattern: string;
  values: Record<string, string>;
}

function readTarget(input: Target, path: string, language?: SelectorLanguage): Target {
  fields(input, path, ['domain', 'kind', 'parameter', 'maxTargets']);
  const { domain, kind, parameter, maxTargets } = input;
  if (typeof domain !== 'string' || !domain.trim() || /[\p{Cc}{}$;]/u.test(domain)) invalid(`${path}.domain`, 'domain name');
  if (!identifier(kind)) invalid(`${path}.kind`, 'kind identifier');
  if (!identifier(parameter) || parameter === 'kind') invalid(`${path}.parameter`, 'target parameter identifier other than kind');
  if (maxTargets !== undefined && (!Number.isSafeInteger(maxTargets) || maxTargets < 1)) invalid(`${path}.maxTargets`, 'positive safe integer');
  if (language) {
    const schema = language.describe(domain);
    if (!Object.hasOwn(schema, kind)) throw new SelectorDiagnostic('UNSUPPORTED', `${path}.kind`, `registered kind in ${domain}`);
    const { key, facts } = schema[kind]!;
    if (!key || !identifier(key) || !['string', 'number'].includes(facts[key]!)) invalid(`${path}.kind`, `${kind} with a stable string or number key`);
  }
  return { domain, kind, parameter, ...(maxTargets !== undefined && { maxTargets }) };
}

// A template alternates literal text and slots. No part of a declaration is compiled as a regular expression.
function template(pattern: string, slots: readonly string[], path: string) {
  const parts = pattern.split(/\{([^{}]*)\}/u);
  const missing = new Set(slots);
  let literal = false;
  for (const [index, part] of parts.entries()) {
    if (index % 2) {
      if (!missing.delete(part)) invalid(path, `each declared slot exactly once: ${slots.join(', ')}`);
    } else {
      if (/[{}]/u.test(part) || (!part && index && index < parts.length - 1)) invalid(path, 'balanced slots separated by literal text');
      if (part.trim()) literal = true;
    }
  }
  if (!literal || missing.size) invalid(path, `literal action text and all slots: ${slots.join(', ')}`);
  return { pattern, parts };
}

function declaration(kind: string, input: SemanticBinding, language?: SelectorLanguage) {
  const path = `actions.${kind}.semantic`;
  fields(input, path, ['aliases', 'patterns', 'parameters', 'target']);
  const aliases = words(input.aliases, `${path}.aliases`);
  if (!aliases.length) invalid(`${path}.aliases`, 'at least one action alias');
  const target = input.target === undefined ? undefined : readTarget(input.target, `${path}.target`, language);
  const parameters = input.parameters === undefined ? undefined : readParameters(input.parameters, `${path}.parameters`, !!target);
  const slots = Object.keys(parameters ?? {});
  for (const name of slots) {
    const p = `${path}.parameters.${name}`;
    if (name === 'kind' || name === 'target' || name === target?.parameter) invalid(p, 'unique non-reserved argument name');
    const parameter = parameters![name]!;
    if (parameter.type === 'number' && parameter.relativeTo && language && target) {
      const facts = language.describe(target.domain)[target.kind]!.facts;
      if (facts[parameter.relativeTo] !== 'number') invalid(`${p}.relativeTo`, `numeric fact of ${target.kind}`);
    }
  }
  const patterns = input.patterns === undefined ? undefined : words(input.patterns, `${path}.patterns`, true);
  const forms = new Set(patterns);
  // An alias alone cannot provide extra arguments. Never synthesize a positional order for named slots.
  if (!slots.length) for (const alias of aliases) forms.add(target ? `${alias}{target}` : alias);
  if (!forms.size) invalid(`${path}.patterns`, 'explicit templates for named arguments');
  if (target) slots.push('target');
  const templates = Array.from(forms, pattern => template(pattern, slots, `${path}.patterns`));
  const semantic: SemanticBinding = { aliases, ...(patterns && { patterns }), ...(target && { target }), ...(parameters && { parameters }) };
  return { kind, semantic, templates };
}

function catalog(specs: readonly SemanticActionSpec[], language?: SelectorLanguage) {
  if (!Array.isArray(specs)) invalid('actions', 'action list');
  const seen = new Set<string>();
  const result: Declaration[] = [];
  for (const spec of specs) {
    if (!record(spec)) invalid('actions', 'action specifications');
    const semantic = Object.getOwnPropertyDescriptor(spec, 'semantic');
    if (!semantic) continue;
    if (!Object.hasOwn(semantic, 'value')) invalid('actions.semantic', 'data property');
    if (semantic.value === undefined) continue;
    const kind = Object.getOwnPropertyDescriptor(spec, 'kind')?.value;
    if (!identifier(kind)) invalid('actions.kind', 'action identifier');
    if (seen.has(kind)) throw new SelectorDiagnostic('DUPLICATE', 'actions.kind', `unique action kind (got ${kind})`);
    seen.add(kind);
    result.push(declaration(kind, semantic.value, language));
  }
  return result;
}

/** Only opted-in declarations, detached from adapter objects, callbacks and mutable arrays. */
export function describeSemanticActions(specs: readonly SemanticActionSpec[], language?: SelectorLanguage): readonly SemanticActionSpec[] {
  return catalog(specs, language).map(({ kind, semantic }) => ({ kind, semantic }));
}

function capture(parts: readonly string[], text: string): Record<string, string> | undefined {
  if (parts.length === 1) return text === parts[0] ? {} : undefined;
  if (!text.startsWith(parts[0]!) || !text.endsWith(parts.at(-1)!)) return;
  const values: Record<string, string> = {};
  let start = parts[0]!.length;
  for (let i = 1; i < parts.length; i += 2) {
    const literal = parts[i + 1]!;
    const end = i + 2 === parts.length ? text.length - literal.length : text.indexOf(literal, start);
    if (end <= start) return;
    const value = text.slice(start, end).trim();
    if (!value) return;
    values[parts[i]!] = value;
    start = end + literal.length;
  }
  return values;
}

function choose(term: string, values: readonly string[], choices?: Choices): string {
  if (values.length === 1) return values[0]!;
  if (choices && Object.hasOwn(choices, term) && values.includes(choices[term]!)) return choices[term]!;
  const question = `“${term}”指的是${values.join('，还是')}？`;
  throw new SelectorDiagnostic('AMBIGUOUS', 'intent', question, undefined, undefined,
    { term, question, options: values.map(value => ({ value, label: value })) });
}

function matchAction(specs: readonly SemanticActionSpec[], input: Request) {
  const { intent, choices, language } = input;
  if (typeof intent !== 'string' || !intent.trim()) invalid('intent', 'nonempty action');
  if (intent.length > SELECTOR_LIMITS.characters) throw new SelectorDiagnostic('BUDGET', 'intent', `length <= ${SELECTOR_LIMITS.characters}`);
  if (choices !== undefined) {
    fields(choices, 'choices');
    for (const [term, answer] of Object.entries(choices)) {
      if (!term.trim() || typeof answer !== 'string' || !answer.trim()) invalid('choices', 'term to chosen identifier');
    }
  }
  const text = intent.trim();
  const matches: Match[] = [];
  for (const { kind, semantic, templates } of catalog(specs, language)) {
    for (const { pattern, parts } of templates) {
      const values = capture(parts, text);
      if (values) matches.push({ kind, semantic, pattern, values });
    }
  }
  if (!matches.length) throw new SelectorDiagnostic('UNRESOLVED', 'intent', 'a declared action phrase with all required arguments');
  const kind = choose('action', [...new Set(matches.map(match => match.kind))], choices);
  // For example, both 移动到{x},{y} and 移动到({x},{y}) match the literal separators.
  // Only the latter captures two numbers in 移动到(2,1). Never try another target after selection.
  const candidates = [];
  let failure: SelectorDiagnostic | undefined;
  for (const match of matches) {
    if (match.kind !== kind) continue;
    try {
      candidates.push({ ...match, ...argumentsFor(match, choices) });
    } catch (error) {
      if (!(error instanceof SelectorDiagnostic) || error.code !== 'INVALID') throw error;
      failure ??= error;
    }
  }
  if (!candidates.length) throw failure!;
  const pattern = choose('pattern', candidates.map(match => match.pattern), choices);
  return candidates.find(match => match.pattern === pattern)!;
}

function literalArgument(text: string, param: Exclude<SemanticParameter, { type: 'number' }>, path: string, choices?: Choices): Scalar {
  if (param.type === 'boolean') {
    if (['true', '真', '是', '开', '开启', '启用'].includes(text)) return true;
    if (['false', '假', '否', '关', '关闭', '禁用'].includes(text)) return false;
    invalid(path, 'boolean');
  }
  const values = Object.keys(param.values).filter(key => key === text || param.values[key]!.includes(text));
  if (!values.length) invalid(path, Object.keys(param.values).join(' | '));
  return choose(text, values, choices);
}

// Move only a declared ordering and quantity before a result noun. Leave all filters intact,
// including an unavailable predicate, so the selector must verify the entire request.
function targetIntent(text: string, schema: SelectorDomain, kind: string, single: boolean): string {
  const marker = text.lastIndexOf('中');
  const rank = marker < 1 ? '' : text.slice(marker + 1).trim();
  const ordered = rank && terms(schema[kind]!, rank, true).some(term => {
    if (!('order' in term)) return false;
    const tail = rank.slice(term.length);
    return !tail || tail === '的' || count(tail)?.length === tail.length;
  });
  const group = ordered ? text.slice(0, marker).trim() : text;
  let noun = '';
  for (const match of nouns(schema, group)) {
    if (match.kind === kind && match.word.length > noun.length) noun = match.word;
  }
  if (!noun) return text;
  const prefix = group.slice(0, -noun.length) + (ordered ? rank : '');
  // A singular superlative on a one-target verb means the first ranked row. Do not
  // truncate plural requests, ordinary predicates or an explicit larger count.
  if (single && !/所有|全部/u.test(prefix)) {
    for (const fact of Object.values(schema[kind]!.terms?.facts ?? {})) {
      for (const word of [...fact.asc ?? [], ...fact.desc ?? []]) {
        if (word.includes('最') && (prefix.endsWith(`${word}的`) || (ordered && rank === word))) {
          return `${prefix}${prefix.endsWith('的') ? '' : '的'}一个${noun}`;
        }
      }
    }
  }
  return ordered ? prefix + noun : text;
}

function argumentsFor({ kind, semantic, values }: Match, choices?: Choices) {
  const fixed: Record<string, Scalar> = {};
  const adjustments: { name: string; fact: string; apply: (current: number) => number }[] = [];
  for (const [name, parameter] of Object.entries(semantic.parameters ?? {})) {
    const text = values[name]!;
    const path = `actions.${kind}.${name}`;
    if (parameter.type === 'number') {
      const value = numericArgument(text, parameter, path);
      if (typeof value === 'number') fixed[name] = value;
      else adjustments.push({ name, fact: parameter.relativeTo!, apply: value });
    } else fixed[name] = literalArgument(text, parameter, path, choices);
  }
  return { fixed, adjustments };
}

/** Bind the declared stable identity only. Game legality and execution belong to the session. */
export function bindSemanticAction(specs: readonly SemanticActionSpec[], input: Request): BoundAction {
  const { kind, semantic, values, fixed, adjustments } = matchAction(specs, input);
  const { choices, language, context } = input;
  const { target } = semantic;
  if (!target) return { kind, actions: [{ kind, ...fixed }], targetIds: [] };
  if (!language || !input.view) throw new SelectorDiagnostic('UNSUPPORTED', 'target', 'selector language and current view');
  const { domain, kind: subject, parameter, maxTargets = 1 } = target;
  const schema = language.describe(domain);
  const view = input.view(domain);
  if (view.domain !== domain) throw new SelectorDiagnostic('UNSUPPORTED', 'view.domain', domain);
  const intent = targetIntent(values.target!, schema, subject, maxTargets === 1);
  const selection = selectInContext(language, view, { intent, choices }, context);
  if (!selection.verifiedScope) throw new SelectorDiagnostic('UNVERIFIED', 'target', 'vocabulary-verified selection and context');
  if (selection.selection.kind !== subject) throw new SelectorDiagnostic('INTENT_MISMATCH', 'target.kind', subject);
  const { yes } = selection.selection;
  if (!yes.length) throw new SelectorDiagnostic('EMPTY', 'target', `at least one ${subject}`);
  const requested = selection.rule.limit ?? yes.length;
  if (requested > maxTargets) throw new SelectorDiagnostic('LIMIT', 'target', `at most ${maxTargets} ${subject} (requested ${requested})`);
  if (yes.length < requested) throw new SelectorDiagnostic('INCOMPLETE', 'target', `${requested} ${subject} (got ${yes.length})`);

  const rows = view.rows[subject]!;
  const scope = schema[subject]!;
  const key = scope.key!;
  const owners = new Map<string | number, number>();
  const targetIds = yes.map(index => {
    const id = view.fact(rows[index], key, subject);
    if ((typeof id !== 'number' && typeof id !== 'string') || typeof id !== scope.facts[key] ||
        (typeof id === 'string' ? !id.trim() : !Number.isFinite(id)) || owners.has(id)) {
      throw new SelectorDiagnostic('DATA', `view.rows.${subject}[${index}].${key}`, 'unique stable key');
    }
    owners.set(id, index);
    return id;
  });
  // A key collision with a filtered-out row is still ambiguous to a game action accepting only the ID.
  if (yes.length < rows.length) for (const [index, row] of rows.entries()) {
    const id = view.fact(row, key, subject);
    if ((typeof id === 'string' || typeof id === 'number') && owners.has(id) && owners.get(id) !== index) {
      throw new SelectorDiagnostic('DATA', `view.rows.${subject}[${index}].${key}`, 'unique stable key');
    }
  }
  const actions = yes.map((index, position) => {
    const row = rows[index];
    const action: { kind: string } & Record<string, Scalar> = { kind, ...fixed, [parameter]: targetIds[position]! };
    for (const { name, fact, apply } of adjustments) {
      const current = view.fact(row, fact, subject);
      if (typeof current !== 'number' || !Number.isFinite(current)) {
        throw new SelectorDiagnostic('DATA', `view.rows.${subject}[${index}].${fact}`, 'finite number');
      }
      action[name] = apply(current);
    }
    return action;
  });
  return { kind, actions, targetIds, selection };
}
