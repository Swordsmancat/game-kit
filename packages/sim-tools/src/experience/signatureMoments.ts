import type {
  ExperienceFinding,
  ExperienceGateStatus,
  SignatureMomentObservation,
  SignatureMomentSummary,
  SignatureMomentsOptions,
  SignatureMomentsReport,
} from './types';

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Audits whether declared signature threats, boss attacks, and payoff moments actually play out
 * in normal runs instead of being silently cancelled, killed prematurely, or delayed past relevance.
 */
export function analyzeSignatureMoments(options: SignatureMomentsOptions): SignatureMomentsReport {
  const {
    observations,
    minCompletionRate = 0.5,
    minStateImpactRate = 0.5,
    maxFirstCompletionRatio = 0.65,
    maxFirstCompletionMs,
  } = options;

  if (observations.length === 0) {
    return { status: 'uncovered', findings: [], moments: [] };
  }

  const groups = new Map<string, SignatureMomentObservation[]>();
  for (const obs of observations) {
    const bucket = groups.get(obs.id);
    if (bucket) bucket.push(obs);
    else groups.set(obs.id, [obs]);
  }

  const findings: ExperienceFinding[] = [];
  const moments: SignatureMomentSummary[] = [];

  for (const [id, list] of groups) {
    const first = list[0]!;
    const runs = list.length;
    const attempted = list.filter((o) => o.attempted).length;
    const completedList = list.filter((o) => o.completed);
    const completed = completedList.length;
    const impacted = completedList.filter((o) => o.alteredState).length;
    const completionRate = completed / runs;
    const attemptRate = attempted / runs;
    const stateImpactRate = completed > 0 ? impacted / completed : null;

    const timesMs = completedList
      .map((o) => o.firstCompletedAtMs)
      .filter((t): t is number => typeof t === 'number' && Number.isFinite(t) && t >= 0);
    const ratios = completedList
      .filter((o) => typeof o.firstCompletedAtMs === 'number' && Number.isFinite(o.firstCompletedAtMs) && o.runDurationMs > 0)
      .map((o) => o.firstCompletedAtMs! / o.runDurationMs);

    const medianFirstCompletionMs = median(timesMs);
    const medianFirstCompletionRatio = median(ratios);

    const abortReasons: Record<string, number> = Object.create(null);
    for (const o of list) {
      if (!o.completed && o.abortReason) {
        abortReasons[o.abortReason] = (abortReasons[o.abortReason] ?? 0) + 1;
      }
    }

    let momentStatus: ExperienceGateStatus = 'pass';

    if (completionRate < minCompletionRate) {
      momentStatus = 'fail';
      findings.push({
        code: 'SIGNATURE_NEVER_REALIZED',
        severity: 'fail',
        message: `Signature ${first.kind} "${id}" completed in only ${(completionRate * 100).toFixed(1)}% of normal runs (threshold ${(minCompletionRate * 100).toFixed(0)}%).`,
        evidence: { id, kind: first.kind, runs, attempted, completed, completionRate, minCompletionRate },
      });
    } else if (stateImpactRate !== null && stateImpactRate < minStateImpactRate) {
      momentStatus = 'fail';
      findings.push({
        code: 'SIGNATURE_NO_IMPACT',
        severity: 'fail',
        message: `Signature ${first.kind} "${id}" completed but visibly altered state in only ${(stateImpactRate * 100).toFixed(1)}% of realizations.`,
        evidence: { id, kind: first.kind, completed, impacted, stateImpactRate, minStateImpactRate },
      });
    }

    const tooLateByRatio = medianFirstCompletionRatio !== null && medianFirstCompletionRatio > maxFirstCompletionRatio;
    const tooLateByMs = maxFirstCompletionMs !== undefined && medianFirstCompletionMs !== null && medianFirstCompletionMs > maxFirstCompletionMs;
    if (tooLateByRatio || tooLateByMs) {
      momentStatus = 'fail';
      findings.push({
        code: 'SIGNATURE_TOO_LATE',
        severity: 'fail',
        message: `Signature ${first.kind} "${id}" first realized too late (median ${medianFirstCompletionMs?.toFixed(0) ?? 'n/a'}ms, ratio ${medianFirstCompletionRatio?.toFixed(2) ?? 'n/a'}).`,
        evidence: {
          id,
          kind: first.kind,
          medianFirstCompletionMs,
          medianFirstCompletionRatio,
          maxFirstCompletionRatio,
          maxFirstCompletionMs: maxFirstCompletionMs ?? null,
        },
      });
    }

    moments.push({
      id,
      label: first.label ?? id,
      kind: first.kind,
      runs,
      attemptRate,
      completionRate,
      stateImpactRate,
      medianFirstCompletionMs,
      medianFirstCompletionRatio,
      abortReasons,
      status: momentStatus,
    });
  }

  const status: ExperienceGateStatus = findings.some((f) => f.severity === 'fail')
    ? 'fail'
    : findings.some((f) => f.severity === 'warn')
      ? 'warn'
      : 'pass';

  return { status, findings, moments };
}
