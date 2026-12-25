/**
 * Pure weighted multi-persona panel aggregator.
 * Produces an 8-domain x persona heatmap, audience-weighted BARS & 10-point reference scores,
 * high-divergence alerts, veto alerts, and tiered recommendation shares WITHOUT collapsing
 * disagreements into a single magic "fun score".
 * ZERO DOM / ZERO Node I/O.
 */
import { getGenreAudienceMix, selectPersonaPanelRoster } from './genreMixes';
import { barsToDisplay10, validatePersonaReview } from './rubricValidator';
import {
  ALL_PERSONA_IDS,
  EVALUATION_DOMAIN_IDS,
  type AudienceTier,
  type BarsRating,
  type DomainAggregateSummary,
  type DomainScoreValue,
  type EvaluationDomainId,
  type GenreAudienceSlot,
  type GenreMixId,
  type PanelDivergenceAlert,
  type PanelRosterPreset,
  type PersonaId,
  type PersonaPanelReport,
  type PersonaReviewSubmission,
  type ReviewValidationIssue,
  type TierRecommendationSummary,
  type VetoAlert,
} from './types';

export interface AggregatePersonaPanelOptions {
  readonly genreId: GenreMixId;
  readonly reviews: readonly PersonaReviewSubmission[];
  /** Optional preset to define expected roster (defaults to 'full' when roster is omitted). */
  readonly preset?: PanelRosterPreset;
  /** Optional explicit expected roster; takes precedence over preset. */
  readonly roster?: readonly PersonaId[];
  /** Frozen roster and original weights. Takes precedence over both roster and preset. */
  readonly slots?: readonly GenreAudienceSlot[];
  /** Minimum spread (max - min BARS) across personas on a domain to trigger a divergence alert (default 2). */
  readonly divergenceAlertThreshold?: number;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

const TIERS: readonly AudienceTier[] = ['core', 'crossover', 'baseline-control'];

function resolveSlots({ genreId, slots, roster, preset }: AggregatePersonaPanelOptions) {
  const genre = getGenreAudienceMix(genreId);
  if (slots === undefined) {
    if (roster !== undefined) {
      if (!Array.isArray(roster) || roster.some((id) => !ALL_PERSONA_IDS.includes(id))) {
        throw new RangeError('Expected a roster of known persona IDs.');
      }
      // Use the selector's established weights for explicitly included out-of-genre personas.
      const selection = selectPersonaPanelRoster(genreId, { preset: 'full', includePersonas: roster });
      slots = roster.map((personaId) => {
        const { tier, originalWeight } = selection.entries.find((e) => e.persona.id === personaId)!;
        return { personaId, tier, weight: originalWeight };
      });
    } else if (preset === undefined || preset === 'full') {
      slots = genre.slots;
    } else if (preset === 'fast' || preset === 'standard') {
      slots = selectPersonaPanelRoster(genreId, { preset }).entries.map((entry) => ({
        personaId: entry.persona.id, tier: entry.tier, weight: entry.originalWeight,
      }));
    } else {
      throw new RangeError('Unknown panel preset.');
    }
  }
  if (!Array.isArray(slots) || slots.length === 0) throw new RangeError('Expected a non-empty panel roster.');
  const byPersona = new Map<PersonaId, GenreAudienceSlot>();
  for (const slot of slots) {
    if (!ALL_PERSONA_IDS.includes(slot?.personaId) || byPersona.has(slot.personaId) ||
      !TIERS.includes(slot.tier) || !Number.isFinite(slot.weight) || slot.weight <= 0 || slot.weight > 1) {
      throw new RangeError('Each slot needs a unique known persona, a valid tier and an original weight in (0, 1].');
    }
    byPersona.set(slot.personaId, slot);
  }
  return byPersona;
}

export function aggregatePersonaPanel(
  options: AggregatePersonaPanelOptions,
): PersonaPanelReport {
  const slotByPersona = resolveSlots(options);
  const rosterExpected = [...slotByPersona.keys()];
  const divergenceThreshold = options.divergenceAlertThreshold ?? 2;
  if (!Number.isFinite(divergenceThreshold) || divergenceThreshold < 1) {
    throw new RangeError('Expected a positive divergence threshold of at least 1.');
  }
  if (!Array.isArray(options.reviews)) throw new TypeError('Expected an array of panel reviews.');
  const validationIssues: ReviewValidationIssue[] = [];
  const eligible = new Map<PersonaId, PersonaReviewSubmission>();
  const seen = new Set<PersonaId>();
  for (const raw of options.reviews) {
    const validated = validatePersonaReview(raw);
    validationIssues.push(...validated.issues);
    const { personaId } = validated.normalized;
    if (!slotByPersona.has(personaId)) {
      if (ALL_PERSONA_IDS.includes(personaId)) {
        validationIssues.push({ code: 'OUT_OF_ROSTER', severity: 'error', personaId,
          message: 'Review excluded because this persona is outside the panel roster.' });
      }
      continue;
    }
    // Exclude the entire ambiguous slot, independent of file order or which duplicate looks better.
    if (seen.has(personaId)) {
      eligible.delete(personaId);
      validationIssues.push({ code: 'DUPLICATE_PERSONA_REVIEW', severity: 'error', personaId,
        message: 'Multiple submissions for one persona. All copies excluded.' });
      continue;
    }
    seen.add(personaId);
    if (validated.valid) eligible.set(personaId, validated.normalized);
  }

  const sessions = new Map<string, PersonaId>();
  for (const { sessionId, personaId } of eligible.values()) {
    const previous = sessions.get(sessionId);
    if (previous) {
      eligible.delete(previous);
      eligible.delete(personaId);
      validationIssues.push({ code: 'DUPLICATE_REVIEW_SESSION', severity: 'error', personaId,
        message: `Reviewer session reused by ${previous} and ${personaId}. Shared captures require separate review sessions.` });
    } else {
      sessions.set(sessionId, personaId);
    }
  }
  let evidenceSource: PersonaPanelReport['evidenceSource'] = 'none';
  for (const review of eligible.values()) {
    if (evidenceSource !== 'none' && evidenceSource !== review.evidenceSource) {
      evidenceSource = 'mixed';
      validationIssues.push({ code: 'MIXED_EVIDENCE_SOURCES', severity: 'error', personaId: review.personaId,
        message: 'Aggregate human playtests and synthetic reviews in separate reports.' });
      eligible.clear();
      break;
    }
    evidenceSource = review.evidenceSource;
  }
  const rosterReviewed = rosterExpected.filter((id) => eligible.has(id));
  const rosterMissing = rosterExpected.filter((id) => !eligible.has(id));
  const acceptedReviews = rosterReviewed.map((id) => eligible.get(id)!);

  // Build heatmap & domain aggregates.
  const heatmap: Record<string, Readonly<Record<EvaluationDomainId, DomainScoreValue>>> = {};
  for (const review of acceptedReviews) {
    const row: Record<EvaluationDomainId, DomainScoreValue> = {} as Record<
      EvaluationDomainId,
      DomainScoreValue
    >;
    for (const domainId of EVALUATION_DOMAIN_IDS) {
      row[domainId] = review.domains[domainId].score;
    }
    heatmap[review.personaId] = row;
  }

  const domains: DomainAggregateSummary[] = [];
  const divergenceAlerts: PanelDivergenceAlert[] = [];
  let totalApplicableCells = 0;
  let totalMeasuredCells = 0;

  for (const domainId of EVALUATION_DOMAIN_IDS) {
    const byPersona: Record<string, DomainScoreValue> = {};
    let measuredPersonas = 0;
    let notApplicablePersonas = 0;
    let reachedPersonas = 0;
    let verifiedPersonas = 0;
    const barsDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let weightedSum = 0;
    let weightTotal = 0;
    let minBars: BarsRating | null = null;
    let maxBars: BarsRating | null = null;
    let lowestPersona: PersonaId | null = null;
    let highestPersona: PersonaId | null = null;

    for (const review of acceptedReviews) {
      const { score, reach } = review.domains[domainId];
      byPersona[review.personaId] = score;
      if (score === 'not-applicable') {
        notApplicablePersonas += 1;
        continue;
      }
      if (reach && reach !== 'unreached') reachedPersonas += 1;
      if (reach === 'verified') verifiedPersonas += 1;
      if (score === 'uncovered') continue;
      measuredPersonas += 1;
      barsDistribution[score] += 1;
      const { weight } = slotByPersona.get(review.personaId)!;
      weightedSum += score * weight;
      weightTotal += weight;
      if (minBars === null || score < minBars) {
        minBars = score;
        lowestPersona = review.personaId;
      }
      if (maxBars === null || score > maxBars) {
        maxBars = score;
        highestPersona = review.personaId;
      }
    }

    const applicablePersonas = rosterExpected.length - notApplicablePersonas;
    totalApplicableCells += applicablePersonas;
    totalMeasuredCells += measuredPersonas;

    const weightedBars = weightTotal > 0 ? roundTo(weightedSum / weightTotal, 2) : null;
    const displayScore10 = weightedBars !== null ? barsToDisplay10(weightedBars) : null;
    const divergenceSpread = minBars !== null && maxBars !== null ? maxBars - minBars : 0;
    const hasHighDivergence = divergenceSpread >= divergenceThreshold;
    const coverageRatio = applicablePersonas > 0 ? roundTo(measuredPersonas / applicablePersonas, 3) : null;

    domains.push({
      domain: domainId,
      applicablePersonas,
      measuredPersonas,
      uncoveredPersonas: applicablePersonas - measuredPersonas,
      missingPersonas: rosterMissing.length,
      notApplicablePersonas,
      reachedPersonas,
      verifiedPersonas,
      barsDistribution,
      coverageRatio,
      weightedBars,
      displayScore10,
      minBars,
      maxBars,
      divergenceSpread,
      hasHighDivergence,
      byPersona,
    });

    if (hasHighDivergence && highestPersona && lowestPersona && maxBars !== null && minBars !== null) {
      divergenceAlerts.push({
        domain: domainId,
        spread: divergenceSpread,
        highest: { personaId: highestPersona, score: maxBars },
        lowest: { personaId: lowestPersona, score: minBars },
        message: `High audience divergence on "${domainId}": ${highestPersona} rated ${maxBars}/5 while ${lowestPersona} rated ${minBars}/5 (spread=${divergenceSpread}).`,
      });
    }
  }

  // Veto alerts.
  const vetoAlerts: VetoAlert[] = [];
  for (const review of acceptedReviews) {
    if (review.vetoTriggered.length > 0) {
      vetoAlerts.push({
        personaId: review.personaId,
        tier: slotByPersona.get(review.personaId)!.tier,
        triggers: review.vetoTriggered,
      });
    }
  }

  function recommendations(tier?: AudienceTier) {
    let expectedWeight = 0;
    let reviewedWeight = 0;
    const weights = { recommended: 0, mixed: 0, 'not-recommended': 0 };
    for (const slot of slotByPersona.values()) {
      if (tier && slot.tier !== tier) continue;
      expectedWeight += slot.weight;
      const review = eligible.get(slot.personaId);
      if (!review) continue;
      reviewedWeight += slot.weight;
      weights[review.verdict] += slot.weight;
    }
    return {
      expectedWeight: roundTo(expectedWeight, 4),
      reviewedWeight: roundTo(reviewedWeight, 4),
      missingShare: expectedWeight ? roundTo((expectedWeight - reviewedWeight) / expectedWeight, 3) : null,
      recommendedShare: reviewedWeight ? roundTo(weights.recommended / expectedWeight, 3) : null,
      mixedShare: reviewedWeight ? roundTo(weights.mixed / expectedWeight, 3) : null,
      notRecommendedShare: reviewedWeight ? roundTo(weights['not-recommended'] / expectedWeight, 3) : null,
    };
  }
  const recommendationsByTier: TierRecommendationSummary[] = TIERS.map((tier) => ({
    tier, ...recommendations(tier),
  }));
  const weightedRecommendation = recommendations();
  const overallCoverageRatio = totalApplicableCells ? roundTo(totalMeasuredCells / totalApplicableCells, 3) : null;
  const valid = eligible.size > 0 && !validationIssues.some((issue) => issue.severity === 'error');
  const rosterComplete = !rosterMissing.length;
  return {
    genreId: options.genreId,
    evidenceSource,
    calibrationStatus: 'uncalibrated',
    calibrationSource: null,
    rosterExpected,
    rosterReviewed,
    rosterMissing,
    rosterComplete,
    complete: valid && rosterComplete && overallCoverageRatio === 1,
    overallCoverageRatio,
    domains,
    heatmap,
    divergenceAlerts,
    vetoAlerts,
    recommendationsByTier,
    weightedRecommendation,
    validationIssues,
    valid,
  };
}
