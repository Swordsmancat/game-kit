import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, screen, Tray } from 'electron';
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
  applyCompanionPlacementPreset,
  clampCompanionDockLayout,
  computeCompanionBounds,
  computeCompanionWorkAreaBounds,
  registerCompanionIpc,
  type CompanionDisplayInfo,
  type CompanionDockEdge,
  type CompanionLayoutGeo,
  type CompanionLayoutPatch,
  type CompanionLayoutState,
  type CompanionPlacementPreset,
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
  const companionWorkAreaMode = companionCfg?.windowMode === 'workarea';
  const companionLayoutKey = companionCfg?.layoutStorageKey ?? 'companion.layout.v1';
  const companionClampOpts = {
    minStripWidth: companionCfg?.minStripWidth ?? 480,
    aspectRatio: companionCfg?.aspectRatio ?? 4,
  };
  let companionDock: CompanionDockEdge = companionCfg?.dock ?? 'bottom';
  let companionThicknessPx: number | undefined = companionCfg?.stripThicknessPx;
  // Click-through lock always boots unlocked so users never get stuck with an unresponsive overlay.
  let companionClickThroughLocked = false;
  let lastCompanionIgnoreMouse: boolean | null = null;
  let lastCompanionWinSig = '';
  let companionLayoutState: CompanionLayoutState = {
    displayId: null,
    stripW: 1280,
    anchorX: 0,
    anchorBottomY: 1040,
    initialized: false,
  };

  const resolveCompanionDisplay = (targetDisplayId?: number | null) => {
    const all = screen.getAllDisplays();
    const wantedId = targetDisplayId ?? companionLayoutState.displayId;
    if (wantedId !== null) {
      const byId = all.find((d) => d.id === wantedId);
      if (byId) return byId;
    }
    if (companionLayoutState.initialized) {
      const midX = companionLayoutState.anchorX + Math.round(companionLayoutState.stripW / 2);
      const midY =
        companionLayoutState.anchorBottomY -
        Math.round(companionLayoutState.stripW / Math.max(1, companionClampOpts.aspectRatio * 2));
      const nearest = screen.getDisplayNearestPoint({ x: midX, y: midY });
      if (nearest) return nearest;
    }
    return screen.getPrimaryDisplay();
  };

  const listCompanionDisplays = (): readonly CompanionDisplayInfo[] => {
    const primaryId = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((d, idx) => ({
      id: d.id,
      label: `${d.id === primaryId ? 'Primary' : `Display ${idx + 1}`} ${d.workArea.width}x${d.workArea.height}`,
      width: d.workArea.width,
      height: d.workArea.height,
      primary: d.id === primaryId,
    }));
  };

  const readPersistedCompanionLayout = (): void => {
    if (!companionWorkAreaMode || !dataStore) return;
    try {
      const rawStr = dataStore.getItem(companionLayoutKey);
      if (!rawStr) return;
      const raw = JSON.parse(rawStr) as Record<string, unknown>;
      if (!raw || typeof raw !== 'object') return;
      companionLayoutState = {
        displayId: typeof raw.displayId === 'number' && Number.isFinite(raw.displayId) ? raw.displayId : null,
        stripW:
          typeof raw.stripW === 'number' && Number.isFinite(raw.stripW)
            ? Math.round(raw.stripW)
            : companionLayoutState.stripW,
        anchorX:
          typeof raw.anchorX === 'number' && Number.isFinite(raw.anchorX)
            ? Math.round(raw.anchorX)
            : companionLayoutState.anchorX,
        anchorBottomY:
          typeof raw.anchorBottomY === 'number' && Number.isFinite(raw.anchorBottomY)
            ? Math.round(raw.anchorBottomY)
            : companionLayoutState.anchorBottomY,
        initialized: typeof raw.stripW === 'number' && Number.isFinite(raw.stripW),
      };
    } catch {
      // Ignore corrupt companion layout file and fall back to clamped defaults.
    }
  };

  const persistCompanionLayout = (): void => {
    if (!companionWorkAreaMode || !dataStore || process.env[smokeEnv]) return;
    try {
      dataStore.setItem(companionLayoutKey, JSON.stringify(companionLayoutState));
    } catch {
      // Non-fatal persistence failure.
    }
  };

  const applyCompanionIgnoreMouse = (ignore: boolean, forward = true): boolean => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const effective = companionClickThroughLocked ? true : Boolean(ignore);
    if (effective === lastCompanionIgnoreMouse) return true;
    lastCompanionIgnoreMouse = effective;
    mainWindow.setIgnoreMouseEvents(effective, effective ? { forward } : undefined);
    return true;
  };

  const setCompanionClickThroughLocked = (locked: boolean, notifyRenderer = true): boolean => {
    companionClickThroughLocked = Boolean(locked);
    applyCompanionIgnoreMouse(companionClickThroughLocked, true);
    if (notifyRenderer && mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send(
        `${ipcPrefix}:${COMPANION_PLUGIN_ID}:click-through-lock-change`,
        companionClickThroughLocked,
      );
    }
    return true;
  };

  const syncCompanionWorkAreaLayout = (
    notifyRenderer = true,
    targetDisplayId?: number | null,
  ): CompanionLayoutGeo | null => {
    if (!companionCfg || !companionWorkAreaMode) return null;
    const disp = resolveCompanionDisplay(targetDisplayId);
    const { state, geo } = clampCompanionDockLayout(
      disp.workArea,
      companionLayoutState,
      disp.id,
      listCompanionDisplays(),
      companionClampOpts,
    );
    companionLayoutState = state;
    if (mainWindow && !mainWindow.isDestroyed()) {
      // Only call setBounds when the target monitor or workArea resolution actually changed -> zero DWM flash!
      const sig = `${geo.winX},${geo.winY},${geo.winW},${geo.winH}`;
      if (sig !== lastCompanionWinSig) {
        lastCompanionWinSig = sig;
        mainWindow.setBounds({ x: geo.winX, y: geo.winY, width: geo.winW, height: geo.winH }, false);
      }
      if (notifyRenderer && !mainWindow.webContents.isDestroyed()) {
        mainWindow.webContents.send(`${ipcPrefix}:${COMPANION_PLUGIN_ID}:layout-change`, geo);
      }
    }
    return geo;
  };

  const applyCompanionBounds = (win: BrowserWindow): void => {
    if (!companionCfg || win.isDestroyed()) return;
    if (companionWorkAreaMode) {
      syncCompanionWorkAreaLayout(true);
      return;
    }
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
    let companionBounds = null;
    if (isCompanion) {
      if (companionWorkAreaMode) {
        const disp = resolveCompanionDisplay();
        companionBounds = computeCompanionWorkAreaBounds(disp.workArea);
        lastCompanionWinSig = `${companionBounds.x},${companionBounds.y},${companionBounds.width},${companionBounds.height}`;
      } else {
        companionBounds = computeCompanionBounds(screen.getPrimaryDisplay().workArea, {
          ...companionCfg!,
          dock: companionDock,
          stripThicknessPx: companionThicknessPx,
        });
      }
    }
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
      ...(companionWorkAreaMode
        ? { movable: false, minimizable: false, maximizable: false, fullscreenable: false }
        : {}),
      skipTaskbar: isCompanion ? companionCfg!.skipTaskbar !== false : false,
      alwaysOnTop: isCompanion ? companionCfg!.alwaysOnTop !== false : false,
      backgroundColor: isCompanion ? '#00000000' : (config.window.backgroundColor ?? '#050609'),
      show: false,
      title: config.window.title,
      webPreferences: {
        preload: config.window.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        ...(isCompanion ? { backgroundThrottling: companionCfg!.backgroundThrottling ?? false } : {}),
      },
    });
    windowIsFrameless = frameless;
    if (isCompanion) {
      if (companionCfg!.alwaysOnTop !== false) {
        win.setAlwaysOnTop(true, 'floating');
      }
      if (process.platform === 'darwin') {
        win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      }
      if (companionCfg!.clickThroughByDefault !== false) {
        lastCompanionIgnoreMouse = true;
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
        if (companionWorkAreaMode) {
          win.showInactive();
        } else {
          win.show();
        }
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
    } else if (companionWorkAreaMode) {
      win.webContents.on('did-finish-load', () => {
        syncCompanionWorkAreaLayout(true);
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
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (companionCfg) {
      if (companionClickThroughLocked) {
        setCompanionClickThroughLocked(false, true);
      }
      if (companionWorkAreaMode) {
        mainWindow.showInactive();
      } else {
        mainWindow.show();
      }
      mainWindow.webContents.send(`${ipcPrefix}:${COMPANION_PLUGIN_ID}:tray-action`, 'tray:second-instance');
      return;
    }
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
      ...(companionWorkAreaMode ? { [companionLayoutKey]: 'companion-layout.json' } : {}),
      ...(config.storageSlots ?? {}),
    };
    dataStore = createUserDataStore({
      baseDir: userDataDir,
      dedicatedFiles,
      extraFileName: config.extraStorageFile,
      strictAllowlist: config.strictStorageAllowlist ?? true,
    });
    readPersistedCompanionLayout();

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
          return applyCompanionIgnoreMouse(ignore, forward);
        },
        onSetClickThroughLocked(locked) {
          return setCompanionClickThroughLocked(locked, false);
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
        onUpdateLayout(patch: CompanionLayoutPatch) {
          if (!companionWorkAreaMode) return null;
          companionLayoutState = {
            ...companionLayoutState,
            ...(patch.stripW !== undefined ? { stripW: Math.round(patch.stripW) } : {}),
            ...(patch.anchorX !== undefined ? { anchorX: Math.round(patch.anchorX) } : {}),
            ...(patch.anchorBottomY !== undefined ? { anchorBottomY: Math.round(patch.anchorBottomY) } : {}),
            initialized: true,
          };
          const geo = syncCompanionWorkAreaLayout(true);
          if (patch.persist) persistCompanionLayout();
          return geo;
        },
        onApplyPreset(preset: CompanionPlacementPreset) {
          if (!companionWorkAreaMode) return null;
          const disp = resolveCompanionDisplay();
          companionLayoutState = applyCompanionPlacementPreset(
            disp.workArea,
            preset,
            companionLayoutState.stripW,
            disp.id,
            companionClampOpts,
          );
          const geo = syncCompanionWorkAreaLayout(true, disp.id);
          persistCompanionLayout();
          return geo;
        },
        onSelectDisplay(displayId: number) {
          if (!companionWorkAreaMode) return null;
          const nextDisp = screen.getAllDisplays().find((d) => d.id === displayId);
          if (!nextDisp) return null;
          const curDisp = resolveCompanionDisplay();
          const ratio =
            companionLayoutState.stripW >= curDisp.workArea.width - 12
              ? 1.0
              : companionLayoutState.stripW / Math.max(1, curDisp.workArea.width);
          const wb = computeCompanionWorkAreaBounds(nextDisp.workArea);
          const nextStripW = Math.max(companionClampOpts.minStripWidth, Math.round(wb.width * ratio));
          companionLayoutState = {
            displayId: nextDisp.id,
            stripW: nextStripW,
            anchorX: wb.x + Math.round((wb.width - nextStripW) / 2),
            anchorBottomY: wb.y + wb.height,
            initialized: true,
          };
          const geo = syncCompanionWorkAreaLayout(true, nextDisp.id);
          persistCompanionLayout();
          return geo;
        },
        onRequestLayout() {
          return syncCompanionWorkAreaLayout(true);
        },
        onQuit() {
          app.quit();
        },
      });
      screen.on('display-metrics-changed', onDisplayMetricsChanged);
      screen.on('display-added', onDisplayMetricsChanged);
      screen.on('display-removed', onDisplayMetricsChanged);
      removeMetricsListener = () => {
        screen.off('display-metrics-changed', onDisplayMetricsChanged);
        screen.off('display-added', onDisplayMetricsChanged);
        screen.off('display-removed', onDisplayMetricsChanged);
      };

      const lockShortcut = companionCfg.clickThroughLockShortcut;
      if (typeof lockShortcut === 'string' && lockShortcut.trim() && !process.env[smokeEnv]) {
        const registered = globalShortcut.register(lockShortcut, () => {
          setCompanionClickThroughLocked(!companionClickThroughLocked, true);
        });
        log(`[desktop-host] companion lock shortcut ${lockShortcut} registered=${registered}`);
      }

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
        tray.on('click', () => {
          if (companionClickThroughLocked) {
            setCompanionClickThroughLocked(false, true);
          }
          applyCompanionIgnoreMouse(false, true);
          sendTrayAction('tray:click');
        });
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
    globalShortcut.unregisterAll();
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
