import { app, BrowserWindow, ipcMain, Menu } from 'electron';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  DEFAULT_HOST_GLOBAL_KEY,
  DEFAULT_RESOLUTION,
  DEFAULT_WINDOW_MODE,
  normalizeResolution,
  type DisplayPrefs,
  type ResolutionBounds,
  type WindowMode,
} from '@game-kit/core';
import { DEFAULT_IPC_PREFIX, type DesktopHostPlugin } from './desktopPlugin';
import {
  applyWindowDisplayState,
  needsWindowRecreate,
  persistDisplayPrefs,
  readDisplayPrefs,
} from './displayController';
import { mountDesktopPlugins, registerCoreDesktopIpc, type MountedDesktopPlugins } from './ipcCore';
import { createUserDataStore, type UserDataStore } from './userDataStore';

export interface DesktopWindowConfig {
  readonly title: string;
  readonly preloadPath: string;
  readonly distIndexPath: string;
  readonly minWidth?: number;
  readonly minHeight?: number;
  readonly backgroundColor?: string;
  readonly defaultDisplay?: DisplayPrefs;
  readonly resolutionBounds?: ResolutionBounds;
  readonly hideMenu?: boolean;
  /** Env var specifying a Vite dev server URL (default: `'ELECTRON_DEV_URL'`). */
  readonly devUrlEnvVar?: string;
}

export interface DesktopHostConfig {
  readonly appId: string;
  readonly channel: string;
  readonly window: DesktopWindowConfig;
  /** Storage key where display settings (`windowMode` / `resolution`) are persisted. Default: `'settings.v1'`. */
  readonly settingsStorageKey?: string;
  /** Maps logical storage keys to dedicated files inside `userData`. */
  readonly storageSlots?: Readonly<Record<string, string>>;
  /** Extra KV file name for non-dedicated keys when `strictStorageAllowlist` is false. */
  readonly extraStorageFile?: string;
  /** Restrict renderer storage access strictly to `storageSlots`. Default: `true` when slots are declared. */
  readonly strictStorageAllowlist?: boolean;
  /** IPC channel prefix shared with preload (`default: 'gk'`). */
  readonly ipcPrefix?: string;
  /** Global key exposed by preload (used by default smoke test probe). Default: `'__GAME_KIT_HOST__'`. */
  readonly hostGlobalKey?: string;
  /** Env var overriding Electron's `userData` directory. Default: `'GAME_KIT_USER_DATA_DIR'`. */
  readonly userDataDirEnvVar?: string;
  /** Env var for automated smoke launch & exit (milliseconds). Default: `'GAME_KIT_SMOKE_QUIT_MS'`. */
  readonly smokeQuitEnvVar?: string;
  /** Optional custom JS expression evaluated in the renderer during smoke runs. */
  readonly smokeProbeExpression?: string;
  /** Root directory passed to plugins for locating bundled assets/SDKs. Defaults to parent of `distIndexPath`. */
  readonly appRootDir?: string;
  /** Optional main-process plugins (e.g. `@game-kit/plugin-steam`). */
  readonly plugins?: readonly DesktopHostPlugin[];
  readonly log?: (message: string) => void;
}

/**
 * Boots the Electron desktop shell:
 * 1. Enforces single-instance lock
 * 2. Opens atomic `UserDataStore` and registers core storage + display IPC
 * 3. Mounts all opted-in `DesktopHostPlugin`s
 * 4. Manages framed/frameless window creation, fullscreen shortcuts (`F11` / `Alt+Enter`), and resize persistence
 */
export function startDesktopHost(config: DesktopHostConfig): void {
  const ipcPrefix = config.ipcPrefix ?? DEFAULT_IPC_PREFIX;
  const hostGlobalKey = config.hostGlobalKey ?? DEFAULT_HOST_GLOBAL_KEY;
  const settingsKey = config.settingsStorageKey ?? 'settings.v1';
  const userDataEnv = config.userDataDirEnvVar ?? 'GAME_KIT_USER_DATA_DIR';
  const smokeEnv = config.smokeQuitEnvVar ?? 'GAME_KIT_SMOKE_QUIT_MS';
  const devUrlEnv = config.window.devUrlEnvVar ?? 'ELECTRON_DEV_URL';
  const baseLog = config.log ?? ((msg: string) => console.warn(msg));
  const writeDiagnosticLine = (msg: string): void => {
    try {
      const dir = app.getPath('userData');
      mkdirSync(dir, { recursive: true });
      appendFileSync(join(dir, 'diagnostics.log'), `[${new Date().toISOString()}] ${msg}\n`, 'utf8');
    } catch {
      // Never crash desktop boot if log dir is read-only.
    }
  };
  const log = (msg: string): void => {
    baseLog(msg);
    writeDiagnosticLine(msg);
  };
  const defaultDisplay: DisplayPrefs = config.window.defaultDisplay ?? {
    windowMode: DEFAULT_WINDOW_MODE,
    resolution: { ...DEFAULT_RESOLUTION },
  };

  const userDataOverride = process.env[userDataEnv]?.trim();
  if (userDataOverride) {
    app.setPath('userData', userDataOverride);
  }

  let mainWindow: BrowserWindow | null = null;
  let dataStore: UserDataStore | null = null;
  let mountedPlugins: MountedDesktopPlugins | null = null;
  let displayPrefs: DisplayPrefs = defaultDisplay;
  let windowIsFrameless = false;
  let preFullscreenMode: WindowMode = defaultDisplay.windowMode;
  let recreatingWindow = false;

  const notifyDisplayChanged = (): void => {
    const win = mainWindow;
    if (!win || win.isDestroyed() || recreatingWindow) return;
    win.webContents.send(`${ipcPrefix}:display:changed`, displayPrefs, settingsKey);
  };

  const applyDisplayPatch = (patch: Partial<DisplayPrefs>): void => {
    const next: DisplayPrefs = {
      windowMode: patch.windowMode ?? displayPrefs.windowMode,
      resolution: patch.resolution ?? displayPrefs.resolution,
    };
    const needRecreate = mainWindow !== null && needsWindowRecreate(next.windowMode, windowIsFrameless);
    if (next.windowMode !== 'fullscreen') preFullscreenMode = next.windowMode;
    displayPrefs = next;

    if (!mainWindow || mainWindow.isDestroyed()) {
      persistDisplayPrefs(dataStore, settingsKey, patch);
      return;
    }
    persistDisplayPrefs(dataStore, settingsKey, patch);
    if (needRecreate) {
      if (recreatingWindow) return;
      recreatingWindow = true;
      mainWindow = createWindow(next, mainWindow);
    } else {
      applyWindowDisplayState(mainWindow, next);
      notifyDisplayChanged();
    }
  };

  const createWindow = (prefs: DisplayPrefs, replacing: BrowserWindow | null = null): BrowserWindow => {
    const frameless = prefs.windowMode === 'borderless';
    const win = new BrowserWindow({
      width: prefs.resolution.width,
      height: prefs.resolution.height,
      useContentSize: true,
      minWidth: config.window.minWidth ?? 1280,
      minHeight: config.window.minHeight ?? 720,
      frame: !frameless,
      backgroundColor: config.window.backgroundColor ?? '#050609',
      show: false,
      title: config.window.title,
      webPreferences: {
        preload: config.window.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    windowIsFrameless = frameless;

    win.on('closed', () => {
      if (mainWindow === win) mainWindow = null;
    });

    let readyToShow = false;
    let didFinishLoad = !replacing;
    const finishPresentation = (): void => {
      if (!readyToShow || !didFinishLoad || win.isDestroyed()) return;
      if (!process.env[smokeEnv]) {
        win.show();
      }
      applyWindowDisplayState(win, displayPrefs);
      if (replacing && !replacing.isDestroyed()) {
        replacing.destroy();
      }
      if (recreatingWindow) {
        recreatingWindow = false;
        notifyDisplayChanged();
      }
    };

    win.once('ready-to-show', () => {
      readyToShow = true;
      finishPresentation();
    });
    if (replacing) {
      win.webContents.once('did-finish-load', () => {
        didFinishLoad = true;
        finishPresentation();
      });
    }

    win.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      if (input.key === 'F11' || (input.key === 'Enter' && input.alt)) {
        event.preventDefault();
        applyDisplayPatch({
          windowMode: displayPrefs.windowMode === 'fullscreen' ? preFullscreenMode : 'fullscreen',
        });
      }
    });

    let resizePersistTimer: ReturnType<typeof setTimeout> | undefined;
    win.on('resize', () => {
      if (displayPrefs.windowMode !== 'windowed' || win.isFullScreen() || win.isMaximized()) return;
      if (resizePersistTimer !== undefined) clearTimeout(resizePersistTimer);
      resizePersistTimer = setTimeout(() => {
        if (win.isDestroyed() || displayPrefs.windowMode !== 'windowed') return;
        if (win.isFullScreen() || win.isMaximized()) return;
        const [width, height] = win.getContentSize();
        const resolution = normalizeResolution({ width, height }, config.window.resolutionBounds);
        if (!resolution) return;
        if (resolution.width === displayPrefs.resolution.width && resolution.height === displayPrefs.resolution.height) return;
        displayPrefs = { ...displayPrefs, resolution };
        persistDisplayPrefs(dataStore, settingsKey, { resolution });
        notifyDisplayChanged();
      }, 400);
    });

    const devUrl = process.env[devUrlEnv]?.trim();
    if (devUrl) {
      void win.loadURL(devUrl);
    } else {
      void win.loadFile(config.window.distIndexPath);
    }

    const smokeQuitMs = Number(process.env[smokeEnv] ?? '');
    if (Number.isFinite(smokeQuitMs) && smokeQuitMs > 0) {
      const probeExpr =
        config.smokeProbeExpression ??
        `(() => ({ hasHost: Boolean(window[${JSON.stringify(hostGlobalKey)}]), plugins: Object.keys(window[${JSON.stringify(hostGlobalKey)}]?.plugins ?? {}), children: document.querySelector("#app")?.childElementCount ?? 0 }))()`;
      win.webContents.once('did-finish-load', () => {
        setTimeout(() => {
          void win.webContents
            .executeJavaScript(probeExpr)
            .then((info) => {
              console.log('[desktop-host:smoke]', JSON.stringify(info));
            })
            .finally(() => {
              app.quit();
            });
        }, smokeQuitMs);
      });
    }

    return win;
  };

  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  void app.whenReady().then(async () => {
    if (config.window.hideMenu !== false) {
      Menu.setApplicationMenu(null);
    }

    const userDataDir = app.getPath('userData');
    log(`[desktop-host] startup appId=${config.appId} channel=${config.channel} userData=${userDataDir}`);
    const dedicatedFiles: Record<string, string> = {
      [settingsKey]: 'settings.json',
      ...(config.storageSlots ?? {}),
    };
    dataStore = createUserDataStore({
      baseDir: userDataDir,
      dedicatedFiles,
      extraFileName: config.extraStorageFile,
      strictAllowlist: config.strictStorageAllowlist ?? true,
    });

    registerCoreDesktopIpc({
      ipcMain,
      store: dataStore,
      ipcPrefix,
      resolutionBounds: config.window.resolutionBounds,
      onApplyDisplay: applyDisplayPatch,
    });

    mountedPlugins = await mountDesktopPlugins({
      appId: config.appId,
      channel: config.channel,
      ipcPrefix,
      ipcMain,
      store: dataStore,
      resourcesPath: process.resourcesPath,
      appRootDir: config.appRootDir ?? join(dirname(config.window.distIndexPath), '..'),
      getWindow: () => mainWindow,
      log,
      plugins: config.plugins ?? [],
    });

    displayPrefs = readDisplayPrefs(dataStore, settingsKey, defaultDisplay, config.window.resolutionBounds);
    preFullscreenMode = displayPrefs.windowMode === 'fullscreen' ? 'windowed' : displayPrefs.windowMode;

    mainWindow = createWindow(displayPrefs);
  });

  app.on('will-quit', () => {
    log(`[desktop-host] shutdown appId=${config.appId} channel=${config.channel}`);
    void mountedPlugins?.shutdown();
    mountedPlugins = null;
  });

  app.on('window-all-closed', () => {
    if (recreatingWindow) return;
    app.quit();
  });
}
