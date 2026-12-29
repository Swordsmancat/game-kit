import { SELECTOR_LIMITS, SelectorDiagnostic } from './diagnostic';
import { interpret } from './intent';
import { record } from './analyze';
import { checkConstraints, partialCoverage, type IntentCoverage } from './constraints';
import type { Comparisons, Expression, SelectorDomain, SelectorLanguage, SelectorRule } from './model';

export interface GenerationRequest {
  readonly intent: string;
  readonly domain?: string;
  /** Restrict an elliptical follow-up to its prior kind. */
  readonly kind?: string;
  readonly choices?: Readonly<Record<string, string>>;
  /** Optional expression proposed by a calling agent. */
  readonly candidate?: string;
}

export interface SelectorVocabulary {
  readonly domains: Readonly<Record<string, SelectorDomain>>;
  readonly types: Comparisons;
  readonly limits: typeof SELECTOR_LIMITS;
  readonly grammar: string;
}

export function describeSelectors(language: SelectorLanguage, domain?: string): SelectorVocabulary {
  const names = domain === undefined ? language.domains() : [domain];
  return {
    domains: Object.fromEntries(names.map(name => [name, language.describe(name)])),
    types: language.types, limits: SELECTOR_LIMITS,
    grammar: 'select KIND where CONDITION [order by FACT [asc|desc] [limit N]]. CONDITIONS: true (all rows in scope), boolean fact, FACT OP literal, some RELATION(CONDITION), not, and, or, parentheses. OP: == != < <= > >=. Use JSON literals. Order requires a stable key.',
  };
}

export type GenerationIssue = Pick<SelectorDiagnostic, 'code' | 'path' | 'expected' | 'span' | 'clarification'>;
export interface Revision { readonly candidate: string; readonly diagnostic: GenerationIssue }
export interface GeneratedSelector {
  readonly expression: string;
  readonly rule: SelectorRule;
  readonly verification: 'vocabulary' | 'schema-only';
  readonly coverage: IntentCoverage;
  readonly revisions: readonly Revision[];
  readonly warning?: string;
}
export interface SelectorPrompt extends Omit<GenerationRequest, 'candidate'> {
  readonly vocabulary: SelectorVocabulary;
  readonly revisions: readonly Revision[];
}
export type SelectorProposal = { readonly domain: string; readonly expression: string } | { readonly unsupported: string };
export type SelectorModel = (request: SelectorPrompt) => Promise<SelectorProposal>;

/** Consumers may use separately bundled /pure and /generate modules. */
export function isSelectorDiagnostic(error: unknown): error is SelectorDiagnostic {
  return error instanceof Error && error.name === 'SelectorDiagnostic' && 'code' in error && 'path' in error && 'expected' in error;
}

function revision(candidate: string, { code, path, expected, span }: SelectorDiagnostic): Revision {
  return { candidate, diagnostic: { code, path, expected, ...(span && { span }) } };
}

function checkIntent({ intent, choices }: GenerationRequest) {
  if (choices !== undefined && (!record(choices) || Object.entries(choices).some(([key, value]) => !key.trim() || typeof value !== 'string' || !value.trim()))) {
    throw new SelectorDiagnostic('INVALID', 'choices', 'dictionary of term to chosen identifier');
  }
  if (typeof intent !== 'string' || !intent.trim()) throw new SelectorDiagnostic('INVALID', 'intent', 'nonempty natural language goal');
  if (intent.length > SELECTOR_LIMITS.characters) throw new SelectorDiagnostic('BUDGET', 'intent', `length <= ${SELECTOR_LIMITS.characters}`);
}

function grounded(language: SelectorLanguage, domain: string, request: GenerationRequest): GeneratedSelector {
  const { expression, sources } = interpret(language.describe(domain), request.intent, request);
  return { expression, rule: language.analyze(domain, expression), coverage: { sources, unresolved: [] }, verification: 'vocabulary', revisions: [] };
}

function review(language: SelectorLanguage, domain: string, request: GenerationRequest, candidate: string, reference?: GeneratedSelector): GeneratedSelector {
  const { intent } = request;
  if (typeof candidate !== 'string' || !candidate.trim()) throw new SelectorDiagnostic('INVALID', 'candidate', 'nonempty expression');
  const rule = language.analyze(domain, candidate);
  if (reference) {
    checkConstraints(intent, reference.rule, rule, reference.coverage.sources, reference.expression);
    // Keep source paths stable even for an equivalent proposal with reordered siblings.
    return reference;
  }
  if (request.kind !== undefined && request.kind !== rule.kind) throw new SelectorDiagnostic('INTENT_MISMATCH', '$.kind', request.kind);
  // For free prose we can check literals and the schema, but cannot certify every semantic choice.
  const required = intent.match(/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/gu);
  if (required) {
    const numbers = new Map<number, number>();
    function collect(node: Expression) {
      if ('constant' in node) return;
      if ('test' in node) {
        const value = node.test[2];
        if (typeof value === 'number') numbers.set(value, (numbers.get(value) ?? 0) + 1);
      } else if ('some' in node) collect(node.some[1]);
      else if ('not' in node) collect(node.not);
      else for (const child of 'all' in node ? node.all : node.any) collect(child);
    }
    if (rule.limit !== undefined) numbers.set(rule.limit, 1);
    collect(rule.where);
    for (const token of required) {
      const value = Number(token);
      const count = numbers.get(value) ?? 0;
      if (!count) throw new SelectorDiagnostic('INTENT_MISMATCH', 'candidate', `retain numeric constraint ${token}`);
      numbers.set(value, count - 1);
    }
  }
  return { expression: candidate, rule, verification: 'schema-only', revisions: [],
    coverage: partialCoverage(language, intent, rule, request.choices),
    warning: 'Review unresolved fragments against the original intent before use.' };
}

function resolveDomain(language: SelectorLanguage, request: GenerationRequest): string | undefined {
  if (request.domain !== undefined) return request.domain;
  const domains = language.domains();
  if (!domains.length) throw new SelectorDiagnostic('UNSUPPORTED', 'domain', 'registered domain');
  if (domains.length === 1) return domains[0];
  const matches = domains.filter(domain => {
    try { interpret(language.describe(domain), request.intent, request); return true; }
    catch (error) {
      if (!isSelectorDiagnostic(error) || error.code !== 'UNRESOLVED') throw error;
      return false;
    }
  });
  if (matches.length > 1) {
    const selected = request.choices?.domain;
    if (selected && matches.includes(selected)) return selected;
    throw new SelectorDiagnostic('AMBIGUOUS', 'domain', `specify one domain: ${matches.join(' | ')}`, undefined, undefined,
      { term: 'domain', question: '这个目标属于哪个领域？', options: matches.map(value => ({ value, label: value })) });
  }
  return matches[0];
}

/** Offline generation, also used by an MCP client supplying its own candidate. */
export function generateSelector(language: SelectorLanguage, request: GenerationRequest): GeneratedSelector {
  const { candidate } = request;
  checkIntent(request);
  const domain = resolveDomain(language, request);
  if (domain === undefined) throw new SelectorDiagnostic('UNRESOLVED', 'domain', `specify one domain: ${language.domains().join(' | ')}`);
  let reference: GeneratedSelector;
  try { reference = grounded(language, domain, request); }
  catch (error) {
    if (candidate === undefined || !isSelectorDiagnostic(error) || error.code !== 'UNRESOLVED') throw error;
    return review(language, domain, request, candidate);
  }
  if (candidate === undefined) return reference;
  try { return review(language, domain, request, candidate, reference); }
  catch (error) {
    if (!isSelectorDiagnostic(error) || error.code === 'BUDGET') throw error;
    // Regenerate from the intact goal. Guessing a similar field name can silently change scope.
    return { ...reference, revisions: [revision(candidate, error)] };
  }
}

/** The caller supplies the model. Never passes a game state, reader function, or credential. */
export async function generateWithModel(language: SelectorLanguage, request: Omit<GenerationRequest, 'candidate'>,
  propose: SelectorModel): Promise<GeneratedSelector> {
  checkIntent(request);
  const vocabulary = describeSelectors(language, resolveDomain(language, request));
  const revisions: Revision[] = [];
  for (;;) {
    const proposal = await propose({ intent: request.intent, choices: request.choices, kind: request.kind, vocabulary, revisions: revisions.slice() });
    if ('unsupported' in proposal) throw new SelectorDiagnostic('UNRESOLVED', 'intent', proposal.unsupported);
    const { domain, expression } = proposal;
    try {
      if (typeof domain !== 'string' || !Object.hasOwn(vocabulary.domains, domain)) {
        throw new SelectorDiagnostic('UNSUPPORTED', 'domain', Object.keys(vocabulary.domains).join(' | '));
      }
      if (typeof expression !== 'string') throw new SelectorDiagnostic('INVALID', 'candidate', 'expression string');
      const result = generateSelector(language, { ...request, domain, candidate: expression });
      return { ...result, revisions: [...revisions, ...result.revisions] };
    } catch (error) {
      if (!isSelectorDiagnostic(error) || error.code === 'BUDGET' || error.code === 'AMBIGUOUS' || revisions.length === 2) throw error;
      revisions.push(revision(expression, error));
    }
  }
}
