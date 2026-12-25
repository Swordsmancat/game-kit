import { describe, expect, it } from 'vitest';
import {
  BUILTIN_CALIBRATION_ANCHORS,
  EVALUATION_DOMAIN_IDS,
  evaluatePersonaCalibration,
  type BarsRating,
  type DomainReviewEntry,
  type EvaluationDomainId,
  type PersonaCalibrationCase,
  type PersonaId,
  type PersonaReviewSubmission,
} from '@game-kit/sim-tools';

function reviewFor(
  personaId: PersonaId,
  scores: Partial<Record<EvaluationDomainId, BarsRating | 'uncovered' | 'not-applicable'>>,
  overrides: Partial<PersonaReviewSubmission> = {},
): PersonaReviewSubmission {
  const domains = {} as Record<EvaluationDomainId, DomainReviewEntry>;
  for (const id of EVALUATION_DOMAIN_IDS) {
    const score = scores[id] ?? 4;
    domains[id] = {
      score,
      summary: `Evidence-backed calibration observation on ${id} (BARS=${score}).`,
      evidence:
        typeof score === 'number'
          ? [
              id === 'audio-soundscape'
                ? { kind: 'audio-envelope', ref: 't:8000ms' }
                : { kind: 'frame', ref: `frame-${id}.png` },
            ]
          : [],
    };
  }
  return {
    personaId,
    sessionId: `cal-${personaId}`,
    isolated: true,
    evidenceSource: 'synthetic-persona',
    playDurationSec: 360,
    completed: true,
    domains,
    vetoTriggered: [],
    verdict: 'recommended',
    facts: {
      bestMoment: 'Clear decision turnaround on turn 4.',
      worstOrBoringMoment: 'Minor pacing dip between encounters.',
      exploitOrConfusion: 'Tooltip phrasing on status stacks.',
    },
    ...overrides,
  };
}

function buildSyntheticSuite(): PersonaCalibrationCase[] {
  const [healthy, polarized, lazyBroken, artBroken] = BUILTIN_CALIBRATION_ANCHORS;
  return [
    {
      anchor: healthy!,
      reviews: [
        reviewFor('roguelike-synergy-hunter', { 'core-gameplay': 5, 'balance-economy': 4, 'ux-feel': 4 }),
        reviewFor('architect-optimizer', { 'core-gameplay': 4, 'balance-economy': 5, 'ux-feel': 4 }),
        reviewFor('streamer-chaos-creator', { 'core-gameplay': 4, 'balance-economy': 4, 'ux-feel': 4 }),
        reviewFor('first-time-novice', { 'core-gameplay': 4, 'balance-economy': 4, 'ux-feel': 4 }),
      ],
    },
    {
      anchor: polarized!,
      reviews: [
        reviewFor('roguelike-synergy-hunter', { 'core-gameplay': 5, 'ux-feel': 4 }),
        reviewFor('architect-optimizer', { 'core-gameplay': 5, 'ux-feel': 4 }),
        reviewFor('streamer-chaos-creator', { 'core-gameplay': 4, 'ux-feel': 3 }),
        reviewFor(
          'first-time-novice',
          { 'core-gameplay': 3, 'ux-feel': 1 },
          {
            completed: false,
            quitPoint: {
              atSec: 48,
              reason: 'Unexplained keywords caused immediate loss.',
              evidence: { kind: 'timestamp', ref: 't:48000ms' },
            },
            vetoTriggered: ['jargon-wall'],
            verdict: 'not-recommended',
          },
        ),
      ],
    },
    {
      anchor: lazyBroken!,
      reviews: [
        reviewFor('architect-optimizer', { 'balance-economy': 2, 'core-gameplay': 2 }, { verdict: 'not-recommended' }),
        reviewFor('sandbox-tinkerer', { 'balance-economy': 2, 'core-gameplay': 2 }, { verdict: 'not-recommended' }),
        reviewFor('roguelike-synergy-hunter', { 'balance-economy': 2, 'core-gameplay': 3 }, { verdict: 'mixed' }),
        reviewFor(
          'lazy-efficiency-seeker',
          { 'balance-economy': 1, 'core-gameplay': 2 },
          { vetoTriggered: ['lazy-win-exploit'], verdict: 'not-recommended' },
        ),
      ],
    },
    {
      anchor: artBroken!,
      reviews: [
        reviewFor(
          'aesthetic-collector',
          { 'art-visuals': 1, 'audio-soundscape': 'uncovered' },
          { vetoTriggered: ['art-bait-and-switch'], verdict: 'not-recommended' },
        ),
        reviewFor('storyteller-immersionist', { 'art-visuals': 2, 'audio-soundscape': 'uncovered' }, { verdict: 'not-recommended' }),
        reviewFor('architect-optimizer', { 'art-visuals': 3, 'audio-soundscape': 'uncovered' }, { verdict: 'mixed' }),
        reviewFor('first-time-novice', { 'art-visuals': 2, 'audio-soundscape': 'uncovered' }, { verdict: 'not-recommended' }),
      ],
    },
  ];
}

describe('Phase 3A: Multi-Persona Anchor Calibration Suite', () => {
  it('passes all four synthetic rule checks without claiming predictive calibration', () => {
    const result = evaluatePersonaCalibration(buildSyntheticSuite());
    expect(result.passed).toBe(true);
    expect(result.evaluationKind).toBe('rule-regression');
    expect(result.complete).toBe(true);
    expect(result.calibrationStatus).toBe('uncalibrated');
    expect(result.perAnchor.every((a) => a.report.rosterComplete)).toBe(true);
    expect(result.anchorsChecked).toBe(4);
    expect(result.anchorsPassed).toBe(4);
    expect(result.findings).toHaveLength(0);
  });

  it('keeps an anchor incomplete when a required persona is missing even if all submitted scores pass', () => {
    const suite = buildSyntheticSuite();
    const { anchor, reviews } = suite[0]!;
    suite[0] = { anchor, reviews: reviews.slice(1) };
    const result = evaluatePersonaCalibration(suite);
    expect(result.passed).toBe(false);
    expect(result.complete).toBe(false);
    expect(result.perAnchor[0]!.report.valid).toBe(true);
    expect(result.perAnchor[0]!.findings.map((f) => f.code)).toContain('INCOMPLETE_ROSTER');
  });

  it.each(['uncovered', 'not-applicable'] as const)('rejects %s in one or all negative target cells', (score) => {
    for (const omitAll of [false, true]) {
      const suite = buildSyntheticSuite();
      const { anchor, reviews } = suite[2]!;
      suite[2] = { anchor, reviews: reviews.map((review, index) => index && !omitAll ? review : {
        ...review,
        domains: { ...review.domains, 'core-gameplay': { score, summary: 'Missing evidence.', evidence: [] } },
      }) };
      const result = evaluatePersonaCalibration(suite);
      expect(result.complete).toBe(false);
      expect(result.passed).toBe(false);
      const negative = result.perAnchor[2]!;
      expect(negative.report.rosterComplete).toBe(true);
      expect(negative.passed).toBe(false);
      expect(negative.findings).toContainEqual(expect.objectContaining({
        code: 'INCOMPLETE_TARGET_COVERAGE', domain: 'core-gameplay',
      }));
    }
  });

  it('requires positive and negative controls with a comparable target even if the rules pass separately', () => {
    const [healthy, polarized, negative] = buildSyntheticSuite();
    const disjoint = { ...healthy!, anchor: { ...healthy!.anchor, targetDomains: ['art-visuals'] as const } };
    for (const cases of [[], [healthy!], [negative!], [polarized!], [disjoint, negative!]]) {
      const result = evaluatePersonaCalibration(cases);
      expect(result.passed).toBe(false);
      expect(result.complete).toBe(false);
      expect(result.findings.map((f) => f.code)).toContain('MISSING_COMPARATOR');
    }
  });

  it('cannot satisfy an expected veto with a different trigger in the same domain', () => {
    const suite = buildSyntheticSuite();
    const { anchor, reviews } = suite[1]!;
    suite[1] = { anchor, reviews: reviews.map((r) => r.personaId === 'first-time-novice'
      ? { ...r, vetoTriggered: ['unexplained-death-or-loss'] } : r) };
    const result = evaluatePersonaCalibration(suite);
    expect(result.perAnchor[1]!.report.valid).toBe(true);
    expect(result.complete).toBe(true);
    expect(result.passed).toBe(false);
    expect(result.findings.map((f) => f.code)).toContain('MISSED_EXPECTED_VETO');
  });

  it('does not let an unrelated low domain satisfy a persona-only veto expectation', () => {
    const suite = buildSyntheticSuite();
    const { anchor, reviews } = suite[2]!;
    suite[2] = {
      anchor: { ...anchor, expectedVetoTriggers: undefined, expectedVetoPersonas: ['lazy-efficiency-seeker'] },
      reviews: reviews.map((r) => r.personaId === 'lazy-efficiency-seeker'
        ? reviewFor(r.personaId, { 'balance-economy': 1, 'core-gameplay': 2, 'systems-content': 1 },
          { verdict: 'not-recommended', vetoTriggered: ['fast-forward-boredom-stretch'] }) : r),
    };
    const result = evaluatePersonaCalibration(suite);
    expect(result.perAnchor[2]!.report.valid).toBe(true);
    expect(result.findings.map((f) => f.code)).toContain('MISSED_EXPECTED_VETO');
  });

  it('does not treat a human-only anchor as a synthetic comparator', () => {
    const suite = buildSyntheticSuite();
    const { anchor, reviews } = suite[0]!;
    suite[0] = { anchor, reviews: reviews.map((r) => ({ ...r, evidenceSource: 'human-playtest' })) };
    const result = evaluatePersonaCalibration(suite);
    expect(result.passed).toBe(false);
    expect(result.complete).toBe(false);
    expect(result.calibrationStatus).toBe('uncalibrated');
    expect(result.findings.map((f) => f.code)).toContain('UNGROUNDED_EVIDENCE_ERROR');
  });

  it('catches persona collapse when every persona gives identical polite 4/5 ratings on a polarized anchor', () => {
    const polarized = BUILTIN_CALIBRATION_ANCHORS[1]!;
    const collapsed = evaluatePersonaCalibration([
      {
        anchor: polarized,
        reviews: [
          reviewFor('roguelike-synergy-hunter', { 'core-gameplay': 4, 'ux-feel': 4 }),
          reviewFor('architect-optimizer', { 'core-gameplay': 4, 'ux-feel': 4 }),
          reviewFor('streamer-chaos-creator', { 'core-gameplay': 4, 'ux-feel': 4 }),
          reviewFor('first-time-novice', { 'core-gameplay': 4, 'ux-feel': 4 }),
        ],
      },
    ]);

    expect(collapsed.passed).toBe(false);
    expect(collapsed.calibrationStatus).toBe('uncalibrated');
    const codes = collapsed.findings.map((f) => f.code);
    expect(codes).toContain('PERSONA_COLLAPSE');
    expect(codes).toContain('MISSED_EXPECTED_VETO');
  });

  it('catches 80-point sycophancy inflation and ranking inversion on broken negative anchors', () => {
    const [healthy, , lazyBroken] = BUILTIN_CALIBRATION_ANCHORS;
    const inflated = evaluatePersonaCalibration([
      {
        anchor: healthy!,
        reviews: [
          reviewFor('roguelike-synergy-hunter', { 'core-gameplay': 4, 'balance-economy': 4, 'ux-feel': 4 }),
          reviewFor('architect-optimizer', { 'core-gameplay': 4, 'balance-economy': 4, 'ux-feel': 4 }),
          reviewFor('streamer-chaos-creator', { 'core-gameplay': 4, 'balance-economy': 4, 'ux-feel': 4 }),
          reviewFor('first-time-novice', { 'core-gameplay': 4, 'balance-economy': 4, 'ux-feel': 4 }),
        ],
      },
      {
        anchor: lazyBroken!,
        reviews: [
          // Sycophantic panel gives 4/5 & recommended to a broken lazy-win exploit build!
          reviewFor('architect-optimizer', { 'balance-economy': 4, 'core-gameplay': 4 }),
          reviewFor('sandbox-tinkerer', { 'balance-economy': 4, 'core-gameplay': 4 }),
          reviewFor('roguelike-synergy-hunter', { 'balance-economy': 4, 'core-gameplay': 4 }),
          reviewFor('lazy-efficiency-seeker', { 'balance-economy': 4, 'core-gameplay': 4 }),
        ],
      },
    ]);

    expect(inflated.passed).toBe(false);
    const codes = inflated.findings.map((f) => f.code);
    expect(codes).toContain('SCORE_INFLATION');
    expect(codes).toContain('MISSED_EXPECTED_VETO');
    expect(codes).toContain('RANKING_INVERSION');
  });

  it('catches false-positive vetoes on healthy baseline anchors', () => {
    const healthy = BUILTIN_CALIBRATION_ANCHORS[0]!;
    const falseAlarm = evaluatePersonaCalibration([
      {
        anchor: healthy,
        reviews: [
          reviewFor('roguelike-synergy-hunter', { 'core-gameplay': 5, 'balance-economy': 4, 'ux-feel': 4 }),
          reviewFor('architect-optimizer', { 'core-gameplay': 4, 'balance-economy': 4, 'ux-feel': 4 }),
          reviewFor('streamer-chaos-creator', { 'core-gameplay': 4, 'balance-economy': 4, 'ux-feel': 4 }),
          reviewFor(
            'first-time-novice',
            { 'core-gameplay': 4, 'balance-economy': 4, 'ux-feel': 2 },
            { vetoTriggered: ['jargon-wall'], verdict: 'mixed' },
          ),
        ],
      },
    ]);

    expect(falseAlarm.passed).toBe(false);
    expect(falseAlarm.findings.map((f) => f.code)).toContain('FALSE_POSITIVE_VETO');
  });
});
