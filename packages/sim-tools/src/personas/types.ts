/**
 * Pure domain types for the Multi-Persona Playtest & 8-Domain Evaluation Panel.
 * ZERO DOM / ZERO Node I/O.
 */

export const EVALUATION_DOMAIN_IDS = [
  'core-gameplay',
  'systems-content',
  'balance-economy',
  'art-visuals',
  'audio-soundscape',
  'ux-feel',
  'theme-narrative',
  'polish-value',
] as const;

export type EvaluationDomainId = (typeof EVALUATION_DOMAIN_IDS)[number];

export interface EvaluationDomainSpec {
  readonly id: EvaluationDomainId;
  readonly label: string;
  readonly zhLabel: string;
  readonly scope: string;
  readonly primaryEvidence: string;
}

export type QuanticMotivationId =
  | 'destruction'
  | 'excitement'
  | 'competition'
  | 'community'
  | 'challenge'
  | 'strategy'
  | 'completion'
  | 'power'
  | 'fantasy'
  | 'story'
  | 'design'
  | 'discovery';

export type ChannelTier = 'pc-steam' | 'minigame-mobile' | 'cross-platform';

export const BASE_PERSONA_IDS = [
  'architect-optimizer',
  'acrobat-executionist',
  'roguelike-synergy-hunter',
  'aesthetic-collector',
  'streamer-chaos-creator',
  'gardener-cozy-wanderer',
  'storyteller-immersionist',
  'sandbox-tinkerer',
  'puzzle-purist',
  'time-filler-casual',
  'first-time-novice',
  'strategist-low-apm',
  'lazy-efficiency-seeker',
  'bargain-critic-redteam',
] as const;

export const MULTIPLAYER_PERSONA_IDS = [
  'gladiator-competitive',
  'bard-coop-social',
] as const;

export const ALL_PERSONA_IDS = [
  ...BASE_PERSONA_IDS,
  ...MULTIPLAYER_PERSONA_IDS,
] as const;

export type BasePersonaId = (typeof BASE_PERSONA_IDS)[number];
export type MultiplayerPersonaId = (typeof MULTIPLAYER_PERSONA_IDS)[number];
export type PersonaId = (typeof ALL_PERSONA_IDS)[number];

export const GENRE_MIX_IDS = [
  'roguelike-deckbuilder',
  'auto-battler-tactics',
  'tower-defense-strategy',
  'survivor-bullet-heaven',
  'action-metroidvania',
  'rhythm-arcade',
  'management-tycoon',
  'automation-factory',
  'puzzle-deduction',
  'narrative-rpg',
  'cozy-companion',
  'incremental-idle',
  'anime-collector-rpg',
  'horror-survival',
  'douyin-minigame',
] as const;

export type GenreMixId = (typeof GENRE_MIX_IDS)[number];

export type AudienceTier = 'core' | 'crossover' | 'baseline-control';

export interface PersonaVetoTrigger {
  readonly id: string;
  readonly domain: EvaluationDomainId;
  readonly description: string;
}

export interface PersonaBehaviorProfile {
  /** Human-like input reaction latency in milliseconds. */
  readonly reactionDelayMs: number;
  /** Probability [0, 1] of picking a suboptimal or mistaken alternative action. */
  readonly mistakeRate: number;
  /** Minimum interval between intentional inputs in milliseconds (caps effective APM). */
  readonly minActionIntervalMs: number;
  /** Continuous pointer aim error radius in CSS pixels. */
  readonly aimErrorRadiusPx: number;
  /** Maximum pointer travel speed in CSS pixels per second. */
  readonly maxPointerSpeedPxPerSec: number;
  /** Softmax decision noise temperature (>= 0). */
  readonly softmaxTemperature: number;
  /** Gaussian evaluation noise stdDev (>= 0). */
  readonly evalNoiseStdDev: number;
  /** Lookahead search depth for pure rule bots (0 = heuristic/reactive, 1-2 = lookahead). */
  readonly lookaheadDepth: 0 | 1 | 2;
  /** Whether the persona must strictly operate on player-visible state only. */
  readonly blindToHiddenInfo: boolean;
  /** Maximum tutorial/tooltip characters read before skipping or acting on visual cues. */
  readonly readingBudgetChars: number;
  /** Maximum seconds tolerated before seeing a clear positive feedback loop. */
  readonly patienceSecondsBeforeFirstPayoff: number;
  /** Declarative playstyle constraints used by rule scripts and playtest prompts. */
  readonly playstyleFlags: readonly string[];
}

export interface PersonaProfile {
  readonly id: PersonaId;
  readonly name: string;
  readonly zhName: string;
  readonly scope: 'single-player' | 'multiplayer-extension';
  readonly empiricalBasis: string;
  readonly primaryMotivations: readonly QuanticMotivationId[];
  readonly channelAffinity: readonly ChannelTier[];
  /** Relative importance across the 8 MECE domains; sums to 1.0. */
  readonly domainWeights: Readonly<Record<EvaluationDomainId, number>>;
  readonly behavior: PersonaBehaviorProfile;
  readonly vetoTriggers: readonly PersonaVetoTrigger[];
  readonly evaluationFocus: string;
}

export interface GenreAudienceSlot {
  readonly personaId: PersonaId;
  readonly tier: AudienceTier;
  readonly weight: number;
}

export interface GenreAudienceMix {
  readonly id: GenreMixId;
  readonly name: string;
  readonly zhName: string;
  readonly alignedAuditProfiles: readonly string[];
  readonly defaultNotApplicableDomains: readonly EvaluationDomainId[];
  readonly lowPriorityDomains: readonly EvaluationDomainId[];
  /** Audience expectation weights; sums to 1.0. */
  readonly slots: readonly GenreAudienceSlot[];
}

export type PanelRosterPreset = 'fast' | 'standard' | 'full';

export interface SelectedRosterEntry {
  readonly persona: PersonaProfile;
  readonly tier: AudienceTier;
  readonly originalWeight: number;
  readonly normalizedWeight: number;
}

export interface SelectedPersonaRoster {
  readonly genre: GenreAudienceMix;
  readonly preset: PanelRosterPreset | 'custom';
  readonly entries: readonly SelectedRosterEntry[];
}

export type BarsRating = 1 | 2 | 3 | 4 | 5;
export type DomainScoreValue = BarsRating | 'uncovered' | 'not-applicable';
export type SteamVerdict = 'recommended' | 'mixed' | 'not-recommended';
export type ReviewEvidenceSource = 'synthetic-persona' | 'human-playtest';

export type EvidenceRefKind =
  | 'frame'
  | 'timestamp'
  | 'step'
  | 'replay'
  | 'metric'
  | 'audio-envelope'
  | 'blind-motion';

export interface EvidenceRef {
  readonly kind: EvidenceRefKind;
  readonly ref: string;
  /** Capture session, which can differ from the reviewer's isolated session. */
  readonly sessionId?: string;
  readonly stepIndex?: number;
  readonly note?: string;
}

export interface DomainReviewEntry {
  readonly score: DomainScoreValue;
  readonly summary: string;
  readonly evidence: readonly EvidenceRef[];
  readonly uncoveredReason?: string;
  readonly fact?: string;
  readonly preference?: string;
  readonly reach?: 'unreached' | 'observed' | 'operated' | 'verified';
  readonly rootCause?: string;
  readonly choice?: string;
  readonly forkDigest?: string;
}

export interface PersonaQuitPoint {
  readonly atSec: number;
  readonly reason: string;
  readonly evidence: EvidenceRef;
}

export interface PersonaReviewFacts {
  readonly bestMoment: string;
  readonly worstOrBoringMoment: string;
  readonly exploitOrConfusion: string;
}

export interface PersonaReviewSubmission {
  readonly personaId: PersonaId;
  readonly sessionId: string;
  readonly isolated: boolean;
  readonly evidenceSource: ReviewEvidenceSource;
  readonly playDurationSec: number;
  readonly completed: boolean;
  readonly quitPoint?: PersonaQuitPoint;
  readonly domains: Readonly<Record<EvaluationDomainId, DomainReviewEntry>>;
  readonly vetoTriggered: readonly string[];
  readonly vetoChecks?: Readonly<Record<string, {
    readonly confirmed: boolean;
    readonly counterexample: string;
    readonly reason: string;
    readonly evidence: EvidenceRef;
  }>>;
  readonly verdict: SteamVerdict;
  readonly facts: PersonaReviewFacts;
}

export type ReviewValidationIssueCode =
  | 'UNKNOWN_PERSONA'
  | 'INVALID_SESSION_ID'
  | 'INVALID_VERDICT'
  | 'INVALID_EVIDENCE_SOURCE'
  | 'INVALID_COMPLETION'
  | 'INVALID_QUIT_POINT'
  | 'INVALID_DOMAIN_ENTRY'
  | 'INVALID_EVIDENCE'
  | 'INVALID_VETO_LIST'
  | 'UNGROUNDED_VETO'
  | 'OUT_OF_ROSTER'
  | 'DUPLICATE_REVIEW_SESSION'
  | 'MIXED_EVIDENCE_SOURCES'
  | 'NON_ISOLATED_SESSION'
  | 'INVALID_PLAY_DURATION'
  | 'MISSING_QUIT_POINT'
  | 'MISSING_DOMAIN'
  | 'INVALID_BARS_SCORE'
  | 'MISSING_EVIDENCE'
  | 'WEAK_EXTREME_JUSTIFICATION'
  | 'AUDIO_EVIDENCE_UNVERIFIED'
  | 'UNKNOWN_VETO_TRIGGER'
  | 'VETO_VERDICT_CONFLICT'
  | 'EMPTY_REQUIRED_FACT'
  | 'DUPLICATE_PERSONA_REVIEW';

export interface ReviewValidationIssue {
  readonly code: ReviewValidationIssueCode;
  readonly severity: 'error' | 'warn';
  readonly personaId: string;
  readonly domain?: EvaluationDomainId;
  readonly message: string;
}

export interface ValidatedPersonaReview {
  readonly valid: boolean;
  readonly normalized: PersonaReviewSubmission;
  readonly issues: readonly ReviewValidationIssue[];
  readonly downgradedDomains: readonly EvaluationDomainId[];
}

export interface DomainAggregateSummary {
  readonly domain: EvaluationDomainId;
  readonly applicablePersonas: number;
  readonly measuredPersonas: number;
  /** Includes absent and rejected reviewers until applicability can be established. */
  readonly uncoveredPersonas: number;
  readonly missingPersonas: number;
  readonly notApplicablePersonas: number;
  /** Count only explicit reach observations, independently of whether a score was given. */
  readonly reachedPersonas: number;
  readonly verifiedPersonas: number;
  readonly barsDistribution: Readonly<Record<BarsRating, number>>;
  readonly coverageRatio: number | null;
  readonly weightedBars: number | null;
  readonly displayScore10: number | null;
  readonly minBars: BarsRating | null;
  readonly maxBars: BarsRating | null;
  readonly divergenceSpread: number;
  readonly hasHighDivergence: boolean;
  readonly byPersona: Readonly<Record<string, DomainScoreValue>>;
}

export interface PanelDivergenceAlert {
  readonly domain: EvaluationDomainId;
  readonly spread: number;
  readonly highest: { readonly personaId: PersonaId; readonly score: BarsRating };
  readonly lowest: { readonly personaId: PersonaId; readonly score: BarsRating };
  readonly message: string;
}

/** Shares use the full expected weight. Missing reviews never become negative verdicts. */
interface RecommendationSummary {
  readonly expectedWeight: number;
  readonly reviewedWeight: number;
  readonly missingShare: number | null;
  readonly recommendedShare: number | null;
  readonly mixedShare: number | null;
  readonly notRecommendedShare: number | null;
}

export interface TierRecommendationSummary extends RecommendationSummary {
  readonly tier: AudienceTier;
}

export interface VetoAlert {
  readonly personaId: PersonaId;
  readonly tier: AudienceTier;
  readonly triggers: readonly string[];
}

export interface PersonaPanelReport {
  readonly genreId: GenreMixId;
  readonly evidenceSource: ReviewEvidenceSource | 'mixed' | 'none';
  readonly calibrationStatus: 'uncalibrated';
  readonly calibrationSource: null;
  readonly rosterExpected: readonly PersonaId[];
  readonly rosterReviewed: readonly PersonaId[];
  readonly rosterMissing: readonly PersonaId[];
  readonly rosterComplete: boolean;
  /** Valid, with every expected review present and all applicable domains scored. */
  readonly complete: boolean;
  readonly overallCoverageRatio: number | null;
  readonly domains: readonly DomainAggregateSummary[];
  readonly heatmap: Readonly<Record<string, Readonly<Record<EvaluationDomainId, DomainScoreValue>>>>;
  readonly divergenceAlerts: readonly PanelDivergenceAlert[];
  readonly vetoAlerts: readonly VetoAlert[];
  readonly recommendationsByTier: readonly TierRecommendationSummary[];
  readonly weightedRecommendation: RecommendationSummary;
  readonly validationIssues: readonly ReviewValidationIssue[];
  readonly valid: boolean;
}
