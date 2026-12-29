import {
  bindSemanticAction, generateSelector, isSelectorDiagnostic, prepareSemanticProgram, selectInContext,
  type ContextSelection, type SelectorTurn,
} from '@game-kit/plugin-selector/generate';
import { SelectorDiagnostic, type SelectorView, type SemanticProgram } from '@game-kit/plugin-selector/pure';
import type { ActionPreview, ConsoleError, ExecutionPlan, GameAdapter } from './protocol';
import { validateExecutionPlan } from './planValidator';
import { deepEqual } from './query';
import type { ManagedSession } from './sessionTypes';

export interface SemanticInput {
  readonly intent?: string;
  readonly program?: unknown;
  readonly args?: unknown;
  readonly choices?: Readonly<Record<string, string>>;
  readonly context?: unknown;
}

export interface SemanticStepPreview {
  readonly id?: string;
  readonly intent: string;
  readonly status: 'ready' | 'skipped';
  readonly reason?: 'condition' | 'dependency';
  readonly conditionMatches?: number;
  readonly targetIds?: readonly (string | number)[];
  readonly selector?: string;
  /** One entry per action in the flattened plan, null when no effect preview is available. */
  readonly effects?: readonly (ActionPreview | null)[];
}

export interface SemanticPreview {
  readonly id: string;
  readonly session: string;
  readonly revision: number;
  readonly game: string;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly scenario: string;
  readonly steps: readonly SemanticStepPreview[];
  readonly plan: ExecutionPlan;
}

export interface SemanticPreviewData {
  readonly program: SemanticProgram;
  readonly preview: SemanticPreview;
}

export function semanticError(error: unknown, planStep?: number): ConsoleError {
  if (!isSelectorDiagnostic(error)) throw error;
  const { code, path, expected, span, clarification, message } = error;
  return { code: code === 'STALE' ? 'STALE_REVISION' : code === 'INCOMPLETE' ? 'VALIDATION_FAILED' : 'INVALID_PLAN',
    message, planStep, details: { code, path, expected, span, clarification } };
}

function project(adapter: GameAdapter, state: unknown, domain: string, revision: string): SelectorView<unknown> {
  if (!adapter.selectorView) throw new SelectorDiagnostic('UNSUPPORTED', 'selectorView', 'a project selector view');
  const view = adapter.selectorView(state, domain, revision);
  if (view.id !== revision || view.domain !== domain) throw new SelectorDiagnostic('STALE', 'selectorView', 'current domain and revision');
  return view;
}

export function selectCurrent(adapter: GameAdapter, state: unknown, revision: string,
  turn: SelectorTurn & { readonly domain?: string; readonly context?: unknown }): ContextSelection {
  const language = adapter.selectors;
  if (!language) throw new SelectorDiagnostic('UNSUPPORTED', 'selectors', 'a project vocabulary');
  const { context, intent, candidate, choices, from, saveAs } = turn;
  const prior = context && typeof context === 'object' && 'domain' in context && typeof context.domain === 'string' ? context.domain : undefined;
  const domains = language.domains();
  const domain = turn.domain ?? prior ?? (domains.length === 1 ? domains[0]! : generateSelector(language, { intent, candidate, choices }).rule.domain);
  language.describe(domain);
  return selectInContext(language, project(adapter, state, domain, revision), { intent, candidate, choices, from, saveAs }, context);
}

const MAX_ACTIONS = 256;

/** Rebind each instruction against the projected state. Only project-owned legality can authorize a concrete input. */
export function compileSemanticPlan(s: ManagedSession, viewId: string, id: string, input: SemanticInput): SemanticPreviewData | ConsoleError {
  const { adapter } = s;
  if (!adapter.actions.some(a => a.semantic)) return { code: 'UNSUPPORTED_CAPABILITY', message: `${adapter.id} has no semantic actions` };
  let planStep: number | undefined;
  try {
    const { program, steps } = prepareSemanticProgram(input);
    if (input.context !== undefined && (!input.context || typeof input.context !== 'object' ||
        !('view' in input.context) || input.context.view !== viewId)) {
      throw new SelectorDiagnostic('STALE', 'context.view', 'current session and revision');
    }
    const completed = new Set<string>();
    const report: SemanticStepPreview[] = [];
    const actions: { action: Readonly<Record<string, unknown>> }[] = [];
    const tuning = s.tuning.fork();
    let state = structuredClone(s.state);
    for (const [index, step] of steps.entries()) {
      planStep = index + 1;
      const { intent, after, when } = step;
      const entry = { ...(step.id && { id: step.id }), intent };
      if (after?.some(name => !completed.has(name))) {
        report.push({ ...entry, status: 'skipped', reason: 'dependency' });
        continue;
      }
      const revision = actions.length ? `${viewId}/projection/${actions.length}` : viewId;
      let conditionMatches: number | undefined;
      if (when) {
        const result = selectCurrent(adapter, state, revision, { intent: when.exists, domain: when.domain, choices: input.choices });
        if (!result.verifiedScope) throw new SelectorDiagnostic('INCOMPLETE', 'when.exists', 'a fully verified condition');
        conditionMatches = result.selection.yes.length;
        if ((conditionMatches > 0) === !!when.not) {
          report.push({ ...entry, status: 'skipped', reason: 'condition', conditionMatches });
          continue;
        }
      }
      // A client scope belongs to the original view only. Later steps must select from their new state.
      const binding = bindSemanticAction(adapter.actions, { intent, language: adapter.selectors,
        view: domain => project(adapter, state, domain, revision), choices: input.choices, context: index === 0 ? input.context : undefined });
      if (index === 0 && input.context !== undefined && !binding.selection) {
        throw new SelectorDiagnostic('INVALID', 'context', 'a targeted first action');
      }
      if (actions.length + binding.actions.length > MAX_ACTIONS) {
        return { code: 'STEP_LIMIT_EXCEEDED', message: `Semantic programs allow at most ${MAX_ACTIONS} actions`, planStep };
      }
      const batch = binding.actions.map(action => ({ action }));
      const validation = validateExecutionPlan(adapter, { steps: batch }, tuning.getValues());
      if (!validation.ok) return { ...validation.error!, planStep, actionIndex: actions.length + (validation.error!.planStep ?? 1) - 1 };
      const effects: (ActionPreview | null)[] = [];
      for (const { action } of batch) {
        tuning.advanceBoundary(adapter.actionBoundary?.(action) ?? 'nextAction');
        const params = tuning.getValues();
        const preview = adapter.previewAction?.(state, action, params) ?? null;
        const available = adapter.isLegalAction ? undefined : adapter.listAvailableActions?.(state, params);
        const legal = adapter.isLegalAction?.(state, action, params)
          ?? available?.availableActions.some(item => deepEqual(item.action, action)) ?? preview?.legal;
        if (!legal || preview?.legal === false) {
          const blocked = available?.blockedActions.find(item => deepEqual(item.action, action));
          return { code: 'INVALID_ACTION', planStep, actionIndex: actions.length,
            message: preview?.reason ?? blocked?.reason ?? `Action ${action.kind} is unavailable in the current state`,
            details: { action, targetIds: binding.targetIds, preview } };
        }
        effects.push(preview);
        actions.push({ action });
        if (planStep < steps.length || effects.length < batch.length) state = adapter.applyAction(state, action, params).state;
      }
      report.push({ ...entry, status: 'ready', targetIds: binding.targetIds, effects,
        ...(conditionMatches !== undefined && { conditionMatches }), ...(binding.selection && { selector: binding.selection.expression }) });
      if (step.id) completed.add(step.id);
    }
    return { program, preview: { id, session: s.id, revision: s.revision, game: adapter.id, gameVersion: adapter.gameVersion,
      contentVersion: adapter.contentVersion, scenario: s.scenarioId, steps: report, plan: { steps: actions } } };
  } catch (error) {
    return semanticError(error, planStep);
  }
}
