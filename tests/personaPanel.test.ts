import { describe, expect, it } from 'vitest';
import { Rng } from '@game-kit/core';
import {
  ALL_PERSONA_IDS,
  BARS_SCALE_DEFINITIONS,
  BASE_PERSONA_IDS,
  EVALUATION_DOMAINS,
  EVALUATION_DOMAIN_IDS,
  GENRE_AUDIENCE_MIXES,
  GENRE_MIX_IDS,
  MULTIPLAYER_PERSONA_IDS,
  PERSONA_CATALOG,
  aggregatePersonaPanel,
  barsToDisplay10,
  createHumanizedPolicy,
  getEvaluationDomainSpec,
  getGenreAudienceMix,
  getPersonaProfile,
  listGenreAudienceMixes,
  listPersonaProfiles,
  mapPersonaToExecutionSpec,
  mapPersonaToHumanizedOptions,
  mapPersonaToPointerConstraints,
  mapPersonaToRedTeamBudget,
  selectPersonaPanelRoster,
  validatePersonaReview,
  type BarsRating,
  type DomainReviewEntry,
  type EvaluationDomainId,
  type PersonaId,
  type PersonaReviewSubmission,
} from '@game-kit/sim-tools';

function buildValidDomains(
  scoreMap: Partial<Record<EvaluationDomainId, BarsRating | 'uncovered' | 'not-applicable'>> = {},
): Record<EvaluationDomainId, DomainReviewEntry> {
  const out = {} as Record<EvaluationDomainId, DomainReviewEntry>;
  for (const domainId of EVALUATION_DOMAIN_IDS) {
    const score = scoreMap[domainId] ?? 4;
    out[domainId] = {
      score,
      summary:
        typeof score === 'number'
          ? `Observed concrete behavior for ${domainId} at BARS=${score}.`
          : `Marked ${score} for ${domainId}.`,
      evidence:
        typeof score === 'number'
          ? [
              domainId === 'audio-soundscape'
                ? { kind: 'audio-envelope', ref: 'audio:t=12400ms' }
                : { kind: 'frame', ref: `frame:${domainId}:0012` },
            ]
          : [],
    };
  }
  return out;
}

function buildSubmission(
  personaId: PersonaId,
  overrides: Partial<PersonaReviewSubmission> = {},
): PersonaReviewSubmission {
  return {
    personaId,
    sessionId: `session-${personaId}-01`,
    isolated: true,
    evidenceSource: 'synthetic-persona',
    playDurationSec: 420,
    completed: true,
    domains: buildValidDomains(),
    vetoTriggered: [],
    verdict: 'recommended',
    facts: {
      bestMoment: 'Synergy chain triggered cleanly at wave 4.',
      worstOrBoringMoment: 'Wave 2 transition had 12s idle downtime.',
      exploitOrConfusion: 'Tooltip for shield stack was easy to miss.',
    },
    ...overrides,
  };
}

describe('Persona Playtest Panel: Catalog & Genre Mix Invariants', () => {
  it('defines 8 MECE evaluation domains and 1-5 BARS scale definitions', () => {
    expect(EVALUATION_DOMAINS).toHaveLength(8);
    expect(EVALUATION_DOMAIN_IDS).toHaveLength(8);
    for (const id of EVALUATION_DOMAIN_IDS) {
      const spec = getEvaluationDomainSpec(id);
      expect(spec.label.length).toBeGreaterThan(0);
      expect(spec.zhLabel.length).toBeGreaterThan(0);
    }
    expect(Object.keys(BARS_SCALE_DEFINITIONS)).toEqual(['1', '2', '3', '4', '5']);
  });

  it('defines 14 single-player base personas + 2 multiplayer extensions with normalized weights', () => {
    expect(BASE_PERSONA_IDS).toHaveLength(14);
    expect(MULTIPLAYER_PERSONA_IDS).toHaveLength(2);
    expect(ALL_PERSONA_IDS).toHaveLength(16);
    expect(PERSONA_CATALOG).toHaveLength(16);

    expect(listPersonaProfiles()).toHaveLength(14);
    expect(listPersonaProfiles({ includeMultiplayer: true })).toHaveLength(16);

    // Ensure user-requested personas are explicitly present in the base catalog.
    expect(getPersonaProfile('aesthetic-collector').zhName).toContain('二次元');
    expect(getPersonaProfile('streamer-chaos-creator').zhName).toContain('主播');

    for (const persona of PERSONA_CATALOG) {
      const weights = EVALUATION_DOMAIN_IDS.map((d) => persona.domainWeights[d]);
      for (const w of weights) {
        expect(w).toBeGreaterThanOrEqual(0);
        expect(w).toBeLessThanOrEqual(1);
      }
      const sum = weights.reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1, 6);

      expect(persona.behavior.reactionDelayMs).toBeGreaterThan(0);
      expect(persona.behavior.mistakeRate).toBeGreaterThanOrEqual(0);
      expect(persona.behavior.mistakeRate).toBeLessThanOrEqual(1);
      expect(persona.behavior.minActionIntervalMs).toBeGreaterThan(0);
      expect(persona.behavior.maxPointerSpeedPxPerSec).toBeGreaterThan(0);
      expect(persona.vetoTriggers.length).toBeGreaterThanOrEqual(2);
      for (const trigger of persona.vetoTriggers) {
        expect(EVALUATION_DOMAIN_IDS).toContain(trigger.domain);
      }
    }
  });

  it('defines 15 genre/channel audience mixes with exact normalized weights and 3 tiers each', () => {
    expect(GENRE_MIX_IDS).toHaveLength(15);
    expect(GENRE_AUDIENCE_MIXES).toHaveLength(15);
    expect(listGenreAudienceMixes()).toHaveLength(15);

    for (const mix of GENRE_AUDIENCE_MIXES) {
      const seen = new Set<PersonaId>();
      let sum = 0;
      const tiers = new Set<string>();
      for (const slot of mix.slots) {
        expect(seen.has(slot.personaId)).toBe(false);
        seen.add(slot.personaId);
        // Verify personaId resolves in catalog.
        expect(getPersonaProfile(slot.personaId).id).toBe(slot.personaId);
        expect(slot.weight).toBeGreaterThan(0);
        sum += slot.weight;
        tiers.add(slot.tier);
      }
      expect(sum).toBeCloseTo(1, 6);
      expect(tiers).toEqual(new Set(['core', 'crossover', 'baseline-control']));
    }
  });

  it('selects stratified rosters for fast/standard/full presets and custom inclusions', () => {
    const fast = selectPersonaPanelRoster('roguelike-deckbuilder', { preset: 'fast' });
    expect(fast.entries).toHaveLength(4);
    expect(fast.entries.reduce((s, e) => s + e.normalizedWeight, 0)).toBeCloseTo(1, 6);
    expect(new Set(fast.entries.map((e) => e.tier))).toEqual(
      new Set(['core', 'crossover', 'baseline-control']),
    );

    const standard = selectPersonaPanelRoster('anime-collector-rpg', { preset: 'standard' });
    expect(standard.entries).toHaveLength(6);
    expect(standard.entries[0]!.persona.id).toBe('aesthetic-collector');

    const withExtra = selectPersonaPanelRoster('puzzle-deduction', {
      preset: 'fast',
      includePersonas: ['streamer-chaos-creator', 'aesthetic-collector'],
    });
    const ids = withExtra.entries.map((e) => e.persona.id);
    expect(ids).toContain('streamer-chaos-creator');
    expect(ids).toContain('aesthetic-collector');
    expect(withExtra.entries.reduce((s, e) => s + e.normalizedWeight, 0)).toBeCloseTo(1, 6);
  });
});

describe('Persona Behavior Mapper & sim-tools Integration', () => {
  it('translates distinct personas into materially different timing, pointer, and lookahead specs', () => {
    const acrobat = mapPersonaToExecutionSpec('acrobat-executionist', { stepMs: 50 });
    const novice = mapPersonaToExecutionSpec('first-time-novice', { stepMs: 50 });
    const lowApm = mapPersonaToExecutionSpec('strategist-low-apm', { stepMs: 50 });
    const casual = mapPersonaToExecutionSpec('time-filler-casual', { stepMs: 50 });
    const narrator = mapPersonaToExecutionSpec('storyteller-immersionist', { stepMs: 50 });

    expect(acrobat.humanizedTiming.delaySteps).toBeLessThan(novice.humanizedTiming.delaySteps!);
    expect(acrobat.pointer.maxSpeedPerSecond).toBeGreaterThan(lowApm.pointer.maxSpeedPerSecond);
    expect(acrobat.pointer.aimErrorRadius).toBeLessThan(lowApm.pointer.aimErrorRadius);

    expect(lowApm.redTeamBudget?.depth).toBe(2);
    expect(novice.redTeamBudget).toBeNull();
    expect(mapPersonaToRedTeamBudget('architect-optimizer')?.depth).toBe(2);
    expect(mapPersonaToPointerConstraints('first-time-novice').aimErrorRadius).toBe(20);

    expect(casual.readingBudgetChars).toBeLessThan(30);
    expect(narrator.readingBudgetChars).toBeGreaterThan(1000);
    expect(casual.patienceSecondsBeforeFirstPayoff).toBeLessThan(
      narrator.patienceSecondsBeforeFirstPayoff,
    );
  });

  it('wires directly into createHumanizedPolicy deterministically', () => {
    const timing = mapPersonaToHumanizedOptions<number, string>('first-time-novice', {
      stepMs: 100,
      idPrefix: 'sim',
    });
    const policy = createHumanizedPolicy<number, string>(
      { id: 'base', decideAction: () => 'attack' },
      {
        ...timing,
        idleAction: () => 'wait',
        listAlternatives: () => ['attack', 'dodge', 'heal'],
      },
    );

    const rng = new Rng(101);
    const actions: (string | null)[] = [];
    for (let step = 0; step < 8; step += 1) {
      actions.push(policy.decideAction(step, step, rng));
    }
    expect(policy.id).toBe('sim:first-time-novice');
    // Novice has reactionDelayMs=420 => delaySteps=4 => initial steps emit 'wait'.
    expect(actions[0]).toBe('wait');
    expect(actions[1]).toBe('wait');
  });

  it('rejects non-positive stepMs', () => {
    expect(() => mapPersonaToHumanizedOptions('architect-optimizer', { stepMs: 0 })).toThrow();
    expect(() => mapPersonaToExecutionSpec('architect-optimizer', { stepMs: -16 })).toThrow();
  });
});

describe('BARS Rubric Validator & Evidence Enforcement', () => {
  it('maps BARS 1-5 deterministically to 0.0-10.0 reference display scores', () => {
    expect(barsToDisplay10(1)).toBe(0);
    expect(barsToDisplay10(2)).toBe(2.5);
    expect(barsToDisplay10(3)).toBe(5);
    expect(barsToDisplay10(4)).toBe(7.5);
    expect(barsToDisplay10(5)).toBe(10);
    expect(() => barsToDisplay10(0)).toThrow();
    expect(() => barsToDisplay10(5.5)).toThrow();
  });

  it('accepts a fully evidenced isolated submission', () => {
    const res = validatePersonaReview(buildSubmission('architect-optimizer'));
    expect(res.valid).toBe(true);
    expect(res.issues).toHaveLength(0);
    expect(res.downgradedDomains).toHaveLength(0);
  });

  it('downgrades ungrounded numeric scores to uncovered and blocks non-isolated or veto-conflicting reviews', () => {
    const domains = buildValidDomains();
    domains['art-visuals'] = {
      score: 5,
      summary: 'Looks amazing!',
      evidence: [],
    };
    domains['audio-soundscape'] = {
      score: 4,
      summary: 'Sound felt solid.',
      evidence: [{ kind: 'frame', ref: 'frame:0009' }],
    };

    const res = validatePersonaReview(
      buildSubmission('aesthetic-collector', {
        isolated: false,
        completed: false,
        domains,
        vetoTriggered: ['art-bait-and-switch'],
        verdict: 'recommended',
        facts: {
          bestMoment: 'Portrait art on title screen.',
          worstOrBoringMoment: '',
          exploitOrConfusion: 'None',
        },
      }),
    );

    expect(res.valid).toBe(false);
    expect(res.downgradedDomains).toEqual(['art-visuals', 'audio-soundscape']);
    expect(res.normalized.domains['audio-soundscape'].score).toBe('uncovered');
    expect(res.normalized.domains['art-visuals'].score).toBe('uncovered');
    const codes = res.issues.map((i) => i.code);
    expect(codes).toContain('NON_ISOLATED_SESSION');
    expect(codes).toContain('MISSING_QUIT_POINT');
    expect(codes).toContain('MISSING_EVIDENCE');
    expect(codes).toContain('AUDIO_EVIDENCE_UNVERIFIED');
    expect(codes).toContain('VETO_VERDICT_CONFLICT');
    expect(codes).toContain('EMPTY_REQUIRED_FACT');
  });

  it('rejects corrupt JSON fields before they can be counted as review facts or negative verdicts', () => {
    const base = buildSubmission('first-time-novice');
    for (const raw of [
      null, [], { ...base, personaId: ['first-time-novice'] }, { ...base, sessionId: '  ' },
      { ...base, completed: 'false' }, { ...base, evidenceSource: 'simulation' },
      { ...base, verdict: 'neutral' }, { ...base, facts: null }, { ...base, vetoTriggered: {} },
      { ...base, domains: [] }, { ...base, domains: { ...base.domains, 'art-visuals': null } },
      ...[0, -1, Infinity, NaN, '20'].map((playDurationSec) => ({ ...base, playDurationSec })),
    ]) {
      expect(validatePersonaReview(raw as PersonaReviewSubmission).valid).toBe(false);
    }
    const entry = base.domains['ux-feel'];
    for (const invalid of [
      { score: '4' }, { score: 5.1 }, { summary: 100 }, { summary: ' ' }, { preference: [] },
      { fact: true }, { reach: 'unreached' }, { reach: 'invented' }, { evidence: {} },
      { evidence: [null] }, { evidence: [{ kind: 'invented', ref: 'frame' }] },
      { evidence: [{ kind: 'step', ref: 'a', sessionId: '' }] },
      { evidence: [{ kind: 'step', ref: 'a', stepIndex: -1 }] },
      { evidence: [entry.evidence[0], { kind: 'step', ref: 'a', stepIndex: 1.5 }] },
    ]) {
      const domains = { ...base.domains, 'ux-feel': { ...entry, ...invalid } };
      const result = validatePersonaReview({ ...base, domains } as PersonaReviewSubmission);
      expect(result.valid).toBe(false);
      expect(result.issues.some((issue) => issue.domain === 'ux-feel')).toBe(true);
    }
  });

  it('requires a bounded evidenced quit exclusively on incomplete sessions', () => {
    const quitPoint = { atSec: 5, reason: 'Lost twice.', evidence: { kind: 'step' as const, ref: 'step:2' } };
    const base = buildSubmission('first-time-novice', { playDurationSec: 5, completed: false, quitPoint });
    expect(validatePersonaReview(base).valid).toBe(true);
    expect(validatePersonaReview({ ...base, completed: true }).valid).toBe(false);
    for (const bad of [{ atSec: 5.01 }, { atSec: -1 }, { atSec: NaN }, { reason: ' ' },
      { evidence: { kind: 'step' as const, ref: '' } }]) {
      const result = validatePersonaReview({ ...base, quitPoint: { ...quitPoint, ...bad } });
      expect(result.issues.map((i) => i.code)).toContain('INVALID_QUIT_POINT');
    }
  });

  it.each(['timestamp', 'frame', 'blind-motion'] as const)('cannot support an audio score with %s', (kind) => {
    const domains = buildValidDomains();
    domains['audio-soundscape'] = { score: 2, summary: 'Feedback was late.', evidence: [{ kind, ref: '2s' }] };
    const result = validatePersonaReview(buildSubmission('architect-optimizer', { domains }));
    expect(result.valid).toBe(false);
    expect(result.normalized.domains['audio-soundscape'].score).toBe('uncovered');
    expect(result.issues.map((i) => i.code)).toContain('AUDIO_EVIDENCE_UNVERIFIED');
  });

  it('only accepts a declared veto backed by a failure in its own domain', () => {
    const domains = buildValidDomains({ 'ux-feel': 2, 'balance-economy': 'uncovered' });
    const base = buildSubmission('first-time-novice', { domains, verdict: 'mixed' });
    for (const vetoTriggered of [['custom:any'], ['lazy-win-exploit'], ['jargon-wall', 'jargon-wall'],
      ['unrecoverable-early-mistake']]) {
      expect(validatePersonaReview({ ...base, vetoTriggered }).valid).toBe(false);
    }
    const vetoTriggered = ['jargon-wall'];
    expect(validatePersonaReview({ ...base, vetoTriggered }).valid).toBe(true);
    const wrongDomain = buildValidDomains({ 'ux-feel': 4, 'core-gameplay': 1 });
    const rejected = validatePersonaReview({ ...base, vetoTriggered, domains: wrongDomain });
    expect(rejected.issues.map((i) => i.code)).toContain('UNGROUNDED_VETO');
  });
});

describe('Weighted Multi-Persona Panel Aggregator', () => {
  it('aggregates 8-domain weighted scores, detects audience divergence, and preserves tiered verdicts', () => {
    const report = aggregatePersonaPanel({
      genreId: 'roguelike-deckbuilder',
      preset: 'fast',
      reviews: [
        buildSubmission('roguelike-synergy-hunter', {
          domains: buildValidDomains({
            'core-gameplay': 5,
            'ux-feel': 4,
            'balance-economy': 5,
          }),
          verdict: 'recommended',
        }),
        buildSubmission('architect-optimizer', {
          domains: buildValidDomains({
            'core-gameplay': 4,
            'ux-feel': 4,
            'balance-economy': 4,
          }),
          verdict: 'recommended',
        }),
        buildSubmission('streamer-chaos-creator', {
          domains: buildValidDomains({
            'core-gameplay': 5,
            'ux-feel': 3,
            'polish-value': 5,
          }),
          verdict: 'recommended',
        }),
        buildSubmission('first-time-novice', {
          completed: false,
          quitPoint: {
            atSec: 95,
            reason: 'Died without understanding keyword icons.',
            evidence: { kind: 'timestamp', ref: 't:95000ms' },
          },
          domains: buildValidDomains({
            'core-gameplay': 3,
            'ux-feel': 1,
            'balance-economy': 2,
          }),
          vetoTriggered: ['jargon-wall'],
          verdict: 'not-recommended',
        }),
      ],
    });

    expect(report.valid).toBe(true);
    expect(report.evidenceSource).toBe('synthetic-persona');
    expect(report.calibrationStatus).toBe('uncalibrated');
    expect(report.rosterMissing).toHaveLength(0);
    expect(report.overallCoverageRatio).toBe(1);

    // Core tier recommended 100%, crossover 100%, baseline-control 0%.
    const coreTier = report.recommendationsByTier.find((t) => t.tier === 'core')!;
    const controlTier = report.recommendationsByTier.find((t) => t.tier === 'baseline-control')!;
    expect(coreTier.recommendedShare).toBe(1);
    expect(controlTier.notRecommendedShare).toBe(1);

    // Weighted ux-feel: (4*0.28 + 4*0.22 + 3*0.12 + 1*0.05) / (0.28+0.22+0.12+0.05) = 2.41 / 0.67 = 3.60 -> display10 = 6.5
    const ux = report.domains.find((d) => d.domain === 'ux-feel')!;
    expect(ux.weightedBars).toBe(3.6);
    expect(ux.displayScore10).toBe(6.5);
    expect(ux.hasHighDivergence).toBe(true);
    expect(ux.divergenceSpread).toBe(3);

    // Divergence alerts catch core-gameplay (5 vs 3), balance-economy (5 vs 2), ux-feel (4 vs 1).
    const alertDomains = report.divergenceAlerts.map((a) => a.domain);
    expect(alertDomains).toContain('ux-feel');
    expect(alertDomains).toContain('balance-economy');
    expect(alertDomains).toContain('core-gameplay');

    // Veto alert surfaces novice jargon-wall cleanly.
    expect(report.vetoAlerts).toHaveLength(1);
    expect(report.vetoAlerts[0]!.personaId).toBe('first-time-novice');
    expect(report.vetoAlerts[0]!.triggers).toEqual(['jargon-wall']);
  });

  it('keeps missing respondents in coverage and recommendation denominators on a valid partial report', () => {
    const report = aggregatePersonaPanel({
      genreId: 'cozy-companion',
      slots: [
        { personaId: 'gardener-cozy-wanderer', tier: 'core', weight: 0.6 },
        { personaId: 'aesthetic-collector', tier: 'core', weight: 0.2 },
      ],
      reviews: [buildSubmission('gardener-cozy-wanderer', {
        domains: buildValidDomains({ 'balance-economy': 'not-applicable', 'audio-soundscape': 'uncovered' }),
      })],
    });
    expect(report.valid).toBe(true);
    expect(report.complete).toBe(false);
    expect(report.rosterComplete).toBe(false);
    expect(report.rosterMissing).toEqual(['aesthetic-collector']);
    expect(report.overallCoverageRatio).toBe(0.4); // 6 measured of 16 expected minus one N/A
    expect(report.domains.find((d) => d.domain === 'balance-economy')).toMatchObject({
      notApplicablePersonas: 1, applicablePersonas: 1, missingPersonas: 1, weightedBars: null, coverageRatio: 0,
    });
    expect(report.domains.find((d) => d.domain === 'audio-soundscape')).toMatchObject({
      uncoveredPersonas: 2, missingPersonas: 1, measuredPersonas: 0, coverageRatio: 0,
    });
    expect(report.domains.find((d) => d.domain === 'ux-feel')!.coverageRatio).toBe(0.5);
    expect(report.weightedRecommendation).toEqual({
      expectedWeight: 0.8, reviewedWeight: 0.6, recommendedShare: 0.75,
      missingShare: 0.25, mixedShare: 0, notRecommendedShare: 0,
    });
    expect(report.recommendationsByTier.find((tier) => tier.tier === 'core')).toMatchObject(report.weightedRecommendation);
  });

  it('distinguishes zero applicable cells from full coverage', () => {
    const domains = buildValidDomains();
    for (const id of EVALUATION_DOMAIN_IDS) {
      domains[id] = { score: 'not-applicable', summary: 'Outside this study.', evidence: [] };
    }
    const report = aggregatePersonaPanel({
      genreId: 'cozy-companion', roster: ['aesthetic-collector'],
      reviews: [buildSubmission('aesthetic-collector', { domains })],
    });
    expect(report.rosterComplete).toBe(true);
    expect(report.overallCoverageRatio).toBeNull();
    expect(report.domains.every((d) => d.coverageRatio === null && d.weightedBars === null)).toBe(true);
  });

  it('excludes all duplicates, rejected and unlisted reviews from every aggregate regardless of order', () => {
    const duplicate = buildSubmission('gardener-cozy-wanderer');
    const reviews = [duplicate, buildSubmission('aesthetic-collector', { isolated: false }),
      buildSubmission('first-time-novice', { verdict: 'not-recommended', vetoTriggered: ['jargon-wall'],
        domains: buildValidDomains({ 'ux-feel': 1 }) }),
      buildSubmission('architect-optimizer', { verdict: 'mixed' }),
      { ...duplicate, domains: buildValidDomains({ 'ux-feel': 5 }) },
    ];
    for (const order of [reviews, [...reviews].reverse()]) {
      const report = aggregatePersonaPanel({
        genreId: 'cozy-companion', roster: ['gardener-cozy-wanderer', 'aesthetic-collector', 'architect-optimizer'],
        reviews: order,
      });
      expect(report.valid).toBe(false);
      expect(report.validationIssues.map((i) => i.code)).toEqual(expect.arrayContaining([
        'DUPLICATE_PERSONA_REVIEW', 'OUT_OF_ROSTER', 'NON_ISOLATED_SESSION',
      ]));
      expect(report.rosterReviewed).toEqual(['architect-optimizer']);
      expect(Object.keys(report.heatmap)).toEqual(['architect-optimizer']);
      expect(report.rosterMissing).toEqual(['gardener-cozy-wanderer', 'aesthetic-collector']);
      expect(report.weightedRecommendation.recommendedShare).toBe(0);
      expect(report.vetoAlerts).toEqual([]);
      expect(report.divergenceAlerts).toEqual([]);
      expect(report.overallCoverageRatio).toBe(0.333);
    }
  });

  it('uses the frozen weights and tiers for custom personas and keeps evidence provenance', () => {
    const domains = buildValidDomains({ 'ux-feel': 2 });
    domains['ux-feel'] = {
      ...domains['ux-feel'], fact: 'Two menu clicks.', preference: 'Prefer a shortcut.', reach: 'verified',
      evidence: [{ kind: 'step', ref: 'step:0', sessionId: 'capture', stepIndex: 0 }],
    };
    const review = buildSubmission('puzzle-purist', { domains, verdict: 'mixed' });
    expect(validatePersonaReview(review).normalized.domains['ux-feel']).toEqual(domains['ux-feel']);
    const forged = { calibrationStatus: 'calibrated', calibrationSource: 'self' };
    const report = aggregatePersonaPanel({
      genreId: 'cozy-companion', ...forged,
      slots: [
        { personaId: 'puzzle-purist', tier: 'baseline-control', weight: 0.9 },
        { personaId: 'gardener-cozy-wanderer', tier: 'core', weight: 0.1 },
      ],
      reviews: [review, buildSubmission('gardener-cozy-wanderer')],
    });
    expect(report.complete).toBe(true);
    expect(report.calibrationStatus).toBe('uncalibrated');
    expect(report.calibrationSource).toBeNull();
    expect(report.weightedRecommendation.mixedShare).toBe(0.9);
    expect(report.recommendationsByTier.find((t) => t.tier === 'baseline-control')!.mixedShare).toBe(1);
    expect(report.domains.find((d) => d.domain === 'ux-feel')).toMatchObject({
      weightedBars: 2.2, reachedPersonas: 1, verifiedPersonas: 1,
      barsDistribution: { 1: 0, 2: 1, 3: 0, 4: 1, 5: 0 },
    });
  });

  it('rejects malformed or ambiguous frozen slots instead of substituting current genre weights', () => {
    const slot = { personaId: 'puzzle-purist', tier: 'core', weight: 0.3 } as const;
    for (const slots of [[], [slot, slot], [{ ...slot, weight: NaN }], [{ ...slot, weight: -1 }]]) {
      expect(() => aggregatePersonaPanel({ genreId: 'cozy-companion', slots, reviews: [] })).toThrow(RangeError);
    }
  });

  it('cannot pool different sources or reused reviewer sessions', () => {
    const first = buildSubmission('architect-optimizer');
    const second = buildSubmission('first-time-novice', { evidenceSource: 'human-playtest' });
    const setup = { genreId: 'roguelike-deckbuilder', roster: [first.personaId, second.personaId] } as const;
    const mixed = aggregatePersonaPanel({ ...setup, reviews: [first, second] });
    expect(mixed.valid).toBe(false);
    expect(mixed.evidenceSource).toBe('mixed');
    expect(mixed.validationIssues.map((i) => i.code)).toContain('MIXED_EVIDENCE_SOURCES');
    expect(mixed.weightedRecommendation.recommendedShare).toBeNull();
    expect(mixed.domains.every((d) => d.weightedBars === null)).toBe(true);
    const human = { ...first, evidenceSource: 'human-playtest' as const };
    expect(aggregatePersonaPanel({ ...setup, reviews: [human, second] }).evidenceSource).toBe('human-playtest');
    const reused = aggregatePersonaPanel({ ...setup, reviews: [human, { ...second, sessionId: first.sessionId }] });
    expect(reused.rosterReviewed).toEqual([]);
    expect(reused.validationIssues.map((i) => i.code)).toContain('DUPLICATE_REVIEW_SESSION');
  });
});
