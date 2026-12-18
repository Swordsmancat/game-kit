export {
  CJK_PATTERN,
  DEFAULT_ANTI_AI_SLOP_RULES,
  evaluateVocabularyRules,
  lintVocabulary,
  scanSourceStrings,
  type ExtractedSourceText,
  type ScanSourceStringsOptions,
  type StaleAllowEntry,
  type VocabularyAllowEntry,
  type VocabularyBannedRule,
  type VocabularyLintResult,
  type VocabularyViolation,
} from './vocabulary';

export {
  auditUiCraft,
  seedInitialSettings,
  verifySceneVisuals,
  waitVisualsReady,
  type PlaywrightPageLike,
  type SceneVisualGuardOptions,
  type SceneVisualGuardReport,
  type UiCraftAuditOptions,
  type UiCraftAuditReport,
  type UiCraftIssue,
  type WaitVisualsOptions,
} from './e2e';
