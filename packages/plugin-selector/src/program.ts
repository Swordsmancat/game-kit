import { checkNumber, fields, invalid, readParameters } from './actionParameters';
import type { SemanticParameter, SemanticProgram, SemanticStep } from './actionTypes';
import { SELECTOR_LIMITS, SelectorDiagnostic } from './diagnostic';

function list<T>(value: unknown, path: string, read: (item: unknown, index: number) => T): T[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) invalid(path, 'array');
  if (value.length > SELECTOR_LIMITS.turns) throw new SelectorDiagnostic('BUDGET', path, `at most ${SELECTOR_LIMITS.turns} entries`);
  if (Reflect.ownKeys(value).length !== value.length + 1) invalid(path, 'dense array');
  const items: T[] = [];
  for (let i = 0; i < value.length; i++) items.push(read(Object.getOwnPropertyDescriptor(value, i)?.value, i));
  return items;
}

function text(value: unknown, path: string, limit: number = SELECTOR_LIMITS.characters) {
  if (typeof value !== 'string') invalid(path, 'nonempty text');
  if (value.length > limit) throw new SelectorDiagnostic('BUDGET', path, `length <= ${limit}`);
  const result = value.trim();
  if (!result) invalid(path, 'nonempty text');
  return result;
}

function label(value: unknown, path: string) {
  const name = text(value, path, 128);
  if (/[${}]/u.test(name)) invalid(path, 'literal name without substitutions');
  return name;
}

function action(value: unknown, path: string) {
  const intent = text(value, path).replace(/^预览\s*/u, '').replace(/[。！!]+$/u, '').trimEnd();
  if (!intent || intent.startsWith('预览')) invalid(path, 'action with at most one preview prefix');
  return intent;
}

// A comma can belong to a selector (including an exclusion). Only explicit command connectors split steps.
function parseIntent(source: string): SemanticStep[] {
  const steps: SemanticStep[] = [];
  const groups: string[] = [];
  const first = /^(?:预览\s*)?先\s*/u.exec(source);
  let start = first?.[0].length ?? 0;
  let when: SemanticStep['when'];
  function finish(end: number) {
    if (steps.length >= SELECTOR_LIMITS.turns) throw new SelectorDiagnostic('BUDGET', 'intent', `at most ${SELECTOR_LIMITS.turns} steps`);
    const intent = source.slice(start, end).trim();
    if (/^(?:预览\s*)?如果/u.test(intent)) invalid('intent', '如果存在…，则… or 如果不存在…，则…');
    steps.push({ intent: action(intent, 'intent'), ...(when && { when }) });
    when = undefined;
  }
  for (const match of source.matchAll(/[()（）;；]|(?:[，,]\s*)?(?:然后|再|则)|[，,]\s*就/gu)) {
    const token = match[0];
    if (token === '(' || token === '（') {
      if (groups.length >= SELECTOR_LIMITS.depth) throw new SelectorDiagnostic('BUDGET', 'intent', `nesting <= ${SELECTOR_LIMITS.depth}`);
      groups.push(token === '(' ? ')' : '）');
    } else if (token === ')' || token === '）') {
      if (groups.pop() !== token) invalid('intent', 'matching parentheses');
    } else if (!groups.length) {
      if (token === '再' && (!first || steps.length > 0)) continue;
      if (token.endsWith('则') || token.endsWith('就')) {
        const condition = source.slice(start, match.index).trim();
        const prefix = /^(?:预览\s*)?如果\s*(存在|不存在|有|没有)\s*/u.exec(condition);
        if (token === '则' && !prefix) continue;
        if (!prefix || when) invalid('intent', 'one existence condition before the action');
        const not = prefix[1] === '不存在' || prefix[1] === '没有';
        when = { exists: text(condition.slice(prefix[0].length), 'intent'), ...(not && { not }) };
      } else finish(match.index);
      start = match.index + token.length;
    }
  }
  if (groups.length) invalid('intent', 'matching parentheses');
  finish(source.length);
  return steps;
}

function readCondition(condition: unknown, path: string) {
  fields(condition, path, ['exists', 'domain', 'not']);
  const exists = text(condition.exists, `${path}.exists`);
  if (Object.hasOwn(condition, 'not') && typeof condition.not !== 'boolean') invalid(`${path}.not`, 'boolean');
  return {
    exists,
    ...(Object.hasOwn(condition, 'domain') && { domain: label(condition.domain, `${path}.domain`) }),
    ...(typeof condition.not === 'boolean' && { not: condition.not }),
  };
}

function readSteps(value: unknown): SemanticStep[] {
  const path = 'program.steps';
  const prior = new Set<string>();
  const steps = list(value, path, (step, i) => {
    const p = `${path}[${i}]`;
    fields(step, p, ['id', 'intent', 'after', 'when']);
    const intent = action(step.intent, `${p}.intent`);
    const id = Object.hasOwn(step, 'id') ? label(step.id, `${p}.id`) : undefined;
    if (id && prior.has(id)) throw new SelectorDiagnostic('DUPLICATE', `${p}.id`, 'unique step name');
    let after: string[] | undefined;
    if (Object.hasOwn(step, 'after')) {
      after = list(step.after, `${p}.after`, (ref, j) => label(ref, `${p}.after[${j}]`));
      if (after.some(ref => !prior.has(ref)) || new Set(after).size !== after.length) invalid(`${p}.after`, 'distinct earlier step names');
    }
    if (id) prior.add(id);
    return { intent, ...(id && { id }), ...(after && { after }),
      ...(Object.hasOwn(step, 'when') && { when: readCondition(step.when, `${p}.when`) }) };
  });
  if (!steps.length) invalid(path, 'nonempty array of steps');
  return steps;
}

function readProgram(data: unknown): SemanticProgram {
  fields(data, 'program', ['version', 'name', 'parameters', 'steps']);
  if (data.version !== 1) throw new SelectorDiagnostic('VERSION', 'program.version', 'version 1');
  return {
    version: 1,
    ...(Object.hasOwn(data, 'name') && { name: label(data.name, 'program.name') }),
    ...(Object.hasOwn(data, 'parameters') && { parameters: readParameters(data.parameters, 'program.parameters') }),
    steps: readSteps(data.steps),
  };
}

function argument(value: unknown, parameter: SemanticParameter, path: string): string {
  switch (parameter.type) {
    case 'number':
      if (typeof value !== 'number') invalid(path, 'number');
      return String(checkNumber(value, parameter, path));
    case 'boolean':
      if (typeof value !== 'boolean') invalid(path, 'boolean');
      return String(value);
    case 'enum':
      if (typeof value !== 'string' || !Object.hasOwn(parameter.values, value)) invalid(path, 'declared enum key');
      return value;
  }
}

/** Parse command boundaries once. A saved program keeps its placeholders; only the returned steps use the arguments. */
export function prepareSemanticProgram(input: { readonly intent?: string; readonly program?: unknown; readonly args?: unknown }):
    { program: SemanticProgram; steps: readonly SemanticStep[] } {
  fields(input, '$');
  if ((input.intent === undefined) === (input.program === undefined)) invalid('$', 'exactly one of intent or program');
  const program: SemanticProgram = input.intent === undefined ? readProgram(input.program)
    : { version: 1, steps: parseIntent(text(input.intent, 'intent')) };
  const args = input.args === undefined ? {} : input.args;
  fields(args, 'args');
  const values = new Map<string, string>();
  for (const [key, parameter] of Object.entries(program.parameters ?? {})) {
    if (!Object.hasOwn(args, key)) invalid(`args.${key}`, 'required argument');
    values.set(key, argument(args[key], parameter, `args.${key}`));
  }
  for (const key of Object.keys(args)) if (!values.has(key)) invalid(`args.${key}`, 'declared parameter');

  const used = new Set<string>();
  function render(template: string, path: string) {
    const result = template.replace(/\$\{([^{}]*)\}|[${}]/gu, (_slot, key: string | undefined) => {
      if (!key) invalid(path, 'a ${name} placeholder');
      const value = values.get(key);
      if (value === undefined) invalid(path, 'declared parameter');
      used.add(key);
      return value;
    });
    if (result.length > SELECTOR_LIMITS.characters) throw new SelectorDiagnostic('BUDGET', path, `rendered length <= ${SELECTOR_LIMITS.characters}`);
    return result;
  }
  const steps = program.steps.map((step, i) => {
    const path = `program.steps[${i}]`;
    return {
      ...step, intent: render(step.intent, `${path}.intent`),
      ...(step.after && { after: [...step.after] }),
      ...(step.when && { when: { ...step.when, exists: render(step.when.exists, `${path}.when.exists`) } }),
    };
  });
  for (const key of values.keys()) if (!used.has(key)) invalid(`program.parameters.${key}`, 'parameter referenced by a placeholder');
  return { program, steps };
}
