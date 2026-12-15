export {
  DEFAULT_RESOLUTION,
  DEFAULT_RESOLUTION_BOUNDS,
  DEFAULT_WINDOW_MODE,
  RESOLUTION_PRESETS,
  normalizeResolution,
  normalizeWindowMode,
  parseResolutionKey,
  resolutionKey,
  type DisplayPrefs,
  type Resolution,
  type ResolutionBounds,
  type WindowMode,
} from './display';

export {
  DEFAULT_HOST_GLOBAL_KEY,
  activeStorage,
  getHostBridge,
  getHostPluginApi,
  type GameHostBridge,
  type HostDisplayBridge,
} from './hostBridge';

export {
  createGameHost,
  createServiceToken,
  type DisposeFn,
  type GameHost,
  type GameHostOptions,
  type GamePlugin,
  type GamePluginContext,
  type ServiceToken,
} from './plugin';

export {
  clampInt,
  clampNumber,
  createSettingsStore,
  isRecord,
  readBoolean,
  type SettingsStore,
  type SettingsStoreOptions,
} from './settings';

export {
  createMemoryStorage,
  createNamespacedStorage,
  type HostStorageBridge,
} from './storage';

export { Rng, mixSeed } from './rng';

export { withTimeout } from './timeout';
