import {
  DEFAULT_IPC_PREFIX,
  type DesktopIpcMainLike,
  type PreloadPluginExtension,
} from './desktopPlugin';

export const COMPANION_PLUGIN_ID = 'companion';

export type CompanionDockEdge = 'bottom' | 'top' | 'left' | 'right';
export type CompanionWindowMode = 'strip' | 'workarea';
export type CompanionPlacementPreset = 'dock-full' | 'bottom-center' | 'bottom-left' | 'bottom-right';

export interface CompanionWorkArea {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface CompanionWindowBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface CompanionDisplayInfo {
  readonly id: number;
  readonly label: string;
  readonly width: number;
  readonly height: number;
  readonly primary: boolean;
}

export interface CompanionLayoutState {
  readonly displayId: number | null;
  readonly stripW: number;
  readonly anchorX: number;
  readonly anchorBottomY: number;
  readonly initialized?: boolean;
}

export interface CompanionLayoutPatch {
  readonly stripW?: number;
  readonly anchorX?: number;
  readonly anchorBottomY?: number;
  readonly persist?: boolean;
}

export interface CompanionLayoutGeo {
  readonly winX: number;
  readonly winY: number;
  readonly winW: number;
  readonly winH: number;
  readonly stripW: number;
  readonly stripH: number;
  readonly anchorX: number;
  readonly anchorBottomY: number;
  readonly stripOffsetX: number;
  readonly stripOffsetBottom: number;
  readonly hudAbove: boolean;
  readonly workAreaX: number;
  readonly workAreaY: number;
  readonly workAreaW: number;
  readonly workAreaH: number;
  readonly currentDisplayId: number;
  readonly displays: readonly CompanionDisplayInfo[];
}

export interface CompanionLayoutClampOptions {
  readonly minStripWidth?: number;
  readonly aspectRatio?: number;
  readonly hudAboveMinSpacePx?: number;
}

export interface CompanionTrayMenuItem {
  readonly id: string;
  readonly label?: string;
  readonly type?: 'normal' | 'separator';
}

export interface CompanionTrayConfig {
  readonly enabled?: boolean;
  readonly tooltip?: string;
  readonly iconPath?: string;
  readonly menuItems?: readonly CompanionTrayMenuItem[];
}

export interface CompanionWindowConfig {
  readonly enabled: boolean;
  /**
   * Window sizing strategy:
   * - `'strip'` (default): OS window itself is sized to the docked strip edge.
   * - `'workarea'`: Zero-flash transparent window pinned permanently to the active display's safe
   *   workArea (`height - 2px` to avoid OS fullscreen exclusive triggers); HUD toggles, drawers, and
   *   drag-resize stay purely in DOM/CSS so Windows DWM swapchains are never reallocated.
   */
  readonly windowMode?: CompanionWindowMode;
  /** Screen work-area edge to dock against in `'strip'` mode (default: `'bottom'`). */
  readonly dock?: CompanionDockEdge;
  /** Strip thickness in CSS pixels (height for bottom/top, width for left/right; default: `260`). */
  readonly stripThicknessPx?: number;
  /** Stretch across full work-area span along the docked edge in `'strip'` mode (default: `true`). */
  readonly fullSpan?: boolean;
  /** Custom width when `fullSpan` is false on bottom/top dock. */
  readonly width?: number;
  /** Custom height when `fullSpan` is false on left/right dock. */
  readonly height?: number;
  /** Minimum strip width in `'workarea'` mode (default: `480`). */
  readonly minStripWidth?: number;
  /** Locked width-to-height aspect ratio in `'workarea'` mode (default: `4`). */
  readonly aspectRatio?: number;
  /** Storage key under `UserDataStore` for persisted multi-monitor layout (default: `'companion.layout.v1'`). */
  readonly layoutStorageKey?: string;
  /** Keep companion window pinned above normal desktop windows (default: `true`). */
  readonly alwaysOnTop?: boolean;
  /** Hide companion from OS taskbar (default: `true`). */
  readonly skipTaskbar?: boolean;
  /** Start with transparent empty space passing clicks through to desktop (default: `true`). */
  readonly clickThroughByDefault?: boolean;
  /**
   * Optional global shortcut to toggle click-through lock (e.g. `'CommandOrControl+Shift+T'`).
   * Click-through lock always boots unlocked (`false`) so users never forget why clicks pass through.
   */
  readonly clickThroughLockShortcut?: string | false;
  /** Keep renderer timers/simulation running smoothly when unfocused (default: `false` = no throttling). */
  readonly backgroundThrottling?: boolean;
  /** Optional system tray icon & context menu forwarding actions to renderer. */
  readonly tray?: CompanionTrayConfig;
}

export interface CompanionPreloadApi {
  /** Toggle OS mouse click-through (`ignore=true, forward=true` lets transparent sky pass clicks to desktop). */
  setClickThrough(ignore: boolean, forward?: boolean): Promise<boolean>;
  /** Toggle global click-through lock (overrides per-pixel/CPU hit-testing until unlocked). */
  setClickThroughLocked(locked: boolean): Promise<boolean>;
  /** Toggle always-on-top pinning. */
  setAlwaysOnTop(alwaysOnTop: boolean): Promise<boolean>;
  /** Re-dock companion strip to a work-area edge and optional thickness (`'strip'` mode). */
  setDock(dock: CompanionDockEdge, stripThicknessPx?: number): Promise<boolean>;
  /** Update strip width/position within the zero-flash `'workarea'` window. */
  updateLayout(patch: CompanionLayoutPatch): Promise<CompanionLayoutGeo | null>;
  /** Apply a quick placement preset (`dock-full`, `bottom-center`, `bottom-left`, `bottom-right`). */
  applyPreset(preset: CompanionPlacementPreset): Promise<CompanionLayoutGeo | null>;
  /** Move companion to a different monitor by display id. */
  selectDisplay(displayId: number): Promise<CompanionLayoutGeo | null>;
  /** Request the current companion workarea & strip layout geometry. */
  requestLayout(): Promise<CompanionLayoutGeo | null>;
  /** Quit the desktop companion cleanly. */
  quit(): Promise<void>;
  /** Subscribe to system tray menu item clicks by item `id`. */
  onTrayAction(listener: (actionId: string) => void): () => void;
  /** Subscribe to layout/monitor updates pushed from the main process. */
  onLayoutChange(listener: (geo: CompanionLayoutGeo) => void): () => void;
  /** Subscribe to global click-through lock toggles (from shortcut, tray, or second-instance wake). */
  onClickThroughLockChange(listener: (locked: boolean) => void): () => void;
}

export interface CompanionIpcHandlers {
  readonly ipcMain: DesktopIpcMainLike;
  readonly ipcPrefix?: string;
  readonly onSetClickThrough: (ignore: boolean, forward: boolean) => boolean;
  readonly onSetClickThroughLocked?: (locked: boolean) => boolean;
  readonly onSetAlwaysOnTop: (alwaysOnTop: boolean) => boolean;
  readonly onSetDock: (dock: CompanionDockEdge, stripThicknessPx?: number) => boolean;
  readonly onUpdateLayout?: (patch: CompanionLayoutPatch) => CompanionLayoutGeo | null;
  readonly onApplyPreset?: (preset: CompanionPlacementPreset) => CompanionLayoutGeo | null;
  readonly onSelectDisplay?: (displayId: number) => CompanionLayoutGeo | null;
  readonly onRequestLayout?: () => CompanionLayoutGeo | null;
  readonly onQuit: () => void;
}

export interface CompanionClickThroughControllerOptions {
  /** Pure CPU silhouette/entity hit-test (`<0.01ms`, avoiding GPU-stalling `gl.readPixels`). */
  readonly isPointInteractive: (clientX: number, clientY: number) => boolean;
  /** Invoked only when the effective OS click-through boolean transitions. */
  readonly setClickThrough: (ignore: boolean) => void;
  /** Initial click-through state (default: `true`). */
  readonly initialIgnore?: boolean;
}

export interface CompanionClickThroughController {
  isLocked(): boolean;
  isIgnoring(): boolean;
  /** Forces click-through on when `locked=true`; restores hit-testing when `locked=false`. */
  setLocked(locked: boolean): void;
  /** Forces interactive mode temporarily (e.g. during drag/resize gestures or edit overlays). */
  setForceInteractive(force: boolean): void;
  /** Evaluates pointer coordinates and notifies host only on state transition. */
  updatePointer(clientX: number, clientY: number): boolean;
}

export interface CompanionIdleThrottleInput {
  readonly lowPowerIdle: boolean;
  readonly hasFocus: boolean;
  readonly pointerInside: boolean;
  readonly uiOpen?: boolean;
  readonly gestureActive?: boolean;
  readonly activeFps?: number;
  readonly idleFps?: number;
}

const VALID_EDGES = new Set<CompanionDockEdge>(['bottom', 'top', 'left', 'right']);
const VALID_PRESETS = new Set<CompanionPlacementPreset>([
  'dock-full',
  'bottom-center',
  'bottom-left',
  'bottom-right',
]);

export function isValidCompanionDockEdge(value: unknown): value is CompanionDockEdge {
  return typeof value === 'string' && VALID_EDGES.has(value as CompanionDockEdge);
}

export function isValidCompanionPlacementPreset(value: unknown): value is CompanionPlacementPreset {
  return typeof value === 'string' && VALID_PRESETS.has(value as CompanionPlacementPreset);
}

/**
 * Computes safe full-workArea bounds for zero-flash transparent companion windows.
 * Trims 2px off total workArea height so Windows DWM never classifies the borderless window as
 * exclusive fullscreen (which breaks taskbar z-order and desktop composition).
 */
export function computeCompanionWorkAreaBounds(
  workArea: CompanionWorkArea,
  minHeight = 360,
): CompanionWindowBounds {
  const safeW = Math.max(120, Math.round(workArea.width));
  const rawH = Math.max(80, Math.round(workArea.height));
  const safeH = rawH > minHeight + 2 ? rawH - 2 : Math.max(80, rawH - 2);
  return {
    x: Math.round(workArea.x),
    y: Math.round(workArea.y + (rawH - safeH)),
    width: safeW,
    height: safeH,
  };
}

/**
 * Pure docked window geometry calculator for `'strip'` mode (zero Electron imports).
 * Clamps strip dimensions cleanly within the display's usable work area (excluding OS taskbar).
 */
export function computeCompanionBounds(
  workArea: CompanionWorkArea,
  config: Pick<CompanionWindowConfig, 'dock' | 'stripThicknessPx' | 'fullSpan' | 'width' | 'height'>,
): CompanionWindowBounds {
  const dock: CompanionDockEdge = isValidCompanionDockEdge(config.dock) ? config.dock : 'bottom';
  const fullSpan = config.fullSpan !== false;
  const rawThickness = Math.round(config.stripThicknessPx ?? 260);
  const safeW = Math.max(120, Math.round(workArea.width));
  const safeH = Math.max(80, Math.round(workArea.height));

  if (dock === 'bottom' || dock === 'top') {
    const height = Math.max(80, Math.min(safeH, rawThickness));
    const width = fullSpan ? safeW : Math.max(240, Math.min(safeW, Math.round(config.width ?? safeW)));
    const x = Math.round(workArea.x + Math.floor((safeW - width) / 2));
    const y = dock === 'bottom' ? Math.round(workArea.y + safeH - height) : Math.round(workArea.y);
    return { x, y, width, height };
  }

  const width = Math.max(120, Math.min(safeW, rawThickness));
  const height = fullSpan ? safeH : Math.max(180, Math.min(safeH, Math.round(config.height ?? safeH)));
  const x = dock === 'right' ? Math.round(workArea.x + safeW - width) : Math.round(workArea.x);
  const y = Math.round(workArea.y + Math.floor((safeH - height) / 2));
  return { x, y, width, height };
}

/**
 * Clamps a free-positioned, aspect-locked strip inside a safe workArea and returns both the
 * normalized layout state and renderer-ready geometry (`stripOffsetX`, `stripOffsetBottom`, `hudAbove`).
 */
export function clampCompanionDockLayout(
  workArea: CompanionWorkArea,
  state: CompanionLayoutState,
  currentDisplayId: number,
  displays: readonly CompanionDisplayInfo[] = [],
  options: CompanionLayoutClampOptions = {},
): { readonly state: CompanionLayoutState; readonly geo: CompanionLayoutGeo } {
  const winBounds = computeCompanionWorkAreaBounds(workArea);
  const aspectRatio = options.aspectRatio && options.aspectRatio > 0 ? options.aspectRatio : 4;
  const minStripW = Math.max(160, Math.round(options.minStripWidth ?? 480));
  const hudMinSpace = Math.max(120, Math.round(options.hudAboveMinSpacePx ?? 220));
  const maxStripW = Math.max(minStripW, Math.min(winBounds.width, Math.floor(winBounds.height * aspectRatio)));

  let stripW: number;
  let anchorX: number;
  let anchorBottomY: number;

  if (!state.initialized) {
    stripW = Math.max(minStripW, Math.round(maxStripW));
    anchorX = winBounds.x + Math.round((winBounds.width - stripW) / 2);
    anchorBottomY = winBounds.y + winBounds.height;
  } else {
    stripW = Math.max(minStripW, Math.min(maxStripW, Math.round(state.stripW)));
    const stripH = Math.max(Math.round(minStripW / aspectRatio), Math.round(stripW / aspectRatio));
    anchorX = Math.max(
      winBounds.x,
      Math.min(winBounds.x + winBounds.width - stripW, Math.round(state.anchorX)),
    );
    anchorBottomY = Math.max(
      winBounds.y + stripH,
      Math.min(winBounds.y + winBounds.height, Math.round(state.anchorBottomY)),
    );
  }

  const stripH = Math.max(Math.round(minStripW / aspectRatio), Math.round(stripW / aspectRatio));
  const stripOffsetX = Math.max(0, Math.round(anchorX - winBounds.x));
  const stripOffsetBottom = Math.max(0, Math.round(winBounds.y + winBounds.height - anchorBottomY));
  const spaceAbove = anchorBottomY - stripH - winBounds.y;
  const spaceBelow = winBounds.y + winBounds.height - anchorBottomY;
  const hudAbove = spaceAbove >= hudMinSpace || spaceAbove >= spaceBelow;

  const nextState: CompanionLayoutState = {
    displayId: currentDisplayId,
    stripW,
    anchorX,
    anchorBottomY,
    initialized: true,
  };

  const geo: CompanionLayoutGeo = {
    winX: winBounds.x,
    winY: winBounds.y,
    winW: winBounds.width,
    winH: winBounds.height,
    stripW,
    stripH,
    anchorX,
    anchorBottomY,
    stripOffsetX,
    stripOffsetBottom,
    hudAbove,
    workAreaX: winBounds.x,
    workAreaY: winBounds.y,
    workAreaW: winBounds.width,
    workAreaH: winBounds.height,
    currentDisplayId,
    displays,
  };

  return { state: nextState, geo };
}

/** Pure preset placement helper for zero-flash `'workarea'` companion strips. */
export function applyCompanionPlacementPreset(
  workArea: CompanionWorkArea,
  preset: CompanionPlacementPreset,
  currentStripW: number,
  displayId: number,
  options: CompanionLayoutClampOptions = {},
): CompanionLayoutState {
  const winBounds = computeCompanionWorkAreaBounds(workArea);
  const aspectRatio = options.aspectRatio && options.aspectRatio > 0 ? options.aspectRatio : 4;
  const minStripW = Math.max(160, Math.round(options.minStripWidth ?? 480));
  const maxStripW = Math.max(minStripW, Math.min(winBounds.width, Math.floor(winBounds.height * aspectRatio)));
  const margin = 12;

  if (preset === 'dock-full') {
    const stripW = maxStripW;
    return {
      displayId,
      stripW,
      anchorX: winBounds.x + Math.round((winBounds.width - stripW) / 2),
      anchorBottomY: winBounds.y + winBounds.height,
      initialized: true,
    };
  }
  if (preset === 'bottom-center') {
    const stripW = Math.min(maxStripW, currentStripW >= winBounds.width - 20 ? Math.min(1280, maxStripW) : currentStripW);
    return {
      displayId,
      stripW: Math.max(minStripW, stripW),
      anchorX: winBounds.x + Math.round((winBounds.width - Math.max(minStripW, stripW)) / 2),
      anchorBottomY: winBounds.y + winBounds.height,
      initialized: true,
    };
  }
  const cornerW = Math.max(minStripW, Math.min(maxStripW, Math.min(currentStripW, 960)));
  if (preset === 'bottom-left') {
    return {
      displayId,
      stripW: cornerW,
      anchorX: winBounds.x + margin,
      anchorBottomY: winBounds.y + winBounds.height,
      initialized: true,
    };
  }
  return {
    displayId,
    stripW: cornerW,
    anchorX: winBounds.x + winBounds.width - cornerW - margin,
    anchorBottomY: winBounds.y + winBounds.height,
    initialized: true,
  };
}

/**
 * Pure CPU click-through state controller with deduplication and global lock support.
 * Replaces GPU-stalling `gl.readPixels` alpha polling with `<0.01ms` silhouette/entity checks.
 */
export function createCompanionClickThroughController(
  options: CompanionClickThroughControllerOptions,
): CompanionClickThroughController {
  let locked = false;
  let forceInteractive = false;
  let lastIgnore = options.initialIgnore ?? true;

  const emit = (nextIgnore: boolean): boolean => {
    if (nextIgnore !== lastIgnore) {
      lastIgnore = nextIgnore;
      options.setClickThrough(nextIgnore);
    }
    return lastIgnore;
  };

  return {
    isLocked: () => locked,
    isIgnoring: () => lastIgnore,
    setLocked(nextLocked: boolean) {
      locked = Boolean(nextLocked);
      if (locked) {
        emit(true);
      } else if (forceInteractive) {
        emit(false);
      }
    },
    setForceInteractive(force: boolean) {
      forceInteractive = Boolean(force);
      if (forceInteractive && !locked) {
        emit(false);
      }
    },
    updatePointer(clientX: number, clientY: number) {
      if (forceInteractive) return emit(false);
      if (locked) return emit(true);
      return emit(!options.isPointInteractive(clientX, clientY));
    },
  };
}

/** Pure FPS throttle helper for unfocused desktop companions (e.g. drop from 60fps to 30fps while working). */
export function computeCompanionTargetFps(input: CompanionIdleThrottleInput): number {
  const activeFps = input.activeFps ?? 60;
  const idleFps = input.idleFps ?? 30;
  const shouldThrottle =
    input.lowPowerIdle &&
    !input.hasFocus &&
    !input.pointerInside &&
    !input.uiOpen &&
    !input.gestureActive;
  return shouldThrottle ? idleFps : activeFps;
}

/** Registers validated IPC handlers for desktop companion click-through, docking, workarea layout, pinning, and quit. */
export function registerCompanionIpc(options: CompanionIpcHandlers): void {
  const prefix = options.ipcPrefix ?? DEFAULT_IPC_PREFIX;
  const ch = (action: string) => `${prefix}:${COMPANION_PLUGIN_ID}:${action}`;

  options.ipcMain.handle(ch('set-click-through'), (_event, ignore: unknown, forward: unknown) => {
    if (typeof ignore !== 'boolean') return false;
    return options.onSetClickThrough(ignore, typeof forward === 'boolean' ? forward : true);
  });

  options.ipcMain.handle(ch('set-click-through-locked'), (_event, locked: unknown) => {
    if (typeof locked !== 'boolean') return false;
    if (options.onSetClickThroughLocked) {
      return options.onSetClickThroughLocked(locked);
    }
    return options.onSetClickThrough(locked, true);
  });

  options.ipcMain.handle(ch('set-always-on-top'), (_event, alwaysOnTop: unknown) => {
    if (typeof alwaysOnTop !== 'boolean') return false;
    return options.onSetAlwaysOnTop(alwaysOnTop);
  });

  options.ipcMain.handle(ch('set-dock'), (_event, dock: unknown, thickness: unknown) => {
    if (!isValidCompanionDockEdge(dock)) return false;
    const nextThickness =
      typeof thickness === 'number' && Number.isFinite(thickness) && thickness > 0 ? thickness : undefined;
    return options.onSetDock(dock, nextThickness);
  });

  options.ipcMain.handle(ch('update-layout'), (_event, rawPatch: unknown) => {
    if (!options.onUpdateLayout || !rawPatch || typeof rawPatch !== 'object') return null;
    const p = rawPatch as Record<string, unknown>;
    const patch: CompanionLayoutPatch = {
      ...(typeof p.stripW === 'number' && Number.isFinite(p.stripW) ? { stripW: p.stripW } : {}),
      ...(typeof p.anchorX === 'number' && Number.isFinite(p.anchorX) ? { anchorX: p.anchorX } : {}),
      ...(typeof p.anchorBottomY === 'number' && Number.isFinite(p.anchorBottomY)
        ? { anchorBottomY: p.anchorBottomY }
        : {}),
      ...(typeof p.persist === 'boolean' ? { persist: p.persist } : {}),
    };
    return options.onUpdateLayout(patch);
  });

  options.ipcMain.handle(ch('apply-preset'), (_event, preset: unknown) => {
    if (!options.onApplyPreset || !isValidCompanionPlacementPreset(preset)) return null;
    return options.onApplyPreset(preset);
  });

  options.ipcMain.handle(ch('select-display'), (_event, displayId: unknown) => {
    if (!options.onSelectDisplay || typeof displayId !== 'number' || !Number.isFinite(displayId)) return null;
    return options.onSelectDisplay(displayId);
  });

  options.ipcMain.handle(ch('request-layout'), () => {
    return options.onRequestLayout ? options.onRequestLayout() : null;
  });

  options.ipcMain.handle(ch('quit'), () => {
    options.onQuit();
  });
}

/**
 * Pure preload plugin extension exposing `bridge.plugins.companion` (`CompanionPreloadApi`).
 * Works both inside Electron preload (`exposeDesktopHostPreload`) and headless unit tests.
 */
export function createCompanionPreloadExtension(): PreloadPluginExtension {
  return {
    id: COMPANION_PLUGIN_ID,
    createApi({ ipcRenderer, ipcChannel }): CompanionPreloadApi {
      const trayListeners = new Set<(actionId: string) => void>();
      const layoutListeners = new Set<(geo: CompanionLayoutGeo) => void>();
      const lockListeners = new Set<(locked: boolean) => void>();

      ipcRenderer.on(ipcChannel('tray-action'), (_event: unknown, actionId: unknown) => {
        if (typeof actionId !== 'string') return;
        for (const fn of trayListeners) fn(actionId);
      });

      ipcRenderer.on(ipcChannel('layout-change'), (_event: unknown, geo: unknown) => {
        if (!geo || typeof geo !== 'object') return;
        for (const fn of layoutListeners) fn(geo as CompanionLayoutGeo);
      });

      ipcRenderer.on(ipcChannel('click-through-lock-change'), (_event: unknown, locked: unknown) => {
        if (typeof locked !== 'boolean') return;
        for (const fn of lockListeners) fn(locked);
      });

      return {
        setClickThrough: async (ignore: boolean, forward = true) =>
          Boolean(await ipcRenderer.invoke(ipcChannel('set-click-through'), ignore, forward)),
        setClickThroughLocked: async (locked: boolean) =>
          Boolean(await ipcRenderer.invoke(ipcChannel('set-click-through-locked'), locked)),
        setAlwaysOnTop: async (alwaysOnTop: boolean) =>
          Boolean(await ipcRenderer.invoke(ipcChannel('set-always-on-top'), alwaysOnTop)),
        setDock: async (dock: CompanionDockEdge, stripThicknessPx?: number) =>
          Boolean(await ipcRenderer.invoke(ipcChannel('set-dock'), dock, stripThicknessPx)),
        updateLayout: async (patch: CompanionLayoutPatch) =>
          ((await ipcRenderer.invoke(ipcChannel('update-layout'), patch)) as CompanionLayoutGeo | null) ?? null,
        applyPreset: async (preset: CompanionPlacementPreset) =>
          ((await ipcRenderer.invoke(ipcChannel('apply-preset'), preset)) as CompanionLayoutGeo | null) ?? null,
        selectDisplay: async (displayId: number) =>
          ((await ipcRenderer.invoke(ipcChannel('select-display'), displayId)) as CompanionLayoutGeo | null) ?? null,
        requestLayout: async () =>
          ((await ipcRenderer.invoke(ipcChannel('request-layout'))) as CompanionLayoutGeo | null) ?? null,
        quit: async () => {
          await ipcRenderer.invoke(ipcChannel('quit'));
        },
        onTrayAction(listener: (actionId: string) => void) {
          trayListeners.add(listener);
          return () => {
            trayListeners.delete(listener);
          };
        },
        onLayoutChange(listener: (geo: CompanionLayoutGeo) => void) {
          layoutListeners.add(listener);
          return () => {
            layoutListeners.delete(listener);
          };
        },
        onClickThroughLockChange(listener: (locked: boolean) => void) {
          lockListeners.add(listener);
          return () => {
            lockListeners.delete(listener);
          };
        },
      };
    },
  };
}
