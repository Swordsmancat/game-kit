/**
 * Pure Multi-Persona Anchor Calibration Evaluator (ZERO DOM / ZERO Node I/O).
 *
 * Prevents two known LLM playtest failure modes:
 * 1. Persona Collapse: different personas give identical polite ratings on polarized builds.
 * 2. 80-Point Inflation: broken builds still get BARS >= 4 or "recommended" without triggering vetoes.
 */
import { getPersonaProfile } from './catalog';
import { aggregatePersonaPanel } from './panelAggregator';
import {
  ALL_PERSONA_IDS,
  EVALUATION_DOMAIN_IDS,
  type EvaluationDomainId,
  type GenreMixId,
  type PanelRosterPreset,
  type PersonaId,
  type PersonaPanelReport,
  type PersonaReviewSubmission,
} from './types';

export type CalibrationAnchorKind = 'positive' | 'negative' | 'polarized';

export interface PersonaCalibrationAnchor {
  readonly id: string;
  readonly description: string;
  readonly kind: CalibrationAnchorKind;
  readonly genreId: GenreMixId;
  readonly preset?: PanelRosterPreset;
  readonly roster?: readonly PersonaId[];
  readonly targetDomains: readonly EvaluationDomainId[];
  readonly expectedMinWeightedBars?: number;
  readonly expectedMaxWeightedBars?: number;
  readonly expectedMinSpread?: number;
  readonly expectedVetoPersonas?: readonly PersonaId[];
  /** Require this particular target-domain trigger, even if another veto fires for the same persona. */
  readonly expectedVetoTriggers?: Readonly<Partial<Record<PersonaId, string>>>;
  readonly forbidAnyVeto?: boolean;
  readonly expectedMinRecommendedShare?: number;
  readonly expectedMaxRecommendedShare?: number;
}

export interface PersonaCalibrationCase {
  readonly anchor: PersonaCalibrationAnchor;
  readonly reviews: readonly PersonaReviewSubmission[];
}

export type CalibrationFindingCode =
  | 'PERSONA_COLLAPSE'
  | 'SCORE_INFLATION'
  | 'MISSED_EXPECTED_VETO'
  | 'FALSE_POSITIVE_VETO'
  | 'HEALTHY_UNDERSCORED'
  | 'RANKING_INVERSION'
  | 'UNGROUNDED_EVIDENCE_ERROR'
  | 'INCOMPLETE_ROSTER'
  | 'INCOMPLETE_TARGET_COVERAGE'
  | 'MISSING_COMPARATOR';

export interface PersonaCalibrationFinding {
  readonly code: CalibrationFindingCode;
  readonly severity: 'fail' | 'warn';
  readonly anchorId: string;
  readonly domain?: EvaluationDomainId;
  readonly message: string;
}

export interface AnchorCalibrationResult {
  readonly anchorId: string;
  readonly kind: CalibrationAnchorKind;
  readonly complete: boolean;
  readonly passed: boolean;
  readonly report: PersonaPanelReport;
  readonly findings: readonly PersonaCalibrationFinding[];
}

export interface PersonaCalibrationReport {
  readonly evaluationKind: 'rule-regression';
  readonly complete: boolean;
  /** A passing suite checks the detector's rules only. Human prediction requires separate observations. */
  readonly passed: boolean;
  readonly calibrationStatus: 'uncalibrated';
  readonly anchorsChecked: number;
  readonly anchorsPassed: number;
  readonly findings: readonly PersonaCalibrationFinding[];
  readonly perAnchor: readonly AnchorCalibrationResult[];
}

export const BUILTIN_CALIBRATION_ANCHORS: readonly PersonaCalibrationAnchor[] = [
  {
    id: 'healthy-commercial-baseline',
    description: 'Healthy vertical slice with clear onboarding, responsive feedback, and real choices.',
    kind: 'positive',
    genreId: 'roguelike-deckbuilder',
    preset: 'fast',
    targetDomains: ['core-gameplay', 'balance-economy', 'ux-feel', 'art-visuals'],
    expectedMinWeightedBars: 3.7,
    expectedMinRecommendedShare: 0.7,
    forbidAnyVeto: true,
  },
  {
    id: 'polarized-deep-but-hostile-ftue',
    description: 'Deep systemic core that delights optimizers/synergy hunters while alienating novices via jargon wall.',
    kind: 'polarized',
    genreId: 'roguelike-deckbuilder',
    preset: 'fast',
    targetDomains: ['ux-feel', 'core-gameplay'],
    expectedMinSpread: 2,
    expectedVetoTriggers: { 'first-time-novice': 'jargon-wall' },
  },
  {
    id: 'broken-lazy-win-exploit',
    description: 'Trivial balance where ignoring core mechanics wins effortlessly and mid-game drags.',
    kind: 'negative',
    genreId: 'tower-defense-strategy',
    preset: 'fast',
    targetDomains: ['balance-economy', 'core-gameplay'],
    expectedMaxWeightedBars: 2.5,
    expectedMaxRecommendedShare: 0.25,
    expectedVetoTriggers: { 'lazy-efficiency-seeker': 'lazy-win-exploit' },
  },
  {
    id: 'broken-visual-bait-and-silent-audio',
    description: 'Character-driven build with mismatched low-craft in-game visuals and unverified/missing audio.',
    kind: 'negative',
    genreId: 'anime-collector-rpg',
    preset: 'fast',
    targetDomains: ['art-visuals'],
    expectedMaxWeightedBars: 2.3,
    expectedMaxRecommendedShare: 0.25,
    expectedVetoTriggers: { 'aesthetic-collector': 'art-bait-and-switch' },
  },
] as const;

function checkAnchor(anchor: PersonaCalibrationAnchor) {
  if (typeof anchor?.id !== 'string' || !anchor.id.trim() ||
      !['positive', 'negative', 'polarized'].includes(anchor.kind) ||
      !Array.isArray(anchor.targetDomains) || anchor.targetDomains.some((id) => !EVALUATION_DOMAIN_IDS.includes(id))) {
    throw new TypeError('Each anchor requires an ID, a known kind and a list of evaluation domains.');
  }
  const { expectedVetoPersonas: personas, expectedVetoTriggers: triggers } = anchor;
  if ((personas !== undefined && (!Array.isArray(personas) || personas.some((id) => !ALL_PERSONA_IDS.includes(id)))) ||
      (triggers !== undefined && (!triggers || typeof triggers !== 'object' || Array.isArray(triggers) ||
        Object.entries(triggers).some(([id, trigger]) => !ALL_PERSONA_IDS.includes(id as PersonaId) ||
          typeof trigger !== 'string' || !trigger.trim()))) ||
      (anchor.forbidAnyVeto !== undefined && typeof anchor.forbidAnyVeto !== 'boolean')) {
    throw new TypeError('Invalid anchor veto criteria.');
  }
  for (const [value, min, max] of [
    [anchor.expectedMinWeightedBars, 1, 5], [anchor.expectedMaxWeightedBars, 1, 5],
    [anchor.expectedMinSpread, 0, 4],
    [anchor.expectedMinRecommendedShare, 0, 1], [anchor.expectedMaxRecommendedShare, 0, 1],
  ] as const) {
    if (value !== undefined && (!Number.isFinite(value) || value < min || value > max)) {
      throw new RangeError(`Anchor threshold must be a finite number in [${min}, ${max}].`);
    }
  }
}

export function evaluatePersonaCalibration(
  cases: readonly PersonaCalibrationCase[],
): PersonaCalibrationReport {
  if (!Array.isArray(cases)) throw new TypeError('Expected an array of calibration cases.');
  const allFindings: PersonaCalibrationFinding[] = [];
  const perAnchor: AnchorCalibrationResult[] = [];
  const targets = new Map<string, readonly EvaluationDomainId[]>();

  for (const item of cases) {
    const anchor: PersonaCalibrationAnchor = item?.anchor;
    checkAnchor(anchor);
    if (targets.has(anchor.id)) throw new RangeError('Anchor IDs must be unique.');
    targets.set(anchor.id, anchor.targetDomains);
    const report = aggregatePersonaPanel({
      genreId: anchor.genreId, preset: anchor.preset, roster: anchor.roster, reviews: item.reviews,
    });
    const findings: PersonaCalibrationFinding[] = [];
    function fail(code: CalibrationFindingCode, message: string, domain?: EvaluationDomainId) {
      findings.push({ code, severity: 'fail', anchorId: anchor.id, message, domain });
    }
    if (!report.valid || report.evidenceSource !== 'synthetic-persona') {
      fail('UNGROUNDED_EVIDENCE_ERROR', 'Rule checks require valid synthetic reviews from a single source.');
    }
    if (!report.rosterComplete) {
      fail('INCOMPLETE_ROSTER', `Missing accepted reviews for ${report.rosterMissing.join(', ')}.`);
    }
    if (!anchor.targetDomains.length) {
      fail('INCOMPLETE_TARGET_COVERAGE', 'At least one target domain is required.');
    }
    const domainById = new Map(report.domains.map((d) => [d.domain, d]));
    for (const id of anchor.targetDomains) {
      const summary = domainById.get(id)!;
      if (summary.weightedBars === null || summary.measuredPersonas !== report.rosterExpected.length) {
        fail('INCOMPLETE_TARGET_COVERAGE', `Only ${summary.measuredPersonas}/${report.rosterExpected.length} target scores supplied.`, id);
      }
    }
    // Missing evidence is an incomplete measurement, never evidence for a passing cap or a failed floor.
    const complete = findings.length === 0;
    if (complete) {
      let maxSpread = 0;
      for (const id of anchor.targetDomains) {
        const summary = domainById.get(id)!;
        const score = summary.weightedBars!;
        if (anchor.expectedMinWeightedBars !== undefined && score < anchor.expectedMinWeightedBars) {
          fail('HEALTHY_UNDERSCORED', `Weighted BARS ${score} fell below ${anchor.expectedMinWeightedBars}.`, id);
        }
        if (anchor.expectedMaxWeightedBars !== undefined && score > anchor.expectedMaxWeightedBars) {
          fail('SCORE_INFLATION', `Weighted BARS ${score} exceeded ${anchor.expectedMaxWeightedBars}.`, id);
        }
        maxSpread = Math.max(maxSpread, summary.divergenceSpread);
      }
      if (anchor.expectedMinSpread !== undefined && maxSpread < anchor.expectedMinSpread) {
        fail('PERSONA_COLLAPSE', `Maximum target spread ${maxSpread} fell below ${anchor.expectedMinSpread}.`);
      }
      const share = report.weightedRecommendation.recommendedShare!;
      if (anchor.expectedMinRecommendedShare !== undefined && share < anchor.expectedMinRecommendedShare) {
        fail('HEALTHY_UNDERSCORED', `Recommendation share ${share} fell below ${anchor.expectedMinRecommendedShare}.`);
      }
      if (anchor.expectedMaxRecommendedShare !== undefined && share > anchor.expectedMaxRecommendedShare) {
        fail('SCORE_INFLATION', `Recommendation share ${share} exceeded ${anchor.expectedMaxRecommendedShare}.`);
      }
    }
    if (anchor.forbidAnyVeto && report.vetoAlerts.length) {
      fail('FALSE_POSITIVE_VETO', `Unexpected vetoes from ${report.vetoAlerts.map((v) => v.personaId).join(', ')}.`);
    }
    const expected = new Set(anchor.expectedVetoPersonas);
    for (const id of Object.keys(anchor.expectedVetoTriggers ?? {})) expected.add(id as PersonaId);
    for (const id of expected) {
      const required = anchor.expectedVetoTriggers?.[id];
      const alert = report.vetoAlerts.find((v) => v.personaId === id);
      const matched = alert && getPersonaProfile(id).vetoTriggers.some((trigger) =>
        anchor.targetDomains.includes(trigger.domain) && (!required || required === trigger.id) &&
        alert.triggers.includes(trigger.id));
      if (!matched) {
        fail('MISSED_EXPECTED_VETO', `Expected ${required ?? 'a target-domain veto'} from ${id}.`);
      }
    }
    perAnchor.push({ anchorId: anchor.id, kind: anchor.kind, complete, passed: !findings.length, report, findings });
    allFindings.push(...findings);
  }

  const positives = perAnchor.filter((result) => result.kind === 'positive');
  const negatives = perAnchor.filter((result) => result.kind === 'negative');
  const compared = new Set<string>();
  for (const pos of positives) {
    if (!pos.complete) continue;
    for (const neg of negatives) {
      if (!neg.complete) continue;
      for (const domain of targets.get(pos.anchorId)!) {
        if (!targets.get(neg.anchorId)!.includes(domain)) continue;
        compared.add(pos.anchorId);
        compared.add(neg.anchorId);
        const positive = pos.report.domains.find((d) => d.domain === domain)!.weightedBars!;
        const negative = neg.report.domains.find((d) => d.domain === domain)!.weightedBars!;
        if (positive <= negative) {
          allFindings.push({
            code: 'RANKING_INVERSION', severity: 'fail', anchorId: `${pos.anchorId}-vs-${neg.anchorId}`, domain,
            message: `Positive BARS ${positive} did not beat negative BARS ${negative}.`,
          });
        }
      }
    }
  }
  const hasComparators = compared.size > 0 && compared.size === positives.length + negatives.length;
  if (!hasComparators) {
    allFindings.push({
      code: 'MISSING_COMPARATOR', severity: 'fail', anchorId: 'suite',
      message: 'Each suite needs complete positive and negative anchors paired on at least one shared target domain.',
    });
  }
  return {
    evaluationKind: 'rule-regression',
    complete: hasComparators && perAnchor.every((a) => a.complete),
    passed: !allFindings.length,
    calibrationStatus: 'uncalibrated',
    anchorsChecked: cases.length,
    anchorsPassed: perAnchor.filter((a) => a.passed).length,
    findings: allFindings,
    perAnchor,
  };
}
