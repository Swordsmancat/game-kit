/**
 * Calibration variant contract. Every calibration game ships its original core plus five
 * deliberately broken rule variants; each variant violates one design criterion from
 * `.agents/skills/game-design/references/player-psychology.md` §5. The flaw lives in the
 * rules, never in the bots, so the bench measures whether `audit` notices it.
 * ZERO DOM / ZERO Node I/O.
 */
import type { ParameterDefinition, ParameterValue } from '@game-kit/plugin-tuning/pure';

export const CALIBRATION_VARIANTS = ['original', 'luck', 'dominant', 'trivial', 'hopeless', 'flat'] as const;
export type CalibrationVariant = (typeof CALIBRATION_VARIANTS)[number];
export type BrokenVariant = Exclude<CalibrationVariant, 'original'>;

export interface VariantFlaw {
  /** Short label used in reports. */
  readonly label: string;
  /** Violated criterion, quoted from player-psychology.md §5. */
  readonly criterion: string;
  /** Principle ids under `library/principles/`. */
  readonly principles: readonly string[];
  /** The rule change every calibration game must implement for this variant. */
  readonly rule: string;
  /** Audit gates that player-psychology.md §5 names as the observable signal for the criterion. */
  readonly signals: readonly AuditGateId[];
}

/** Gate ids reported in `audit` → `data.gateStatuses`. */
export type AuditGateId =
  | 'validation'
  | 'invalidStates'
  | 'constraints'
  | 'actionEntropy'
  | 'dominantOption'
  | 'skillGap'
  | 'tension'
  | 'agency'
  | 'challenge'
  | 'synergy'
  | 'expertPlay';

export const VARIANT_FLAWS: Readonly<Record<BrokenVariant, VariantFlaw>> = {
  luck: {
    label: '运气定胜负',
    criterion: '失败可归因',
    principles: ['productive-failure', 'meaningful-choice'],
    rule: 'Decisions stay legal and visible, but random rolls unrelated to them swamp their effect on the result.',
    signals: ['agency', 'skillGap', 'tension'],
  },
  dominant: {
    label: '一招通吃',
    criterion: '每个选择都有分量',
    principles: ['meaningful-choice'],
    rule: 'One option is strictly better than every alternative in every situation and is (almost) always available.',
    signals: ['dominantOption', 'actionEntropy'],
  },
  trivial: {
    label: '不会输',
    criterion: '结果未定到最后',
    principles: ['outcome-uncertainty', 'flow'],
    rule: 'Challenge scaled down until even random play nearly always wins; decision space unchanged.',
    signals: ['challenge', 'tension'],
  },
  hopeless: {
    label: '赢不了',
    criterion: '失败可归因，难度经试玩校准',
    principles: ['productive-failure', 'flow'],
    rule: 'Challenge scaled up until even the strongest bot almost never wins; decision space unchanged.',
    signals: ['challenge', 'tension', 'skillGap'],
  },
  flat: {
    label: '没有组合',
    criterion: '一直有东西可学',
    principles: ['mastery-learning', 'emergent-depth'],
    rule: 'Rule interactions removed: every option contributes additively and independently; average power retuned to match.',
    signals: ['synergy', 'skillGap'],
  },
};

export const VARIANT_PARAMETER: ParameterDefinition<string> = {
  id: 'variant',
  description: 'Calibration rule variant: original core or one deliberately broken version.',
  type: 'enum',
  enumValues: CALIBRATION_VARIANTS,
  defaultValue: 'original',
  defaultSource: '@game-kit/fun-calibration variant contract',
  group: 'calibration',
  boundary: 'nextRun',
};

export function readVariant(params: Readonly<Record<string, ParameterValue>>): CalibrationVariant {
  const value = params.variant ?? 'original';
  if (!(CALIBRATION_VARIANTS as readonly ParameterValue[]).includes(value)) {
    throw new RangeError(`Unknown calibration variant "${String(value)}"`);
  }
  return value as CalibrationVariant;
}
