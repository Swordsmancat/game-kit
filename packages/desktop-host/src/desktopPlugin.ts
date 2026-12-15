import type { BrowserWindow } from 'electron';
import type { UserDataStore } from './userDataStore';

export const DEFAULT_IPC_PREFIX = 'gk';

export interface DesktopIpcSyncEvent {
  returnValue?: unknown;
}

/** Structural subset of Electron's `ipcMain` so plugins and host wiring can be unit-tested without Electron GUI. */
export interface DesktopIpcMainLike {
  on(channel: string, listener: (event: DesktopIpcSyncEvent, ...args: unknown[]) => void): void;
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
}

/** Structural subset of Electron's `ipcRenderer` used by preload extensions. */
export interface PreloadIpcRendererLike {
  sendSync(channel: string, ...args: unknown[]): unknown;
  invoke(channel: string, ...args: unknown[]): Promise<unknown>;
  on(channel: string, listener: (event: unknown, ...args: unknown[]) => void): void;
  removeListener?(channel: string, listener: (event: unknown, ...args: unknown[]) => void): void;
}

export type DesktopPluginCleanup = () => void | Promise<void>;

export interface DesktopPluginContext {
  readonly appId: string;
  readonly channel: string;
  readonly ipcPrefix: string;
  readonly ipcMain: DesktopIpcMainLike;
  readonly store: UserDataStore;
  readonly resourcesPath: string;
  readonly appRootDir: string;
  readonly getWindow: () => BrowserWindow | null;
  readonly log: (message: string) => void;
  /** Formats a plugin-scoped IPC channel: `${ipcPrefix}:${pluginId}:${action}`. */
  ipcChannel(action: string): string;
}

/**
 * Main-process plugin contract for `@game-kit/desktop-host`.
 * Plugins register IPC endpoints, manage native SDK lifecycles (e.g. Steam), and return an optional shutdown cleanup.
 */
export interface DesktopHostPlugin {
  readonly id: string;
  setup(ctx: DesktopPluginContext): Promise<DesktopPluginCleanup | void> | DesktopPluginCleanup | void;
}

export interface PreloadPluginContext {
  readonly ipcPrefix: string;
  readonly ipcRenderer: PreloadIpcRendererLike;
  ipcChannel(action: string): string;
}

/**
 * Sandboxed preload extension that exposes a plugin's renderer API under
 * `window[hostGlobalKey].plugins[extension.id]`.
 */
export interface PreloadPluginExtension {
  readonly id: string;
  createApi(ctx: PreloadPluginContext): unknown;
}
