/**
 * Pure calibration judgment: given audit gate statuses per game × variant, decide which broken
 * variants audit actually told apart from their original, and which originals it falsely flagged.
 * ZERO DOM / ZERO Node I/O.
 */
import {
  CALIBRATION_VARIANTS,
  VARIANT_FLAWS,
  type AuditGateId,
  type BrokenVariant,
  type CalibrationVariant,
} from './variants';

export type GateStatus = 'pass' | 'warn' | 'fail' | 'uncovered';

export interface CalibrationCell {
  readonly game: string;
  readonly variant: CalibrationVariant;
  /** `null` when audit could not run for this cell (error recorded). */
  readonly gates: Readonly<Partial<Record<AuditGateId, GateStatus>>> | null;
  readonly evidence: Readonly<Record<string, number | string | null>>;
  readonly error: string | null;
}

export interface VariantVerdict {
  readonly game: string;
  readonly variant: BrokenVariant;
  /** Gates that flag this variant while passing on the game's original. */
  readonly separatingGates: readonly AuditGateId[];
  /** Separating gates that are also the criterion's documented signal. */
  readonly criterionGates: readonly AuditGateId[];
  readonly caught: boolean;
  readonly caughtByCriterion: boolean;
}

export interface FalseAlarm {
  readonly game: string;
  readonly gate: AuditGateId;
  readonly status: GateStatus;
}

export interface CalibrationJudgment {
  readonly verdicts: readonly VariantVerdict[];
  readonly falseAlarms: readonly FalseAlarm[];
  readonly totals: {
    readonly games: number;
    readonly broken: number;
    readonly caught: number;
    readonly caughtByCriterion: number;
    readonly cleanOriginals: number;
  };
}

const flagged = (status: GateStatus | undefined): boolean => status === 'warn' || status === 'fail';

export function judgeCalibration(cells: readonly CalibrationCell[]): CalibrationJudgment {
  const byGame = new Map<string, Map<CalibrationVariant, CalibrationCell>>();
  for (const cell of cells) {
    let variants = byGame.get(cell.game);
    if (!variants) byGame.set(cell.game, (variants = new Map()));
    variants.set(cell.variant, cell);
  }

  const verdicts: VariantVerdict[] = [];
  const falseAlarms: FalseAlarm[] = [];
  let cleanOriginals = 0;
  for (const [game, variants] of byGame) {
    const original = variants.get('original')?.gates ?? null;
    if (original) {
      const alarms = (Object.entries(original) as [AuditGateId, GateStatus][]).filter(([, s]) => flagged(s));
      for (const [gate, status] of alarms) falseAlarms.push({ game, gate, status });
      if (alarms.length === 0) cleanOriginals += 1;
    }
    for (const variant of CALIBRATION_VARIANTS) {
      if (variant === 'original') continue;
      const gates = variants.get(variant)?.gates ?? null;
      const separatingGates =
        original && gates
          ? (Object.keys(gates) as AuditGateId[]).filter((g) => flagged(gates[g]) && original[g] === 'pass')
          : [];
      const criterionGates = separatingGates.filter((g) => VARIANT_FLAWS[variant].signals.includes(g));
      verdicts.push({
        game,
        variant,
        separatingGates,
        criterionGates,
        caught: separatingGates.length > 0,
        caughtByCriterion: criterionGates.length > 0,
      });
    }
  }

  return {
    verdicts,
    falseAlarms,
    totals: {
      games: byGame.size,
      broken: verdicts.length,
      caught: verdicts.filter((v) => v.caught).length,
      caughtByCriterion: verdicts.filter((v) => v.caughtByCriterion).length,
      cleanOriginals,
    },
  };
}
