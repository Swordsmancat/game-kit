import {
  DEFAULT_IPC_PREFIX,
  type DesktopIpcMainLike,
  type PreloadPluginExtension,
} from './desktopPlugin';

export const COMPANION_PLUGIN_ID = 'companion';

export type CompanionDockEdge = 'bottom' | 'top' | 'left' | 'right';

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
  /** Screen work-area edge to dock against (default: `'bottom'`). */
  readonly dock?: CompanionDockEdge;
  /** Strip thickness in CSS pixels (height for bottom/top, width for left/right; default: `260`). */
  readonly stripThicknessPx?: number;
  /** Stretch across full work-area span along the docked edge (default: `true`). */
  readonly fullSpan?: boolean;
  /** Custom width when `fullSpan` is false on bottom/top dock. */
  readonly width?: number;
  /** Custom height when `fullSpan` is false on left/right dock. */
  readonly height?: number;
  /** Keep companion window pinned above normal desktop windows (default: `true`). */
  readonly alwaysOnTop?: boolean;
  /** Hide companion from OS taskbar (default: `true`). */
  readonly skipTaskbar?: boolean;
  /** Start with transparent empty space passing clicks through to desktop (default: `true`). */
  readonly clickThroughByDefault?: boolean;
  /** Optional system tray icon & context menu forwarding actions to renderer. */
  readonly tray?: CompanionTrayConfig;
}

export interface CompanionPreloadApi {
  /** Toggle OS mouse click-through (`ignore=true, forward=true` lets transparent sky pass clicks to desktop). */
  setClickThrough(ignore: boolean, forward?: boolean): Promise<boolean>;
  /** Toggle always-on-top pinning. */
  setAlwaysOnTop(alwaysOnTop: boolean): Promise<boolean>;
  /** Re-dock companion strip to a work-area edge and optional thickness. */
  setDock(dock: CompanionDockEdge, stripThicknessPx?: number): Promise<boolean>;
  /** Quit the desktop companion cleanly. */
  quit(): Promise<void>;
  /** Subscribe to system tray menu item clicks by item `id`. */
  onTrayAction(listener: (actionId: string) => void): () => void;
}

export interface CompanionIpcHandlers {
  readonly ipcMain: DesktopIpcMainLike;
  readonly ipcPrefix?: string;
  readonly onSetClickThrough: (ignore: boolean, forward: boolean) => boolean;
  readonly onSetAlwaysOnTop: (alwaysOnTop: boolean) => boolean;
  readonly onSetDock: (dock: CompanionDockEdge, stripThicknessPx?: number) => boolean;
  readonly onQuit: () => void;
}

const VALID_EDGES = new Set<CompanionDockEdge>(['bottom', 'top', 'left', 'right']);

export function isValidCompanionDockEdge(value: unknown): value is CompanionDockEdge {
  return typeof value === 'string' && VALID_EDGES.has(value as CompanionDockEdge);
}

/**
 * Pure docked window geometry calculator (zero Electron imports).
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

/** Registers validated IPC handlers for desktop companion click-through, docking, pinning, and quit. */
export function registerCompanionIpc(options: CompanionIpcHandlers): void {
  const prefix = options.ipcPrefix ?? DEFAULT_IPC_PREFIX;
  const ch = (action: string) => `${prefix}:${COMPANION_PLUGIN_ID}:${action}`;

  options.ipcMain.handle(ch('set-click-through'), (_event, ignore: unknown, forward: unknown) => {
    if (typeof ignore !== 'boolean') return false;
    return options.onSetClickThrough(ignore, typeof forward === 'boolean' ? forward : true);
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
      const listeners = new Set<(actionId: string) => void>();
      ipcRenderer.on(ipcChannel('tray-action'), (_event: unknown, actionId: unknown) => {
        if (typeof actionId !== 'string') return;
        for (const fn of listeners) fn(actionId);
      });

      return {
        setClickThrough: async (ignore: boolean, forward = true) =>
          Boolean(await ipcRenderer.invoke(ipcChannel('set-click-through'), ignore, forward)),
        setAlwaysOnTop: async (alwaysOnTop: boolean) =>
          Boolean(await ipcRenderer.invoke(ipcChannel('set-always-on-top'), alwaysOnTop)),
        setDock: async (dock: CompanionDockEdge, stripThicknessPx?: number) =>
          Boolean(await ipcRenderer.invoke(ipcChannel('set-dock'), dock, stripThicknessPx)),
        quit: async () => {
          await ipcRenderer.invoke(ipcChannel('quit'));
        },
        onTrayAction(listener: (actionId: string) => void) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      };
    },
  };
}
