export {
  COMPANION_PLUGIN_ID,
  applyCompanionPlacementPreset,
  clampCompanionDockLayout,
  computeCompanionBounds,
  computeCompanionTargetFps,
  computeCompanionWorkAreaBounds,
  createCompanionClickThroughController,
  createCompanionPreloadExtension,
  isValidCompanionDockEdge,
  isValidCompanionPlacementPreset,
  registerCompanionIpc,
  type CompanionClickThroughController,
  type CompanionClickThroughControllerOptions,
  type CompanionDisplayInfo,
  type CompanionDockEdge,
  type CompanionIdleThrottleInput,
  type CompanionIpcHandlers,
  type CompanionLayoutClampOptions,
  type CompanionLayoutGeo,
  type CompanionLayoutPatch,
  type CompanionLayoutState,
  type CompanionPlacementPreset,
  type CompanionPreloadApi,
  type CompanionTrayConfig,
  type CompanionTrayMenuItem,
  type CompanionWindowBounds,
  type CompanionWindowConfig,
  type CompanionWindowMode,
  type CompanionWorkArea,
} from './companion';

export { resolveBuildChannel, type ResolveChannelOptions } from './channel';

export {
  DEFAULT_IPC_PREFIX,
  type DesktopHostPlugin,
  type DesktopIpcMainLike,
  type DesktopIpcSyncEvent,
  type DesktopPluginCleanup,
  type DesktopPluginContext,
  type PreloadIpcRendererLike,
  type PreloadPluginContext,
  type PreloadPluginExtension,
} from './desktopPlugin';

export {
  applyWindowDisplayState,
  needsWindowRecreate,
  normalizeDisplayPatch,
  persistDisplayPrefs,
  readDisplayPrefs,
} from './displayController';

export type { DesktopHostConfig, DesktopWindowConfig } from './hostApp';

export {
  mountDesktopPlugins,
  registerCoreDesktopIpc,
  type CoreIpcOptions,
  type MountDesktopPluginsOptions,
  type MountedDesktopPlugins,
} from './ipcCore';

export { createHostPreloadBridge, type CreateHostPreloadOptions } from './preloadCore';

export { createUserDataStore, type UserDataStore, type UserDataStoreOptions } from './userDataStore';
