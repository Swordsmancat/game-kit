import type {
  AudienceTier,
  GenreMixId,
  PanelRosterPreset,
  PersonaId,
  PersonaPanelReport,
  ValidatedPersonaReview,
} from '@game-kit/sim-tools';

export type PanelPhase = 'shared' | 'blind' | 'guided';
export interface PanelRole {
  readonly model: string;
  readonly effort: 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
}
export interface BehavioralCheck {
  readonly id: string;
  readonly kind: 'fix' | 'protect';
  readonly personaIds: readonly PersonaId[];
  readonly criterion: string;
}
export interface PanelProtocol {
  readonly mode: 'quick' | 'focused' | 'full';
  readonly view: 'raw' | 'grid' | 'zoom';
  readonly checks?: readonly BehavioralCheck[];
  readonly focus: string;
  readonly budget: number;
  readonly concurrency: number;
  readonly roles: Readonly<Record<'play' | 'review' | 'analysis', PanelRole>>;
  readonly clock?: { readonly time: string; readonly resource: string };
}
export interface FeedbackItem {
  readonly id: string;
  readonly rootCause: string;
  readonly category: string;
  readonly title: string;
  readonly rank?: 'P0' | 'P1' | 'P2';
  readonly action: string;
  readonly acceptance: string;
  readonly counterexample: string;
  readonly personaIds: readonly PersonaId[];
  readonly domains: readonly string[];
  readonly evidence: readonly { readonly personaId: PersonaId | null; readonly domain: string | null; readonly fact: string;
    readonly ref?: string; readonly stepIndex?: number }[];
}
export interface PanelTimings {
  readonly captureSpanMs: number | null;
  readonly inputGap: { readonly n: number; readonly medianMs: number | null; readonly p90Ms: number | null };
  readonly response: PanelTimings['inputGap'];
  readonly failures: number;
  readonly quality: { readonly judged: number; readonly misread: number; readonly misclick: number; readonly errorRate: number | null };
  readonly usage: Readonly<Record<keyof PanelProtocol['roles'], { readonly requests: number; readonly costUsd: number | null;
    readonly costUsdReported: number; readonly inputTokens: number | null; readonly outputTokens: number | null }>>;
  readonly clocks: readonly { readonly personaId: PersonaId; readonly controllerMs: number | null; readonly waitsMs: number | null;
    readonly gameMs: number | null; readonly resourceChange: number | null; readonly observed: number }[];
}
export type PanelConditions = Record<'build' | 'platform' | 'scenario' | 'seed' | 'model' | 'prompt', string>;
export interface PanelTrial {
  readonly panelDir: string;
  readonly phase?: PanelPhase;
  readonly round?: number;
  readonly forkFile?: string;
  readonly repoRoot?: string;
}
export interface PanelRun {
  readonly concurrency?: number;
  readonly runtime?: PanelRole;
  readonly reviewRuntime?: PanelRole;
  readonly personaId: PersonaId;
  readonly sessionId: string;
  readonly trajectoryId: string;
  readonly durationMs: number;
  readonly stopReason: string;
  readonly stopDetail?: string;
  readonly captureError?: string;
  readonly independent: boolean;
  readonly stages: readonly string[];
  readonly actions: number;
  readonly waits: number;
  readonly moves: number;
}
export interface PanelIssue {
  readonly code: string;
  readonly message: string;
  readonly personaId: string;
  readonly severity: 'warn' | 'error';
}

export interface InitPersonaPanelOptions {
  readonly mode?: PanelProtocol['mode'];
  readonly view?: PanelProtocol['view'];
  readonly plan?: { readonly issues: readonly BehavioralCheck[] };
  readonly focus?: string;
  readonly budget?: number;
  readonly concurrency?: number;
  readonly clock?: PanelProtocol['clock'];
  readonly personaIds?: readonly PersonaId[];
  readonly roles?: Partial<PanelProtocol['roles']>;
  readonly genreId: GenreMixId;
  readonly preset?: PanelRosterPreset;
  readonly includePersonas?: readonly PersonaId[];
  readonly label?: string;
  readonly conditions?: Partial<PanelConditions>;
  readonly notApplicable?: Partial<Record<import('@game-kit/sim-tools').EvaluationDomainId, string>>;
  readonly sharedRunDir?: string | null;
  readonly outRoot?: string;
  readonly repoRoot?: string;
}

export interface InitPersonaPanelResult {
  readonly protocol?: PanelProtocol;
  readonly panelDir: string;
  readonly panelPath: string;
  readonly panelId: string;
  readonly genreId: GenreMixId;
  readonly preset: PanelRosterPreset | 'custom';
  readonly roster: ReadonlyArray<{
    readonly personaId: PersonaId;
    readonly tier: AudienceTier;
    readonly originalWeight: number;
    readonly normalizedWeight: number;
  }>;
  readonly briefFiles: Readonly<Record<string, { readonly json: string; readonly md: string; readonly explore: string }>>;
  readonly reviewsDir: string;
}

export interface AttachPersonaRunOptions extends PanelTrial {
  readonly personaId: PersonaId;
  readonly runDir?: string | null;
  readonly playtestRecordPath?: string | null;
}

export interface AttachPersonaRunResult {
  readonly packet: string;
  readonly reviewsDir: string;
  readonly phase: PanelPhase;
  readonly round: number;
  readonly panelDir: string;
  readonly personaId: PersonaId;
  readonly attachment: {
    readonly runDir?: string;
    readonly playtestRecordPath?: string;
  };
}

export interface ValidatePanelReviewsResult {
  readonly issues: readonly PanelIssue[];
  readonly runs: readonly PanelRun[];
  readonly ok: boolean;
  readonly count: number;
  readonly results: ReadonlyArray<
    Omit<ValidatedPersonaReview, 'issues'> & {
      readonly issues: readonly PanelIssue[];
      readonly file: string;
      readonly personaId: string;
    }
  >;
}

export interface AggregateAndRenderPanelResult {
  readonly panelDir: string;
  readonly reportPath: string;
  readonly htmlPath: string;
  readonly report: Omit<PersonaPanelReport, 'validationIssues'> & {
    readonly scope: 'panel' | 'targeted';
    readonly protocol?: PanelProtocol;
    readonly analysisRuntime?: PanelRole;
    readonly analysis?: string;
    readonly timing: PanelTimings;
    readonly feedback: Readonly<Record<'tasks' | 'protect' | 'preferences' | 'gaps' | 'collection', readonly FeedbackItem[]>>;
    readonly validationIssues: readonly PanelIssue[];
    readonly counts: { reviews: number; captures: number; independent: number; humans: number };
    readonly repeatedInputs: readonly (readonly PersonaId[])[];
    readonly submitted: number;
    readonly phase: PanelPhase;
    readonly round: number;
    readonly conditions: PanelConditions;
    readonly runs: readonly PanelRun[];
  };
}

export function loadPersonasModule(repoRoot?: string): Promise<typeof import('@game-kit/sim-tools')>;
export function initPersonaPanel(options: InitPersonaPanelOptions): Promise<InitPersonaPanelResult>;
export function attachPersonaRun(options: AttachPersonaRunOptions): AttachPersonaRunResult;
export function validatePanelReviews(options: PanelTrial & { readonly reviewFile?: string | null }): Promise<ValidatePanelReviewsResult>;
export function aggregateAndRenderPersonaPanel(options: PanelTrial): Promise<AggregateAndRenderPanelResult>;
