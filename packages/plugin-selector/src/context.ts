import { record } from './analyze';
import { SELECTOR_LIMITS, SelectorDiagnostic } from './diagnostic';
import { consume } from './evaluate';
import { generateSelector, type GeneratedSelector } from './generate';
import type { Selection, SelectorLanguage, SelectorView } from './model';

export interface SelectorTurn {
  readonly intent: string;
  readonly candidate?: string;
  readonly choices?: Readonly<Record<string, string>>;
  readonly from?: string;
  readonly saveAs?: string;
}

/** Replayable instructions, never client-provided row indices. A view id must identify one immutable snapshot. */
export interface SelectorContext {
  readonly domain: string;
  readonly view: string | number;
  readonly turns: readonly SelectorTurn[];
}

export interface ContextSelection extends GeneratedSelector {
  readonly selection: Selection;
  readonly context: SelectorContext;
  /** Includes every selection used to restrict this turn. */
  readonly verifiedScope: boolean;
}

type Scope = Pick<ContextSelection, 'selection' | 'verifiedScope'>;

function readTurn(value: unknown): SelectorTurn {
  if (!record(value) || typeof value.intent !== 'string' || !value.intent.trim() ||
      Object.keys(value).some(key => !['intent', 'candidate', 'choices', 'from', 'saveAs'].includes(key))) {
    throw new SelectorDiagnostic('INVALID', 'context.turns', 'intent, optional candidate, choices, from and saveAs');
  }
  const { intent, candidate, choices, from, saveAs } = value;
  if (intent.length > SELECTOR_LIMITS.characters) throw new SelectorDiagnostic('BUDGET', 'intent', `length <= ${SELECTOR_LIMITS.characters}`);
  if ((candidate !== undefined && typeof candidate !== 'string') || (from !== undefined && (typeof from !== 'string' || !from.trim())) ||
      (saveAs !== undefined && (typeof saveAs !== 'string' || !saveAs.trim() || saveAs === 'last' || saveAs === 'root'))) {
    throw new SelectorDiagnostic('INVALID', 'context.turns', 'string candidate, nonempty reference and unique name other than last or root');
  }
  const turn = { intent, ...(candidate !== undefined && { candidate }), ...(from && { from }), ...(saveAs && { saveAs }) };
  if (choices === undefined) return turn;
  if (!record(choices)) throw new SelectorDiagnostic('INVALID', 'choices', 'dictionary of selected identifiers');
  const answers: Record<string, string> = Object.create(null);
  for (const [key, answer] of Object.entries(choices)) {
    if (typeof answer !== 'string') throw new SelectorDiagnostic('INVALID', `choices.${key}`, 'identifier');
    answers[key] = answer;
  }
  return { ...turn, choices: answers };
}

function priorTurns(view: Pick<SelectorView<unknown>, 'domain' | 'id'>, context: unknown): SelectorTurn[] {
  if (context === undefined) return [];
  if (!record(context) || !Array.isArray(context.turns) || !context.turns.length ||
      Object.keys(context).some(key => !['domain', 'view', 'turns'].includes(key))) {
    throw new SelectorDiagnostic('INVALID', 'context', 'previous domain, view and nonempty turns');
  }
  if (context.domain !== view.domain || context.view !== view.id) {
    throw new SelectorDiagnostic('STALE', 'context.view', 'same domain and view revision');
  }
  if (context.turns.length >= SELECTOR_LIMITS.turns) throw new SelectorDiagnostic('BUDGET', 'context.turns', `at most ${SELECTOR_LIMITS.turns} turns`);
  return context.turns.map(readTurn);
}

// A leading reference carries no predicate. Blank it, preserving original UTF-16 offsets for diagnostics.
const reference = /^\s*(?:从(?:这些|那些|刚才选中的)([^\s，,。]{0,32}?)中(?:再)?(?:选出|筛选出|找出|选择)?|(?:把|将)?(?:其中|刚才选中的那些|刚才选中的|上次选中的|这些|那些)(?:的)?(?:再)?(?:选出|筛选出|找出|选择)?)[，,\s]*/u;

export function selectInContext<Row>(language: SelectorLanguage, view: SelectorView<Row>, request: SelectorTurn,
  context?: unknown): ContextSelection {
  const turns = priorTurns(view, context);
  const named = new Map<string, Scope>();
  let last: Scope | undefined;
  function run(turn: SelectorTurn): GeneratedSelector & Scope {
    const { from, saveAs, choices, candidate } = turn;
    if (saveAs && named.has(saveAs)) throw new SelectorDiagnostic('DUPLICATE', 'saveAs', `unused name (got ${saveAs})`);
    const match = reference.exec(turn.intent);
    const base = from === 'root' ? undefined : from && from !== 'last' ? named.get(from) : last;
    if (!base && (match || (from && from !== 'root'))) {
      throw new SelectorDiagnostic('UNRESOLVED', 'from', `provide a prior selection${named.size ? `: last | ${[...named.keys()].join(' | ')}` : ''}`);
    }
    const kind = base?.selection.kind;
    const domain = view.domain;
    let scope = base && consume(base.selection, view);
    const noun = match?.[1];
    if (noun && kind) {
      const terms = language.describe(domain)[kind]!.terms;
      if (noun !== kind && !terms?.names?.includes(noun)) {
        // A qualified reference such as “从这些建筑中” must not include prior non-buildings.
        const qualifier = generateSelector(language, { domain, kind, choices, intent: noun });
        if (qualifier.rule.kind !== kind) throw new SelectorDiagnostic('INTENT_MISMATCH', 'from', `expected ${kind}`);
        scope = consume(language.compile(domain, qualifier.rule).select(view, scope), view);
      }
    }
    const intent = match ? ' '.repeat(match[0].length) + turn.intent.slice(match[0].length) : turn.intent;
    const generated: GeneratedSelector = !intent.trim() && kind && candidate === undefined
      ? { expression: `select ${kind} where true`, rule: language.analyze(domain, `select ${kind} where true`),
          verification: 'vocabulary', coverage: { sources: [], unresolved: [] }, revisions: [] }
      : generateSelector(language, { domain, kind, choices, intent, candidate });
    if (kind && generated.rule.kind !== kind) throw new SelectorDiagnostic('INTENT_MISMATCH', 'from', `expected ${kind}`);
    const selection = language.compile(domain, generated.rule).select(view, scope);
    consume(selection, view);
    const verifiedScope = generated.verification === 'vocabulary' && (!base || base.verifiedScope);
    last = { selection, verifiedScope };
    if (saveAs) named.set(saveAs, last);
    return { ...generated, selection, verifiedScope };
  }
  for (const turn of turns) run(turn);
  const current = readTurn(request);
  const result = run(current);
  turns.push(current);
  return { ...result, context: { domain: view.domain, view: view.id, turns } };
}
