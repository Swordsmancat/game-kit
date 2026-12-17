export {
  CJK_PATTERN,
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
  seedInitialSettings,
  verifySceneVisuals,
  waitVisualsReady,
  type PlaywrightPageLike,
  type SceneVisualGuardOptions,
  type SceneVisualGuardReport,
  type WaitVisualsOptions,
} from './e2e';
