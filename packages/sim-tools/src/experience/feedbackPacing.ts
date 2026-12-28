import type {
  ExperienceFinding,
  ExperienceGateStatus,
  FeedbackPacingOptions,
  FeedbackPacingReport,
  FeedbackTier,
  PivotOrPolishDecision,
  PivotOrPolishInput,
} from './types';

const IMPACT_TIERS: ReadonlySet<FeedbackTier> = new Set(['state_impact', 'power_shift', 'climax']);

/**
 * Audits 5-tier feedback pacing, dead-zone droughts, proven doomed tails, and human reaction windows.
 */
export function analyzeFeedbackPacing(options: FeedbackPacingOptions): FeedbackPacingReport {
  const {
    runs,
    minActionsForLoopCheck = 15,
    minMicroSuccessesForLoopCheck = 10,
    minImpactPerMicroSuccess = 0.1,
    maxImpactGapSteps,
    maxImpactGapMs,
    maxImpactGapRatio = 0.45,
    maxDoomedTailRatio = 0.15,
    minGazeJumpLeadMs = 350,
    minContinuousLeadMs = 220,
  } = options;

  const tierCounts: Record<FeedbackTier, number> = {
    input_ack: 0,
    micro_success: 0,
    state_impact: 0,
    power_shift: 0,
    climax: 0,
  };

  if (runs.length === 0) {
    return {
      status: 'uncovered',
      findings: [],
      runs: 0,
      tierCounts,
      impactPerMicroSuccess: null,
      maxImpactGapSteps: null,
      maxImpactGapMs: null,
      maxImpactGapRatio: null,
      maxDoomedTailRatio: null,
      worstReactionWindow: null,
    };
  }

  const findings: ExperienceFinding[] = [];
  let maxGapStepsObserved: number | null = null;
  let maxGapMsObserved: number | null = null;
  let maxGapRatioObserved: number | null = null;
  let maxDoomedTailObserved: number | null = null;
  let worstWindow: FeedbackPacingReport['worstReactionWindow'] = null;
  let totalEventCount = 0;
  let checkedReactionWindows = 0;

  for (const run of runs) {
    const sorted = [...run.events].sort((a, b) => a.atMs - b.atMs);
    for (const ev of sorted) {
      tierCounts[ev.tier] += 1;
      totalEventCount += 1;
    }

    // Impact gaps (in steps when totalSteps & stepIndex are present, and in ms when durationMs > 0)
    const impactEvents = sorted.filter((e) => IMPACT_TIERS.has(e.tier));
    if (run.durationMs > 0 && sorted.length > 0) {
      let prevMs = 0;
      let runMaxMs = 0;
      for (const ev of impactEvents) {
        runMaxMs = Math.max(runMaxMs, Math.max(0, ev.atMs - prevMs));
        prevMs = ev.atMs;
      }
      runMaxMs = Math.max(runMaxMs, Math.max(0, run.durationMs - prevMs));
      maxGapMsObserved = maxGapMsObserved === null ? runMaxMs : Math.max(maxGapMsObserved, runMaxMs);
      if (run.durationMs >= 5000) {
        const ratio = runMaxMs / run.durationMs;
        maxGapRatioObserved = maxGapRatioObserved === null ? ratio : Math.max(maxGapRatioObserved, ratio);
      }
    }

    if (run.totalSteps !== undefined && run.totalSteps > 0) {
      const impactSteps = impactEvents
        .map((e) => e.stepIndex)
        .filter((s): s is number => typeof s === 'number' && Number.isInteger(s) && s >= 0)
        .sort((a, b) => a - b);
      let prevStep = -1;
      let runMaxSteps = 0;
      for (const step of impactSteps) {
        runMaxSteps = Math.max(runMaxSteps, Math.max(0, step - prevStep - 1));
        prevStep = step;
      }
      runMaxSteps = Math.max(runMaxSteps, Math.max(0, run.totalSteps - 1 - prevStep));
      maxGapStepsObserved = maxGapStepsObserved === null ? runMaxSteps : Math.max(maxGapStepsObserved, runMaxSteps);
      if (run.totalSteps >= 6) {
        const ratio = runMaxSteps / run.totalSteps;
        maxGapRatioObserved = maxGapRatioObserved === null ? ratio : Math.max(maxGapRatioObserved, ratio);
      }
    }

    // Proven doomed tail on losing runs
    if (run.won === false) {
      let tailRatio: number | null = null;
      if (
        run.firstProvenUnsolvableStep !== undefined &&
        run.firstProvenUnsolvableStep !== null &&
        run.totalSteps !== undefined &&
        run.totalSteps > 0
      ) {
        const remaining = Math.max(0, run.totalSteps - run.firstProvenUnsolvableStep);
        tailRatio = remaining / run.totalSteps;
      } else if (
        run.firstProvenUnsolvableMs !== undefined &&
        run.firstProvenUnsolvableMs !== null &&
        run.durationMs > 0
      ) {
        const remainingMs = Math.max(0, run.durationMs - run.firstProvenUnsolvableMs);
        tailRatio = remainingMs / run.durationMs;
      }
      if (tailRatio !== null) {
        maxDoomedTailObserved = maxDoomedTailObserved === null ? tailRatio : Math.max(maxDoomedTailObserved, tailRatio);
      }
    }

    // Ergonomic reaction & gaze-jump windows
    if (run.reactionWindows) {
      for (const w of run.reactionWindows) {
        checkedReactionWindows += 1;
        const leadMs = w.judgeAtMs - w.cueAtMs;
        const gazeJump = Boolean(w.gazeJump);
        const requiredMs = gazeJump ? minGazeJumpLeadMs : minContinuousLeadMs;
        const margin = leadMs - requiredMs;
        if (worstWindow === null || margin < worstWindow.leadMs - worstWindow.requiredMs) {
          worstWindow = { id: w.id, leadMs, requiredMs, gazeJump };
        }
      }
    }
  }

  const totalActions = tierCounts.input_ack + tierCounts.micro_success;
  const totalStateImpacts = tierCounts.state_impact + tierCounts.power_shift + tierCounts.climax;
  const impactPerMicroSuccess = tierCounts.micro_success > 0 ? totalStateImpacts / tierCounts.micro_success : null;

  if (
    totalActions >= minActionsForLoopCheck &&
    (totalStateImpacts === 0 ||
      (tierCounts.micro_success >= minMicroSuccessesForLoopCheck &&
        impactPerMicroSuccess !== null &&
        impactPerMicroSuccess < minImpactPerMicroSuccess))
  ) {
    findings.push({
      code: 'EMPTY_ACTION_LOOP',
      severity: 'fail',
      message: `High input activity (${totalActions} inputs, ${tierCounts.micro_success} micro-successes) produced only ${totalStateImpacts} state-impacting outcomes (ratio ${impactPerMicroSuccess?.toFixed(3) ?? '0'}).`,
      evidence: {
        totalActions,
        microSuccesses: tierCounts.micro_success,
        totalStateImpacts,
        impactPerMicroSuccess,
        minImpactPerMicroSuccess,
      },
    });
  }

  const droughtBySteps = maxImpactGapSteps !== undefined && maxGapStepsObserved !== null && maxGapStepsObserved > maxImpactGapSteps;
  const droughtByMs = maxImpactGapMs !== undefined && maxGapMsObserved !== null && maxGapMsObserved > maxImpactGapMs;
  const droughtByRatio = maxGapRatioObserved !== null && maxGapRatioObserved > maxImpactGapRatio;
  if (droughtBySteps || droughtByMs || droughtByRatio) {
    findings.push({
      code: 'FEEDBACK_DROUGHT',
      severity: 'fail',
      message: `Long gap without state-impacting feedback (max steps=${maxGapStepsObserved ?? 'n/a'}, max ms=${maxGapMsObserved?.toFixed(0) ?? 'n/a'}, ratio=${maxGapRatioObserved?.toFixed(2) ?? 'n/a'}).`,
      evidence: {
        maxImpactGapSteps: maxGapStepsObserved,
        maxImpactGapMs: maxGapMsObserved,
        maxImpactGapRatio: maxGapRatioObserved,
        maxAllowedRatio: maxImpactGapRatio,
      },
    });
  }

  if (maxDoomedTailObserved !== null && maxDoomedTailObserved > maxDoomedTailRatio) {
    findings.push({
      code: 'DOOMED_TAIL',
      severity: 'fail',
      message: `Player was forced to keep acting for ${(maxDoomedTailObserved * 100).toFixed(1)}% of a run after defeat was already proven (threshold ${(maxDoomedTailRatio * 100).toFixed(0)}%).`,
      evidence: { maxDoomedTailRatio: maxDoomedTailObserved, threshold: maxDoomedTailRatio },
    });
  }

  if (worstWindow !== null && worstWindow.leadMs < worstWindow.requiredMs) {
    findings.push({
      code: 'INSUFFICIENT_REACTION_WINDOW',
      severity: 'fail',
      message: `Reaction window "${worstWindow.id}" provides only ${worstWindow.leadMs.toFixed(0)}ms lead time (minimum ${worstWindow.requiredMs}ms for ${worstWindow.gazeJump ? 'gaze-jump' : 'continuous'} cue).`,
      evidence: {
        id: worstWindow.id,
        leadMs: worstWindow.leadMs,
        requiredMs: worstWindow.requiredMs,
        gazeJump: worstWindow.gazeJump,
      },
    });
  }

  const covered = totalEventCount > 0 || maxDoomedTailObserved !== null || checkedReactionWindows > 0;
  const status: ExperienceGateStatus = !covered
    ? 'uncovered'
    : findings.some((f) => f.severity === 'fail')
      ? 'fail'
      : findings.some((f) => f.severity === 'warn')
        ? 'warn'
        : 'pass';

  return {
    status,
    findings,
    runs: runs.length,
    tierCounts,
    impactPerMicroSuccess,
    maxImpactGapSteps: maxGapStepsObserved,
    maxImpactGapMs: maxGapMsObserved,
    maxImpactGapRatio: maxGapRatioObserved,
    maxDoomedTailRatio: maxDoomedTailObserved,
    worstReactionWindow: worstWindow,
  };
}

const POLISH_DEFECTS: ReadonlySet<string> = new Set([
  'INSUFFICIENT_REACTION_WINDOW',
  'SIGNATURE_NEVER_REALIZED',
  'SIGNATURE_TOO_LATE',
  'DOOMED_TAIL',
  'FEEDBACK_DROUGHT',
]);

/** Triage one experienced segment. A structural warning cannot supply a player's verdict. */
export function decidePivotOrPolish(input: PivotOrPolishInput): PivotOrPolishDecision {
  const continuation = input.continuationState ?? (input.playerWantsNextIdea === true ? 'exploration' : 'unknown');
  const reportedFun = input.playerFoundFun;
  const reasons: string[] = [];
  const decide = (action: PivotOrPolishDecision['action'], reason: string): PivotOrPolishDecision => ({
    action, continuation, reportedFun, forbidMicroTuning: action === 'pivot', reasons: [...reasons, reason],
  });
  const blockers = input.executionDefects.filter(d => POLISH_DEFECTS.has(d));
  const risks = input.executionDefects.filter(d => !POLISH_DEFECTS.has(d));
  if (risks.length) reasons.push(`Check structural risks against the intended experience: ${risks.join(', ')}`);
  if (blockers.length) return decide('polish', `Reproduce and repair execution blockers: ${blockers.join(', ')}`);
  if (input.motionReadable === false) return decide('polish', 'Repair motion readability and recheck the same action.');
  if (input.feedbackScope && input.feedbackScope !== 'segment') {
    return decide('needs_playtest', `Feedback scope is ${input.feedbackScope}. Locate the affected segment before attributing a cause.`);
  }
  if (!input.playerUnderstood) return decide('polish', 'Check the first missed cue or affordance.');
  if (reportedFun === null) return decide('needs_playtest', 'Preference for this segment is unknown.');
  if (!reportedFun) {
    if (!input.playerSucceeded) return decide('needs_playtest', 'Negative feedback before success. Separate blocked intent, an unpleasant failure and an unwanted goal.');
    if (input.motionReadable === null) return decide('needs_playtest', 'Negative feedback. Check whether the consequence was perceptible.');
    return decide('pivot', 'The player understood and achieved the intended action and disliked the readable result. Compare a different relationship or goal.');
  }
  if (risks.length) return decide('needs_playtest', 'Preserve the liked segment and isolate the reported risk with a controlled comparison.');
  if (input.requireExploration && continuation !== 'exploration') {
    return decide('needs_playtest', 'The player liked this segment. Investigate the separate exploration goal.');
  }
  return decide('advance', 'Preserve this liked segment. Progression and replay goals require their own evidence.');
}
