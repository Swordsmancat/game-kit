/**
 * Pure BARS 1-5 rubric validator & evidence-first normalizer.
 * Rejects ungrounded numeric scores (downgrades them to 'uncovered'), blocks non-isolated
 * roleplay sessions, and enforces veto-vs-recommendation consistency.
 * ZERO DOM / ZERO Node I/O.
 */
import { PERSONA_CATALOG } from './catalog';
import {
  EVALUATION_DOMAIN_IDS,
  type BarsRating,
  type DomainReviewEntry,
  type EvaluationDomainId,
  type EvidenceRef,
  type PersonaProfile,
  type PersonaReviewSubmission,
  type ReviewValidationIssue,
  type ValidatedPersonaReview,
} from './types';

const PERSONA_LOOKUP: ReadonlyMap<string, PersonaProfile> = new Map(
  PERSONA_CATALOG.map((p) => [p.id, p]),
);

const EVIDENCE_KINDS: readonly EvidenceRef['kind'][] = [
  'frame', 'timestamp', 'step', 'replay', 'metric', 'audio-envelope', 'blind-motion',
];

export function isBarsRating(value: unknown): value is BarsRating {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;
}

/**
 * Deterministic conversion from BARS 1..5 to a 0.0..10.0 reference display scale:
 * 1 -> 0.0 (Broken), 2 -> 2.5 (Below Bar), 3 -> 5.0 (Flat), 4 -> 7.5 (Commercial), 5 -> 10.0 (Standout).
 */
export function barsToDisplay10(bars: number): number {
  if (!Number.isFinite(bars) || bars < 1 || bars > 5) {
    throw new RangeError(`Expected BARS score in [1, 5], received ${String(bars)}`);
  }
  return Math.round((bars - 1) * 2.5 * 10) / 10;
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isSessionId(value: unknown): value is string {
  return hasText(value) && value.trim() === value;
}

function isEvidence(ref: EvidenceRef | null | undefined): ref is EvidenceRef {
  return !!ref && EVIDENCE_KINDS.includes(ref.kind) && hasText(ref.ref) &&
    (ref.note === undefined || typeof ref.note === 'string') &&
    (ref.sessionId === undefined || isSessionId(ref.sessionId)) &&
    (ref.stepIndex === undefined || (Number.isSafeInteger(ref.stepIndex) && ref.stepIndex >= 0));
}

/** Validates structure only. The caller must resolve references against the captured media. */
export function validatePersonaReview(
  submission: PersonaReviewSubmission,
): ValidatedPersonaReview {
  const issues: ReviewValidationIssue[] = [];
  const downgradedDomains: EvaluationDomainId[] = [];
  const personaId = typeof submission?.personaId === 'string' ? submission.personaId : '';
  const persona = PERSONA_LOOKUP.get(personaId);
  function error(code: ReviewValidationIssue['code'], message: string, domain?: EvaluationDomainId) {
    issues.push({ code, severity: 'error', personaId, message, domain });
  }

  if (!persona) error('UNKNOWN_PERSONA', 'Expected a persona from PERSONA_CATALOG.');
  if (!isSessionId(submission?.sessionId)) {
    error('INVALID_SESSION_ID', 'Expected a non-empty review sessionId without surrounding whitespace.');
  }
  if (submission?.isolated !== true) {
    error('NON_ISOLATED_SESSION', 'Each review requires its own isolated session.');
  }
  if (submission?.evidenceSource !== 'synthetic-persona' && submission?.evidenceSource !== 'human-playtest') {
    error('INVALID_EVIDENCE_SOURCE', 'Expected synthetic-persona or human-playtest.');
  }
  if (!['recommended', 'mixed', 'not-recommended'].includes(submission?.verdict)) {
    error('INVALID_VERDICT', 'Expected recommended, mixed or not-recommended.');
  }
  const validDuration = Number.isFinite(submission?.playDurationSec) && submission.playDurationSec > 0;
  if (!validDuration) {
    error('INVALID_PLAY_DURATION', 'Expected positive finite playDurationSec.');
  }
  const quit = submission?.quitPoint;
  if (typeof submission?.completed !== 'boolean') {
    error('INVALID_COMPLETION', 'Expected a boolean completed flag.');
  } else if (!submission.completed && !quit) {
    error('MISSING_QUIT_POINT', 'Incomplete sessions require a quitPoint.');
  } else if (quit !== undefined && (submission.completed || !validDuration || !Number.isFinite(quit?.atSec) ||
    quit.atSec < 0 || quit.atSec > submission.playDurationSec || !hasText(quit.reason) || !isEvidence(quit.evidence))) {
    error('INVALID_QUIT_POINT', 'Only incomplete sessions may report a quit, with a time inside the session, a reason and evidence.');
  }
  for (const key of ['bestMoment', 'worstOrBoringMoment', 'exploitOrConfusion'] as const) {
    if (!hasText(submission?.facts?.[key])) {
      error('EMPTY_REQUIRED_FACT', `Required fact "${key}" cannot be empty.`);
    }
  }

  const domains = {} as Record<EvaluationDomainId, DomainReviewEntry>;
  const rawDomains = submission?.domains;
  if (rawDomains && Object.keys(rawDomains).some((id) => !EVALUATION_DOMAIN_IDS.includes(id as EvaluationDomainId))) {
    error('INVALID_DOMAIN_ENTRY', 'Unexpected evaluation domain.');
  }
  for (const domain of EVALUATION_DOMAIN_IDS) {
    const entry = rawDomains?.[domain];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      error('MISSING_DOMAIN', `Missing required evaluation domain "${domain}".`, domain);
      domains[domain] = { score: 'uncovered', summary: '', evidence: [], uncoveredReason: 'missing-domain' };
      downgradedDomains.push(domain);
      continue;
    }
    const { score, reach } = entry;
    const summary = typeof entry.summary === 'string' ? entry.summary.trim() : '';
    const numeric = isBarsRating(score);
    if (typeof entry.summary !== 'string' || (!summary && (numeric || !hasText(entry.uncoveredReason))) ||
      (entry.uncoveredReason !== undefined && typeof entry.uncoveredReason !== 'string') ||
      (entry.fact !== undefined && typeof entry.fact !== 'string') ||
      (entry.preference !== undefined && typeof entry.preference !== 'string') ||
      (entry.rootCause !== undefined && !hasText(entry.rootCause)) ||
      (reach !== undefined && !['unreached', 'observed', 'operated', 'verified'].includes(reach))) {
      error('INVALID_DOMAIN_ENTRY', 'Expected a summary or missing-coverage reason, valid text fields and a known reach stage.', domain);
    }
    let evidence = entry.evidence;
    if (!Array.isArray(evidence) || !evidence.every(isEvidence)) {
      error('INVALID_EVIDENCE', 'Expected an array of valid evidence references.', domain);
      evidence = Array.isArray(evidence) ? evidence.filter(isEvidence) : [];
    }

    let reason: string | undefined;
    if (!numeric && score !== 'uncovered' && score !== 'not-applicable') {
      error('INVALID_BARS_SCORE', 'Expected integer 1..5, uncovered or not-applicable.', domain);
      reason = 'invalid-bars-score';
    } else if (numeric && reach === 'unreached') {
      error('INVALID_DOMAIN_ENTRY', 'Unreached domains cannot be scored.', domain);
      reason = 'unreached';
    } else if (numeric && !evidence.length) {
      error('MISSING_EVIDENCE', 'Score downgraded to uncovered because no valid evidence was supplied.', domain);
      reason = 'missing-evidence';
    } else if (numeric && domain === 'audio-soundscape' && !evidence.some((ref) => ref.kind === 'audio-envelope')) {
      error('AUDIO_EVIDENCE_UNVERIFIED', 'Audio scores require audio-envelope evidence.', domain);
      reason = 'missing-audio-evidence';
    } else if ((score === 1 || score === 5) && summary.replace(/\s+/g, '').length < 8) {
      issues.push({
        code: 'WEAK_EXTREME_JUSTIFICATION', severity: 'warn', personaId, domain,
        message: `Extreme score BARS=${score} on "${domain}" should include a specific justification (>= 8 chars).`,
      });
    }
    if (reason) downgradedDomains.push(domain);
    domains[domain] = reason
      ? { ...entry, summary, evidence, score: 'uncovered', uncoveredReason: reason }
      : { ...entry, summary, evidence };
  }

  const vetoes = Array.isArray(submission?.vetoTriggered) ? submission.vetoTriggered : [];
  if (!Array.isArray(submission?.vetoTriggered) || new Set(vetoes).size !== vetoes.length) {
    error('INVALID_VETO_LIST', 'Expected an array of distinct veto IDs.');
  }
  for (const triggerId of vetoes) {
    const trigger = persona?.vetoTriggers.find((t) => t.id === triggerId);
    if (!trigger) {
      error('UNKNOWN_VETO_TRIGGER', 'Veto ID must be declared by this persona.');
      continue;
    }
    const { score } = domains[trigger.domain];
    if (score !== 1 && score !== 2) {
      error('UNGROUNDED_VETO', `Veto "${trigger.id}" requires an evidenced BARS 1 or 2 in its own domain.`, trigger.domain);
    }
  }
  if (vetoes.length && submission.verdict === 'recommended') {
    error('VETO_VERDICT_CONFLICT', 'A review with vetoes cannot recommend the game.');
  }

  const normalized = { ...submission, domains, vetoTriggered: vetoes };
  const valid = !issues.some((issue) => issue.severity === 'error');
  return { valid, normalized, issues, downgradedDomains };
}
