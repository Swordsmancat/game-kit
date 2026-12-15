/**
 * Pure state-derived tutorial engine (zero DOM dependencies).
 *
 * Instead of an imperative step counter that drifts out of sync when players backtrack or close menus,
 * each render pass evaluates ordered rules against the live game snapshot to derive the exact current step.
 */

export interface TutorialStepView<TStepId extends string = string> {
  readonly id: TStepId;
  readonly stepIndex: number;
  readonly totalSteps: number;
  readonly title: string;
  readonly body: string;
  readonly highlightTestId: string | null;
  readonly alternateHighlightTestId?: string;
  readonly requiresAck: boolean;
}

export interface TutorialRule<TSnapshot, TStepId extends string = string> {
  readonly id: TStepId;
  readonly stepIndex: number;
  /** Returns true when this rule describes the action the player currently needs to take. */
  readonly when: (snapshot: TSnapshot, acknowledged: ReadonlySet<TStepId>) => boolean;
  readonly highlightTestId?: string | null | ((snapshot: TSnapshot) => string | null);
  readonly alternateHighlightTestId?: string | ((snapshot: TSnapshot) => string | undefined);
  readonly requiresAck?: boolean;
  readonly copy: (snapshot: TSnapshot) => { readonly title: string; readonly body: string };
}

export interface TutorialEngineOptions<TSnapshot, TStepId extends string = string> {
  readonly rules: readonly TutorialRule<TSnapshot, TStepId>[];
  readonly totalSteps?: number;
  /** Optional guard deciding whether the tutorial is eligible for this run/snapshot. */
  readonly isActive?: (snapshot: TSnapshot) => boolean;
  readonly completedInitially?: boolean;
  readonly onComplete?: () => void;
}

export interface TutorialEngine<TSnapshot, TStepId extends string = string> {
  resolve(snapshot: TSnapshot): TutorialStepView<TStepId> | null;
  acknowledge(stepId: TStepId): void;
  isAcknowledged(stepId: TStepId): boolean;
  resetAcknowledgements(): void;
  complete(): void;
  isCompleted(): boolean;
}

export function createTutorialEngine<TSnapshot, TStepId extends string = string>(
  options: TutorialEngineOptions<TSnapshot, TStepId>,
): TutorialEngine<TSnapshot, TStepId> {
  const totalSteps =
    options.totalSteps ??
    options.rules.reduce((max, r) => Math.max(max, r.stepIndex), 0);
  const acked = new Set<TStepId>();
  let completed = options.completedInitially === true;

  return {
    resolve(snapshot) {
      if (completed) return null;
      if (options.isActive && !options.isActive(snapshot)) return null;

      for (const rule of options.rules) {
        if (rule.requiresAck && acked.has(rule.id)) continue;
        if (!rule.when(snapshot, acked)) continue;
        const { title, body } = rule.copy(snapshot);
        const highlightTestId =
          typeof rule.highlightTestId === 'function'
            ? rule.highlightTestId(snapshot)
            : (rule.highlightTestId ?? null);
        const alternateHighlightTestId =
          typeof rule.alternateHighlightTestId === 'function'
            ? rule.alternateHighlightTestId(snapshot)
            : rule.alternateHighlightTestId;

        return {
          id: rule.id,
          stepIndex: rule.stepIndex,
          totalSteps,
          title,
          body,
          highlightTestId,
          ...(alternateHighlightTestId !== undefined ? { alternateHighlightTestId } : {}),
          requiresAck: rule.requiresAck === true,
        };
      }
      return null;
    },

    acknowledge(stepId) {
      acked.add(stepId);
    },

    isAcknowledged(stepId) {
      return acked.has(stepId);
    },

    resetAcknowledgements() {
      acked.clear();
    },

    complete() {
      if (completed) return;
      completed = true;
      options.onComplete?.();
    },

    isCompleted() {
      return completed;
    },
  };
}
