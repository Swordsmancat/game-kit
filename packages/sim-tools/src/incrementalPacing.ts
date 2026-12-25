/**
 * Pure incremental / idle game pacing & inflation diagnostics (ZERO DOM / ZERO Node I/O).
 *
 * Catches the two classic idle-incremental design failures observed in real playtests:
 * - Runaway exponential inflation (entire tech tree / tier ladder exhausted in minutes)
 * - Dead idle baseline or weak active-play leverage (active play feels pointless or idle stalls)
 */

export interface IncrementalSample {
  readonly elapsedSec: number;
  readonly currency: number;
  readonly ratePerSec: number;
  readonly unlockedNodes: number;
  readonly totalNodes: number;
  readonly tier?: number;
  readonly prestigeCount?: number;
}

export interface IncrementalPacingInput {
  readonly idle: readonly IncrementalSample[];
  readonly active?: readonly IncrementalSample[];
}

export interface IncrementalPacingOptions {
  /** Minimum expected time (seconds) before an active player clears 100% of content nodes (default 1800 = 30 min). */
  readonly minFullClearActiveSec?: number;
  /** Minimum expected time (seconds) before pure idle clears 100% of content nodes (default 3600 = 60 min). */
  readonly minFullClearIdleSec?: number;
  /** Maximum fraction of total nodes allowed to unlock inside any 60s window before flagging runaway burst (default 0.45). */
  readonly maxUnlockSharePerMin?: number;
  /** Maximum wait (seconds) before the first unlock happens in active/idle opening (default 180). */
  readonly maxFirstUnlockSec?: number;
  /** Maximum consecutive gap (seconds) with zero unlocks while content remains unfinished (default 1200). */
  readonly maxDroughtGapSec?: number;
  /** Minimum active-vs-idle currency/rate leverage ratio at comparable horizon (default 1.35). */
  readonly minActiveLeverage?: number;
  /** Maximum active-vs-idle leverage ratio before pure idle feels broken/ignored (default 25). */
  readonly maxActiveLeverage?: number;
}

export type IncrementalPacingIssueCode =
  | 'BROKEN_IDLE_BASE'
  | 'RUNAWAY_INFLATION'
  | 'UNLOCK_BURST_COLLAPSE'
  | 'EARLY_STALL'
  | 'MIDGAME_DROUGHT'
  | 'WEAK_ACTIVE_LEVERAGE'
  | 'IDLE_OBSOLETE';

export interface IncrementalPacingFinding {
  readonly code: IncrementalPacingIssueCode;
  readonly track: 'idle' | 'active' | 'comparison';
  readonly message: string;
}

export interface IncrementalTrackSummary {
  readonly durationSec: number;
  readonly totalNodes: number;
  readonly finalUnlocked: number;
  readonly finalRatePerSec: number;
  readonly finalCurrency: number;
  readonly firstUnlockSec: number | null;
  readonly fullClearSec: number | null;
  readonly maxUnlockSharePerMin: number;
  readonly maxDroughtGapSec: number;
}

export interface IncrementalPacingReport {
  readonly ok: boolean;
  readonly idle: IncrementalTrackSummary;
  readonly active: IncrementalTrackSummary | null;
  readonly activeLeverageRatio: number | null;
  readonly findings: readonly IncrementalPacingFinding[];
}

function summarizeTrack(raw: readonly IncrementalSample[]): IncrementalTrackSummary {
  if (raw.length === 0) {
    return {
      durationSec: 0,
      totalNodes: 0,
      finalUnlocked: 0,
      finalRatePerSec: 0,
      finalCurrency: 0,
      firstUnlockSec: null,
      fullClearSec: null,
      maxUnlockSharePerMin: 0,
      maxDroughtGapSec: 0,
    };
  }
  const samples = [...raw].sort((a, b) => a.elapsedSec - b.elapsedSec);
  const first = samples[0]!;
  const last = samples[samples.length - 1]!;
  const totalNodes = Math.max(1, ...samples.map((s) => Math.max(0, s.totalNodes)));

  let firstUnlockSec: number | null = null;
  let fullClearSec: number | null = null;
  const unlockTimes: number[] = [];
  let prevUnlocked = first.unlockedNodes;

  for (const s of samples) {
    if (s.unlockedNodes > prevUnlocked) {
      const gained = s.unlockedNodes - prevUnlocked;
      for (let k = 0; k < gained; k += 1) unlockTimes.push(s.elapsedSec);
      if (firstUnlockSec === null) firstUnlockSec = s.elapsedSec;
      prevUnlocked = s.unlockedNodes;
    }
    if (fullClearSec === null && s.totalNodes > 0 && s.unlockedNodes >= s.totalNodes) {
      fullClearSec = s.elapsedSec;
    }
  }

  let maxBurstCount = 0;
  for (let i = 0; i < unlockTimes.length; i += 1) {
    const t0 = unlockTimes[i]!;
    let j = i;
    while (j < unlockTimes.length && unlockTimes[j]! - t0 <= 60) j += 1;
    maxBurstCount = Math.max(maxBurstCount, j - i);
  }
  const maxUnlockSharePerMin = Number((maxBurstCount / totalNodes).toFixed(4));

  let maxDroughtGapSec = 0;
  let lastProgressSec = first.elapsedSec;
  for (const t of unlockTimes) {
    maxDroughtGapSec = Math.max(maxDroughtGapSec, t - lastProgressSec);
    lastProgressSec = t;
  }
  if (last.unlockedNodes < totalNodes) {
    maxDroughtGapSec = Math.max(maxDroughtGapSec, last.elapsedSec - lastProgressSec);
  }

  return {
    durationSec: Number((last.elapsedSec - first.elapsedSec).toFixed(2)),
    totalNodes,
    finalUnlocked: last.unlockedNodes,
    finalRatePerSec: Number(last.ratePerSec.toFixed(4)),
    finalCurrency: Number(last.currency.toFixed(4)),
    firstUnlockSec,
    fullClearSec,
    maxUnlockSharePerMin,
    maxDroughtGapSec: Number(maxDroughtGapSec.toFixed(2)),
  };
}

function interpolateMetricAt(samples: readonly IncrementalSample[], targetSec: number): IncrementalSample | null {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a.elapsedSec - b.elapsedSec);
  let best = sorted[0]!;
  for (const s of sorted) {
    if (s.elapsedSec <= targetSec) best = s;
    else break;
  }
  return best;
}

export function analyzeIncrementalPacing(
  input: IncrementalPacingInput,
  options: IncrementalPacingOptions = {},
): IncrementalPacingReport {
  const minFullClearActiveSec = options.minFullClearActiveSec ?? 1800;
  const minFullClearIdleSec = options.minFullClearIdleSec ?? 3600;
  const maxUnlockSharePerMin = options.maxUnlockSharePerMin ?? 0.45;
  const maxFirstUnlockSec = options.maxFirstUnlockSec ?? 180;
  const maxDroughtGapSec = options.maxDroughtGapSec ?? 1200;
  const minActiveLeverage = options.minActiveLeverage ?? 1.35;
  const maxActiveLeverage = options.maxActiveLeverage ?? 25;

  const idle = summarizeTrack(input.idle);
  const active = input.active && input.active.length > 0 ? summarizeTrack(input.active) : null;
  const findings: IncrementalPacingFinding[] = [];

  if (idle.durationSec > 0 && idle.finalRatePerSec <= 0 && idle.finalUnlocked <= (input.idle[0]?.unlockedNodes ?? 0)) {
    findings.push({
      code: 'BROKEN_IDLE_BASE',
      track: 'idle',
      message: 'Pure idle loop produced zero income rate and zero unlocks over the simulated window.',
    });
  }

  if (idle.fullClearSec !== null && idle.fullClearSec < minFullClearIdleSec) {
    findings.push({
      code: 'RUNAWAY_INFLATION',
      track: 'idle',
      message: `Pure idle cleared 100% of nodes in ${idle.fullClearSec}s (< ${minFullClearIdleSec}s target); cost curve is too flat or multipliers stack too aggressively.`,
    });
  }
  if (idle.maxUnlockSharePerMin > maxUnlockSharePerMin && idle.totalNodes >= 4) {
    findings.push({
      code: 'UNLOCK_BURST_COLLAPSE',
      track: 'idle',
      message: `Pure idle unlocked ${(idle.maxUnlockSharePerMin * 100).toFixed(1)}% of all nodes within 60s (max ${(maxUnlockSharePerMin * 100).toFixed(1)}%).`,
    });
  }
  if (idle.durationSec >= maxFirstUnlockSec && idle.firstUnlockSec === null) {
    findings.push({
      code: 'EARLY_STALL',
      track: 'idle',
      message: `Pure idle saw zero unlocks in the first ${maxFirstUnlockSec}s.`,
    });
  }
  if (idle.maxDroughtGapSec > maxDroughtGapSec) {
    findings.push({
      code: 'MIDGAME_DROUGHT',
      track: 'idle',
      message: `Pure idle experienced a ${idle.maxDroughtGapSec}s drought with no unlocks (> ${maxDroughtGapSec}s).`,
    });
  }

  if (active) {
    if (active.fullClearSec !== null && active.fullClearSec < minFullClearActiveSec) {
      findings.push({
        code: 'RUNAWAY_INFLATION',
        track: 'active',
        message: `Active play cleared 100% of nodes in ${active.fullClearSec}s (< ${minFullClearActiveSec}s target); tighten cost exponents or decouple multiplicative stacking.`,
      });
    }
    if (active.maxUnlockSharePerMin > maxUnlockSharePerMin && active.totalNodes >= 4) {
      findings.push({
        code: 'UNLOCK_BURST_COLLAPSE',
        track: 'active',
        message: `Active play unlocked ${(active.maxUnlockSharePerMin * 100).toFixed(1)}% of all nodes within 60s (max ${(maxUnlockSharePerMin * 100).toFixed(1)}%).`,
      });
    }
    if (active.durationSec >= maxFirstUnlockSec && active.firstUnlockSec === null) {
      findings.push({
        code: 'EARLY_STALL',
        track: 'active',
        message: `Active play saw zero unlocks in the first ${maxFirstUnlockSec}s.`,
      });
    }
  }

  let activeLeverageRatio: number | null = null;
  if (active && input.idle.length > 0 && input.active && input.active.length > 0) {
    const commonHorizon = Math.min(
      input.idle[input.idle.length - 1]!.elapsedSec,
      input.active[input.active.length - 1]!.elapsedSec,
    );
    const iSnap = interpolateMetricAt(input.idle, commonHorizon);
    const aSnap = interpolateMetricAt(input.active, commonHorizon);
    if (iSnap && aSnap) {
      const idleScore = Math.max(0, iSnap.currency) + Math.max(0, iSnap.ratePerSec) * 60;
      const activeScore = Math.max(0, aSnap.currency) + Math.max(0, aSnap.ratePerSec) * 60;
      if (idleScore > 0) {
        activeLeverageRatio = Number((activeScore / idleScore).toFixed(3));
        if (activeLeverageRatio < minActiveLeverage) {
          findings.push({
            code: 'WEAK_ACTIVE_LEVERAGE',
            track: 'comparison',
            message: `Active play leverage is only ${activeLeverageRatio}x vs pure idle (< ${minActiveLeverage}x); manual actions lack meaningful payoff.`,
          });
        } else if (activeLeverageRatio > maxActiveLeverage) {
          findings.push({
            code: 'IDLE_OBSOLETE',
            track: 'comparison',
            message: `Active play leverage reached ${activeLeverageRatio}x vs pure idle (> ${maxActiveLeverage}x); pure idle progression is effectively negligible.`,
          });
        }
      }
    }
  }

  return {
    ok: findings.length === 0,
    idle,
    active,
    activeLeverageRatio,
    findings,
  };
}
