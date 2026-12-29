import { hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createSelectorLanguage, SelectorDiagnostic, SELECTOR_LIMITS, generateSelector, generateWithModel } from './selector-api.mjs';

const usage = `selector --schema FILE [--domain NAME] [--describe | --query TEXT | --rule FILE] [--rows FILE]
  --intent TEXT [--choices JSON] [--candidate EXPRESSION | --model NAME] generates an expression and a validated rule.
  --model explicitly sends the vocabulary and goal to GAME_KIT_SELECTOR_ENDPOINT (chat completions URL).
  Omit the query to inspect the vocabulary. With a query, stdout is a validated JSON rule.
  Add --rows to evaluate against an array of records with nested arrays for relations.
  Use - for stdin in place of one query, rule or rows argument.
  Example: npm run --silent selector -- --schema packages/plugin-selector/examples/arena.json --query "select unit where hostile and burning and distance <= 8 order by distance limit 3"`;

function text(file) {
  return readFileSync(file === '-' ? 0 : file, 'utf8').replace(/^\uFEFF/u, '');
}

async function run() {
  const string = { type: 'string' };
  const { values } = parseArgs({ options: {
    schema: string, domain: string, query: string, rule: string, rows: string,
    intent: string, candidate: string, model: string, choices: string,
    describe: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) return usage;
  const { schema, query, rule, rows, intent, candidate, model } = values;
  const modes = Number(query !== undefined) + Number(rule !== undefined) + Number(!!values.describe) + Number(intent !== undefined);
  if (!schema || modes > 1 || (rows !== undefined && query === undefined && rule === undefined && intent === undefined) ||
      ((candidate !== undefined || model !== undefined || values.choices !== undefined) && intent === undefined) || (model !== undefined && (candidate !== undefined || !model.trim())) ||
      [schema, query, rule, rows, intent, candidate].filter(arg => arg === '-').length > 1) throw new SelectorDiagnostic('INVALID', 'arguments', usage);
  const file = JSON.parse(text(schema));
  const options = file?.ok === true ? file.data : file;
  if (!options?.domains || (options.version !== undefined && options.version !== 1)) {
    throw new SelectorDiagnostic('INVALID', 'schema', 'domains dictionary, optional version 1');
  }
  const language = createSelectorLanguage(options);
  const domains = language.domains();
  const domain = values.domain ?? (domains.length === 1 ? domains[0] : undefined);
  let generated;
  if (intent !== undefined) {
    const request = { domain, intent: intent === '-' ? text('-') : intent,
      choices: values.choices === undefined ? undefined : JSON.parse(values.choices) };
    if (model !== undefined) {
      const { chatModel } = await import('./selector-model.mjs');
      generated = await generateWithModel(language, request, chatModel(model));
    } else {
      generated = generateSelector(language, { ...request, candidate: candidate === '-' ? text('-') : candidate });
    }
    if (rows === undefined) return generated;
  } else if (domain === undefined) {
    if (query === undefined && rule === undefined) return { domains };
    throw new SelectorDiagnostic('INVALID', '--domain', domains.join(' | '));
  }
  if (!generated && query === undefined && rule === undefined) {
    return { domain, kinds: language.describe(domain), types: language.types, limits: SELECTOR_LIMITS };
  }
  const input = generated?.rule ?? (query !== undefined ? (query === '-' ? text('-') : query) : JSON.parse(text(rule)));
  if (rule !== undefined && typeof input === 'string') throw new SelectorDiagnostic('INVALID', '--rule', 'JSON object');
  if (rows === undefined) return language.analyze(domain, input);

  const selectedDomain = generated?.rule.domain ?? domain;
  const compiled = language.compile(selectedDomain, input);
  const kinds = language.describe(selectedDomain);
  const links = Object.create(null);
  for (const kind of Object.values(kinds)) {
    for (const relation of Object.keys(kind.relations ?? {})) {
      links[relation] = (row, owner) => {
        if (!Object.hasOwn(row, relation)) return undefined;
        const children = row[relation];
        if (!Array.isArray(children) || !children.every(isRow)) throw new SelectorDiagnostic('DATA', `${owner}.${relation}`, 'array of records');
        return children;
      };
    }
  }
  const data = text(rows);
  const records = JSON.parse(data);
  if (!Array.isArray(records) || !records.every(isRow)) throw new SelectorDiagnostic('DATA', '--rows', 'array of records');
  const selection = compiled.select({
    domain: selectedDomain, id: hash('sha256', data), rows: { [compiled.rule.kind]: records }, links,
    fact: (row, name) => Object.hasOwn(row, name) ? row[name] : undefined,
  });
  if (selection.status === 'incomplete') process.exitCode = 2;
  return { ...(generated ?? { rule: compiled.rule }), selection };
}

function isRow(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

try {
  const result = await run();
  console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
} catch (error) {
  if (error instanceof SelectorDiagnostic) {
    const { code, path, expected, span, clarification } = error;
    console.error(JSON.stringify({ code, path, expected, span, clarification }));
  } else if (error instanceof SyntaxError || error.code) {
    console.error(JSON.stringify({ code: error.code ?? 'JSON', message: error.message }));
  } else throw error;
  process.exitCode = 1;
}
