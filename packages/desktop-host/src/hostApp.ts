import { app, BrowserWindow, ipcMain, Menu, nativeImage, screen, Tray } from 'electron';
import { appendFileSync, existsSync, mkdirSync } from 'node:fs';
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
import {
  COMPANION_PLUGIN_ID,
  computeCompanionBounds,
  registerCompanionIpc,
  type CompanionDockEdge,
  type CompanionWindowConfig,
} from './companion';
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
  /** Optional transparent, always-on-top, click-through desktop companion shell configuration. */
  readonly companion?: CompanionWindowConfig;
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
  let tray: Tray | null = null;
  let removeMetricsListener: (() => void) | null = null;
  let dataStore: UserDataStore | null = null;
  let mountedPlugins: MountedDesktopPlugins | null = null;
  let displayPrefs: DisplayPrefs = defaultDisplay;
  let windowIsFrameless = false;
  let preFullscreenMode: WindowMode = defaultDisplay.windowMode;
  let recreatingWindow = false;
  const companionCfg = config.window.companion?.enabled ? config.window.companion : null;
  let companionDock: CompanionDockEdge = companionCfg?.dock ?? 'bottom';
  let companionThicknessPx: number | undefined = companionCfg?.stripThicknessPx;

  const applyCompanionBounds = (win: BrowserWindow): void => {
    if (!companionCfg || win.isDestroyed()) return;
    const workArea = screen.getPrimaryDisplay().workArea;
    const bounds = computeCompanionBounds(workArea, {
      ...companionCfg,
      dock: companionDock,
      stripThicknessPx: companionThicknessPx,
    });
    win.setBounds(bounds, false);
  };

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
    const isCompanion = Boolean(companionCfg);
    const companionBounds = isCompanion
      ? computeCompanionBounds(screen.getPrimaryDisplay().workArea, {
          ...companionCfg!,
          dock: companionDock,
          stripThicknessPx: companionThicknessPx,
        })
      : null;
    const frameless = isCompanion || prefs.windowMode === 'borderless';
    const win = new BrowserWindow({
      width: companionBounds ? companionBounds.width : prefs.resolution.width,
      height: companionBounds ? companionBounds.height : prefs.resolution.height,
      ...(companionBounds ? { x: companionBounds.x, y: companionBounds.y } : {}),
      useContentSize: !isCompanion,
      minWidth: isCompanion ? 120 : (config.window.minWidth ?? 1280),
      minHeight: isCompanion ? 80 : (config.window.minHeight ?? 720),
      frame: !frameless,
      transparent: isCompanion,
      hasShadow: !isCompanion,
      resizable: !isCompanion,
      skipTaskbar: isCompanion ? companionCfg!.skipTaskbar !== false : false,
      alwaysOnTop: isCompanion ? companionCfg!.alwaysOnTop !== false : false,
      ...(isCompanion ? {} : { backgroundColor: config.window.backgroundColor ?? '#050609' }),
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
    if (isCompanion) {
      if (companionCfg!.alwaysOnTop !== false) {
        win.setAlwaysOnTop(true, 'floating');
      }
      if (companionCfg!.clickThroughByDefault !== false) {
        win.setIgnoreMouseEvents(true, { forward: true });
      }
    }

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
      if (isCompanion) {
        applyCompanionBounds(win);
      } else {
        applyWindowDisplayState(win, displayPrefs);
      }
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

    if (!isCompanion) {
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
    }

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

    const onDisplayMetricsChanged = (): void => {
      if (mainWindow && !mainWindow.isDestroyed()) applyCompanionBounds(mainWindow);
    };

    if (companionCfg) {
      registerCompanionIpc({
        ipcMain,
        ipcPrefix,
        onSetClickThrough(ignore, forward) {
          if (!mainWindow || mainWindow.isDestroyed()) return false;
          mainWindow.setIgnoreMouseEvents(ignore, ignore ? { forward } : undefined);
          return true;
        },
        onSetAlwaysOnTop(alwaysOnTop) {
          if (!mainWindow || mainWindow.isDestroyed()) return false;
          mainWindow.setAlwaysOnTop(alwaysOnTop, alwaysOnTop ? 'floating' : 'normal');
          return true;
        },
        onSetDock(dock, thickness) {
          companionDock = dock;
          if (thickness !== undefined) companionThicknessPx = thickness;
          if (!mainWindow || mainWindow.isDestroyed()) return false;
          applyCompanionBounds(mainWindow);
          return true;
        },
        onQuit() {
          app.quit();
        },
      });
      screen.on('display-metrics-changed', onDisplayMetricsChanged);
      removeMetricsListener = () => screen.off('display-metrics-changed', onDisplayMetricsChanged);

      if (companionCfg.tray?.enabled) {
        const icon =
          companionCfg.tray.iconPath && existsSync(companionCfg.tray.iconPath)
            ? nativeImage.createFromPath(companionCfg.tray.iconPath)
            : nativeImage.createEmpty();
        tray = new Tray(icon);
        tray.setToolTip(companionCfg.tray.tooltip ?? config.window.title);
        const sendTrayAction = (actionId: string): void => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send(`${ipcPrefix}:${COMPANION_PLUGIN_ID}:tray-action`, actionId);
          }
        };
        tray.on('click', () => sendTrayAction('tray:click'));
        const items = companionCfg.tray.menuItems ?? [
          { id: 'toggle-hud', label: 'Toggle HUD' },
          { id: 'sep-1', type: 'separator' },
          { id: 'quit', label: 'Quit' },
        ];
        tray.setContextMenu(
          Menu.buildFromTemplate(
            items.map((item) =>
              item.type === 'separator'
                ? { type: 'separator' as const }
                : {
                    label: item.label ?? item.id,
                    click: () => {
                      if (item.id === 'quit') app.quit();
                      else sendTrayAction(item.id);
                    },
                  },
            ),
          ),
        );
      }
    }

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
    removeMetricsListener?.();
    removeMetricsListener = null;
    if (tray) {
      tray.destroy();
      tray = null;
    }
    void mountedPlugins?.shutdown();
    mountedPlugins = null;
  });

  app.on('window-all-closed', () => {
    if (recreatingWindow) return;
    app.quit();
  });
}
