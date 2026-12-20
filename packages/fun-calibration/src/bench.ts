/**
 * Runs the real `audit` command on every calibration game × variant and hands the gate statuses
 * to the pure judge. Uses the same entry point as `game-kit audit`, so the bench measures what
 * games built on game-kit actually get.
 */
import { runAuditCommand } from '@game-kit/game-cli/audit';
import { createSessionManager, type GameAdapter } from '@game-kit/plugin-dev-console/pure';

import { judgeCalibration, type CalibrationCell, type CalibrationJudgment, type GateStatus } from './judge';
import { createCalibrationAdapters } from './registry';
import { CALIBRATION_VARIANTS, type AuditGateId, type CalibrationVariant } from './variants';

export const DEFAULT_CALIBRATION_SEEDS: readonly number[] = Array.from({ length: 16 }, (_, i) => 1009 + i * 7919);
export const DEFAULT_CALIBRATION_MAX_STEPS = 240;

export interface CalibrationOptions {
  readonly games?: readonly string[];
  readonly variants?: readonly CalibrationVariant[];
  readonly seeds?: readonly number[];
  readonly maxStepsPerRun?: number;
  /** Override the adapter set (tests); defaults to the registered calibration games. */
  readonly adapters?: readonly GameAdapter[];
  /** Audit's search-player budget (rollout steps per run); defaults to audit's own default. */
  readonly searchBudget?: number;
}

export interface CalibrationReport extends CalibrationJudgment {
  readonly seeds: readonly number[];
  readonly maxStepsPerRun: number;
  readonly cells: readonly CalibrationCell[];
}

/** The slice of audit's `data` the bench reads. */
interface AuditData {
  readonly gateStatuses?: Partial<Record<AuditGateId, GateStatus>>;
  readonly gates?: {
    readonly actionEntropy?: { readonly shannonEntropy: number | null; readonly topAction: string | null; readonly topActionShare: number | null };
    readonly dominantOption?: {
      readonly policy?: string;
      readonly families?: readonly {
        readonly family: string;
        readonly topOption: string | null;
        readonly availability: number | null;
        readonly pickRate: number | null;
      }[];
    };
    readonly skillGap?: { readonly relativeGap: number | null } | null;
    readonly tension?: {
      readonly closeCallRatio: number | null;
      readonly meanReversalsPerRun: number | null;
      readonly byPolicy?: Readonly<Record<string, { readonly closeCallRatio: number | null }>>;
    };
    readonly synergy?: { readonly triggeredRatio: number | null } | null;
    readonly agency?: { readonly effect: number | null; readonly policyMeans: Readonly<Record<string, number>> };
    readonly challenge?: { readonly winRates: Readonly<Record<string, number>> } | null;
  };
  readonly advisoryDiagnostics?: {
    readonly firstSynergyTiming?: { readonly triggeredRatio: number | null } | null;
    readonly burstConcentration?: { readonly meanTop10Share: number | null } | null;
    readonly droughtTail?: { readonly p95MaxStreak: number | null } | null;
  };
}

function evidenceOf(data: AuditData): Record<string, number | string | null> {
  const g = data.gates;
  const a = data.advisoryDiagnostics;
  const evidence: Record<string, number | string | null> = {
    skillGapRel: g?.skillGap?.relativeGap ?? null,
    entropyBits: g?.actionEntropy?.shannonEntropy ?? null,
    topAction: g?.actionEntropy?.topAction ?? null,
    topShare: g?.actionEntropy?.topActionShare ?? null,
    agencyEffect: g?.agency?.effect ?? null,
    choicePolicy: g?.dominantOption?.policy ?? null,
    choices: g?.dominantOption?.families
      ?.map((f) => (f.topOption === null ? `${f.family}→—` : `${f.family}→${f.topOption} ${f.pickRate!.toFixed(2)}@${f.availability!.toFixed(2)}`))
      .join('; ') ?? null,
    closeCalls: g?.tension?.closeCallRatio ?? null,
    reversals: g?.tension?.meanReversalsPerRun ?? null,
    synergyBest: g?.synergy?.triggeredRatio ?? null,
    burstTop10: a?.burstConcentration?.meanTop10Share ?? null,
    droughtP95: a?.droughtTail?.p95MaxStreak ?? null,
  };
  for (const [policy, rate] of Object.entries(g?.challenge?.winRates ?? {})) {
    evidence[`win:${policy}`] = rate;
  }
  for (const [policy, t] of Object.entries(g?.tension?.byPolicy ?? {})) {
    evidence[`close:${policy}`] = t.closeCallRatio;
  }
  return evidence;
}

export function runCalibration(options: CalibrationOptions = {}): CalibrationReport {
  const seeds = options.seeds ?? DEFAULT_CALIBRATION_SEEDS;
  const maxStepsPerRun = options.maxStepsPerRun ?? DEFAULT_CALIBRATION_MAX_STEPS;
  const variants = options.variants ?? CALIBRATION_VARIANTS;
  const adapters = (options.adapters ?? createCalibrationAdapters()).filter(
    (adapter) => !options.games || options.games.includes(adapter.id),
  );

  const manager = createSessionManager();
  for (const adapter of adapters) manager.registerAdapter(adapter);

  const cells: CalibrationCell[] = [];
  for (const adapter of adapters) {
    for (const variant of variants) {
      const res = runAuditCommand(
        manager,
        {
          experiment: {
            game: adapter.id,
            base: { variant },
            policies: adapter.policies.map((p) => p.id),
            metrics: adapter.metrics.map((m) => m.id),
            seeds,
            maxStepsPerRun,
          },
          searchBudget: options.searchBudget,
        },
        `calibrate:${adapter.id}:${variant}`,
      );
      const data = (res.data ?? null) as AuditData | null;
      cells.push({
        game: adapter.id,
        variant,
        gates: data?.gateStatuses ?? null,
        evidence: data ? evidenceOf(data) : {},
        error: data?.gateStatuses ? null : (res.error?.message ?? 'audit returned no gate statuses'),
      });
    }
  }

  return { seeds, maxStepsPerRun, cells, ...judgeCalibration(cells) };
}
