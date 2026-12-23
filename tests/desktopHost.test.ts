import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DisplayPrefs } from '@game-kit/core';
import {
  createHostPreloadBridge,
  createUserDataStore,
  mountDesktopPlugins,
  needsWindowRecreate,
  registerCoreDesktopIpc,
  resolveBuildChannel,
  type DesktopIpcMainLike,
  type DesktopIpcSyncEvent,
  type PreloadIpcRendererLike,
} from '@game-kit/desktop-host';

/** In-memory IPC bus connecting Electron main handlers with preload renderer calls for deterministic unit tests. */
export function createMockIpcBus(): {
  readonly ipcMain: DesktopIpcMainLike;
  readonly ipcRenderer: PreloadIpcRendererLike;
  emitToRenderer(channel: string, ...args: unknown[]): void;
} {
  const syncHandlers = new Map<string, (event: DesktopIpcSyncEvent, ...args: unknown[]) => void>();
  const asyncHandlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const rendererListeners = new Map<string, Set<(event: unknown, ...args: unknown[]) => void>>();

  return {
    ipcMain: {
      on(channel, listener) {
        syncHandlers.set(channel, listener);
      },
      handle(channel, listener) {
        asyncHandlers.set(channel, listener);
      },
    },
    ipcRenderer: {
      sendSync(channel, ...args) {
        const handler = syncHandlers.get(channel);
        if (!handler) throw new Error(`No sync IPC handler for "${channel}"`);
        const event: DesktopIpcSyncEvent = {};
        handler(event, ...args);
        return event.returnValue;
      },
      async invoke(channel, ...args) {
        const handler = asyncHandlers.get(channel);
        if (!handler) throw new Error(`No async IPC handler for "${channel}"`);
        return await handler({}, ...args);
      },
      on(channel, listener) {
        let set = rendererListeners.get(channel);
        if (!set) {
          set = new Set();
          rendererListeners.set(channel, set);
        }
        set.add(listener);
      },
      removeListener(channel, listener) {
        rendererListeners.get(channel)?.delete(listener);
      },
    },
    emitToRenderer(channel, ...args) {
      for (const listener of rendererListeners.get(channel) ?? []) {
        listener({}, ...args);
      }
    },
  };
}

describe('@game-kit/desktop-host IPC, preload bridge & plugins', () => {
  let dir = '';

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'gamekit-host-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('preserves renderer process across fullscreen toggles and only recreates when frame style changes', () => {
    // Framed (windowed) <-> fullscreen never recreates the window.
    expect(needsWindowRecreate('fullscreen', false)).toBe(false);
    expect(needsWindowRecreate('windowed', false)).toBe(false);
    // Frameless (borderless) <-> fullscreen never recreates the window.
    expect(needsWindowRecreate('fullscreen', true)).toBe(false);
    expect(needsWindowRecreate('borderless', true)).toBe(false);
    // Only framed <-> borderless requires changing OS frame style.
    expect(needsWindowRecreate('borderless', false)).toBe(true);
    expect(needsWindowRecreate('windowed', true)).toBe(true);
  });
  it('resolves build channels with CLI > injected > env > default priority', () => {
    expect(resolveBuildChannel({ argv: ['--standalone'], injectedChannel: 'steam' })).toBe('standalone');
    expect(resolveBuildChannel({ argv: ['--channel', 'preview'], injectedChannel: 'steam' })).toBe('preview');
    expect(resolveBuildChannel({ injectedChannel: 'steam', envChannel: 'standalone' })).toBe('steam');
    expect(resolveBuildChannel({ envChannel: 'steam' })).toBe('steam');
    expect(resolveBuildChannel({})).toBe('standalone');
  });

  it('wires storage allowlisting, cache invalidation, and display IPC cleanly between main and preload', async () => {
    const bus = createMockIpcBus();
    const store = createUserDataStore({
      baseDir: dir,
      dedicatedFiles: { 'app.save.v1': 'save.json', 'app.settings.v1': 'settings.json' },
    });
    const applied: Array<{ windowMode?: string; resolution?: { width: number; height: number } }> = [];

    registerCoreDesktopIpc({
      ipcMain: bus.ipcMain,
      store,
      ipcPrefix: 'demo',
      onApplyDisplay: (patch) => {
        applied.push(patch);
      },
    });

    const bridge = createHostPreloadBridge({
      ipcRenderer: bus.ipcRenderer,
      ipcPrefix: 'demo',
      channel: 'standalone',
    });

    expect(bridge.channel).toBe('standalone');
    expect(bridge.storage.getItem('app.save.v1')).toBeNull();
    bridge.storage.setItem('app.save.v1', '{"turn":4}');
    expect(bridge.storage.getItem('app.save.v1')).toBe('{"turn":4}');
    bridge.storage.removeItem('app.save.v1');
    expect(bridge.storage.getItem('app.save.v1')).toBeNull();

    // Disallowed keys are rejected cleanly by the main-process allowlist.
    expect(bridge.storage.getItem('app.unregistered')).toBeNull();
    expect(() => bridge.storage.setItem('app.unregistered', 'x')).toThrow(/Storage write failed/);

    // Display apply validates and forwards only valid fields.
    await bridge.display!.apply({ windowMode: 'borderless', resolution: { width: 1920, height: 1080 } });
    await bridge.display!.apply({ resolution: { width: 10, height: 10 } });
    expect(applied).toEqual([{ windowMode: 'borderless', resolution: { width: 1920, height: 1080 } }]);

    const key = 'app.settings.v1';
    const readSettings = () => JSON.parse(bridge.storage.getItem(key) ?? '{}');
    const loads = vi.spyOn(bus.ipcRenderer, 'sendSync');
    const merge = (patch: Record<string, unknown>) => bridge.storage.setItem(key, JSON.stringify({ ...readSettings(), ...patch }));
    const stop = bridge.display!.onChanged(state => merge(state.windowMode === 'fullscreen' ? { muted: true } : { language: 'en' }));
    for (const state of [
      { windowMode: 'fullscreen', resolution: { width: 1280, height: 720 } },
      { windowMode: 'windowed', resolution: { width: 1600, height: 900 } },
    ]) {
      const previous = readSettings();
      bus.ipcRenderer.sendSync('demo:storage:set', key, JSON.stringify({ ...previous, ...state }));
      bus.emitToRenderer('demo:display:changed', state, key);
      const restarted = createHostPreloadBridge({ ipcRenderer: bus.ipcRenderer, ipcPrefix: 'demo' });
      expect(JSON.parse(restarted.storage.getItem(key)!)).toMatchObject({ ...state, muted: true,
        ...(state.windowMode === 'windowed' ? { language: 'en' } : {}) });
    }
    stop();
    bridge.storage.getItem('app.save.v1');
    expect(loads).not.toHaveBeenCalledWith('demo:storage:get', 'app.save.v1');

    const received: DisplayPrefs[] = [];
    const unsubscribe = bridge.display!.onChanged((state) => received.push(state));
    bus.emitToRenderer('demo:display:changed', {
      windowMode: 'fullscreen',
      resolution: { width: 1920, height: 1080 },
    });
    unsubscribe();
    bus.emitToRenderer('demo:display:changed', {
      windowMode: 'windowed',
      resolution: { width: 1280, height: 720 },
    });
    expect(received).toEqual([{ windowMode: 'fullscreen', resolution: { width: 1920, height: 1080 } }]);
  });

  it('mounts desktop plugins, isolates IPC namespaces, rolls back failures, and shuts down in reverse order', async () => {
    const bus = createMockIpcBus();
    const store = createUserDataStore({ baseDir: dir });
    const order: string[] = [];

    const mounted = await mountDesktopPlugins({
      appId: 'com.test.app',
      channel: 'steam',
      ipcPrefix: 'gk',
      ipcMain: bus.ipcMain,
      store,
      resourcesPath: dir,
      appRootDir: dir,
      getWindow: () => null,
      plugins: [
        {
          id: 'alpha',
          setup(ctx) {
            order.push('setup:alpha');
            ctx.ipcMain.handle(ctx.ipcChannel('ping'), () => `pong:${ctx.channel}`);
            return () => {
              order.push('stop:alpha');
            };
          },
        },
        {
          id: 'beta',
          setup() {
            order.push('setup:beta');
            return () => {
              order.push('stop:beta');
            };
          },
        },
      ],
    });

    const bridge = createHostPreloadBridge({
      ipcRenderer: bus.ipcRenderer,
      plugins: [
        {
          id: 'alpha',
          createApi: ({ ipcRenderer, ipcChannel }) => ({
            ping: () => ipcRenderer.invoke(ipcChannel('ping')),
          }),
        },
      ],
    });

    const alphaApi = bridge.plugins.alpha as { ping(): Promise<string> };
    expect(await alphaApi.ping()).toBe('pong:steam');
    expect(mounted.ids).toEqual(['alpha', 'beta']);

    await mounted.shutdown();
    await mounted.shutdown();
    expect(order).toEqual(['setup:alpha', 'setup:beta', 'stop:beta', 'stop:alpha']);

    // Startup error in a later plugin rolls back earlier plugin cleanups.
    const rolledBack = vi.fn();
    await expect(
      mountDesktopPlugins({
        appId: 'com.test.fail',
        channel: 'steam',
        ipcMain: bus.ipcMain,
        store,
        resourcesPath: dir,
        appRootDir: dir,
        getWindow: () => null,
        plugins: [
          { id: 'ok', setup: () => rolledBack },
          {
            id: 'boom',
            setup() {
              throw new Error('plugin init boom');
            },
          },
        ],
      }),
    ).rejects.toThrow(/plugin init boom/);
    expect(rolledBack).toHaveBeenCalledTimes(1);
  });
});
