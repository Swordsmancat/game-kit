export {
  createInputFocusStack,
  createSceneManager,
  type InputFocusStack,
  type InputIntentHandler,
  type InputLayerOptions,
  type SceneCleanup,
  type SceneContext,
  type SceneDefinition,
  type SceneManager,
} from './sceneInput';

export {
  createEventPlaybackQueue,
  createFixedStepClock,
  type EventPlaybackQueue,
  type FixedStepAdvanceResult,
  type FixedStepClock,
  type FixedStepClockOptions,
  type PlaybackEntry,
} from './clockPlayback';

export {
  createResourceRegistry,
  type ResourceDescriptor,
  type ResourceRegistry,
  type ResourceRegistryStats,
  type ResourceScope,
} from './resourceScope';

export {
  createVersionedSaveStore,
  type SaveEnvelope,
  type SaveEnvelopeStatus,
  type SaveLoadResult,
  type SaveMigrationFn,
  type VersionedSaveStore,
  type VersionedSaveStoreOptions,
} from './versionedSave';

export {
  parseRepro,
  replayRepro,
  serializeRepro,
  type ReproCheckpoint,
  type ReproDivergence,
  type ReproRecord,
  type ReproReducer,
  type ReproReplayResult,
  type ReproStep,
} from './repro';

export {
  validateContentPack,
  type AssetFieldRule,
  type ContentIssueCode,
  type ContentPackSpec,
  type ContentValidationIssue,
  type ContentValidationReport,
  type CrossRefRule,
  type DependencyFieldRule,
  type I18nFieldRule,
} from './contentValidator';

export {
  runBatchSimulation,
  type BatchAnomalyRecord,
  type BatchSimOptions,
  type BatchSimReport,
  type MetricSummary,
} from './batchSim';

export {
  validateAssetManifest,
  type Asset2DMetadata,
  type Asset3DMetadata,
  type AssetKind,
  type AssetManifestIssue,
  type AssetManifestReport,
  type AssetProvenanceEntry,
  type AssetProvenanceManifest,
  type ValidateAssetManifestOptions,
} from './assetManifest';
