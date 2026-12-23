import { EventEmitter, once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createGameHost } from '@game-kit/core';
import { createHostPreloadBridge, createUserDataStore, mountDesktopPlugins } from '@game-kit/desktop-host';
import {
  createSteamDesktopPlugin,
  createSteamService,
  patchSteamworksLeaderboardDecode,
  resolveSdkPath,
  STEAM_DEV_APP_ID,
  type SteamLeaderboardPort,
} from '@game-kit/plugin-steam';
import { createSteamPreloadExtension } from '@game-kit/plugin-steam/preload';
import { createSteamRendererPlugin, effectiveSteamStatus, STEAM_SERVICE } from '@game-kit/plugin-steam/renderer';
import { createMockIpcBus } from './desktopHost.test';

function fakePort(idProvider: () => string): SteamLeaderboardPort {
  return {
    selfId: idProvider,
    open: async () => ({ handle: 1n, entryCount: 0 }),
    upload: async () => true,
    downloadAroundSelf: async () => [],
    downloadRange: async () => [],
  };
}

describe('@game-kit/plugin-steam', () => {
  it('closes a newly opened session if the initial account lookup fails', async () => {
    const shutdown = vi.fn();
    const service = await createSteamService({ onLog: () => {}, openSession: async () => ({
      port: fakePort(() => { throw new Error('account unavailable'); }), shutdown,
    }) });
    expect(service.getStatus()).toMatchObject({ available: false, reason: 'account unavailable' });
    expect(shutdown).toHaveBeenCalledTimes(1);
  });
  it('mounts cleanly across Desktop Host -> Preload -> Renderer GameHost and shuts down cleanly', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gamekit-steam-'));
    try {
      const bus = createMockIpcBus();
      const shutdown = vi.fn();
      const onReady = vi.fn();
      const activateAch = vi.fn((name: string) => name === 'ACH_FIRST_WIN');

      const mounted = await mountDesktopPlugins({
        appId: 'com.test.steamgame',
        channel: 'steam',
        ipcMain: bus.ipcMain,
        store: createUserDataStore({ baseDir: dir }),
        resourcesPath: dir,
        appRootDir: dir,
        getWindow: () => null,
        plugins: [
          createSteamDesktopPlugin({
            appId: STEAM_DEV_APP_ID,
            openSession: async (opts) => {
              expect(opts.appId).toBe(STEAM_DEV_APP_ID);
              return {
                port: fakePort(() => '76561198000000001'),
                achievements: { activate: activateAch },
                personaName: 'Alchemist',
                overlayAvailable: true,
                shutdown,
              };
            },
            onReady,
          }),
        ],
      });

      expect(onReady).toHaveBeenCalledTimes(1);

      const preloadBridge = createHostPreloadBridge({
        ipcRenderer: bus.ipcRenderer,
        channel: 'steam',
        plugins: [createSteamPreloadExtension()],
      });

      const host = createGameHost({
        appId: 'com.test.steamgame',
        hostBridge: preloadBridge,
      }).use(createSteamRendererPlugin());
      await host.start();

      const steam = host.require(STEAM_SERVICE);
      expect(steam.isAvailable()).toBe(true);
      expect(await steam.unlockAchievement('ACH_FIRST_WIN')).toBe(true);
      expect(await steam.unlockAchievement('UNKNOWN')).toBe(false);
      expect(activateAch).toHaveBeenCalledWith('ACH_FIRST_WIN');
      expect(steam.getStatus()).toEqual({
        enabled: true,
        available: true,
        steamId: '76561198000000001',
        personaName: 'Alchemist',
        overlayAvailable: true,
      });

      await host.dispose();
      await mounted.shutdown();
      expect(shutdown).toHaveBeenCalledTimes(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('stays completely inert in standalone builds and never calls openSession', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gamekit-standalone-'));
    try {
      const bus = createMockIpcBus();
      const openSession = vi.fn(async () => {
        throw new Error('should never initialize SDK in standalone');
      });

      const mounted = await mountDesktopPlugins({
        appId: 'com.test.standalone',
        channel: 'standalone',
        ipcMain: bus.ipcMain,
        store: createUserDataStore({ baseDir: dir }),
        resourcesPath: dir,
        appRootDir: dir,
        getWindow: () => null,
        plugins: [createSteamDesktopPlugin({ openSession })],
      });

      const preloadBridge = createHostPreloadBridge({
        ipcRenderer: bus.ipcRenderer,
        channel: 'standalone',
        plugins: [createSteamPreloadExtension()],
      });

      const host = createGameHost({ appId: 'com.test.standalone', hostBridge: preloadBridge }).use(
        createSteamRendererPlugin(),
      );
      await host.start();

      const steam = host.require(STEAM_SERVICE);
      expect(steam.getStatus()).toBeNull();
      expect(steam.isAvailable()).toBe(false);
      await steam.reconnect();
      expect(openSession).not.toHaveBeenCalled();

      await mounted.shutdown();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('preserves startup errors, deduplicates concurrent reconnect(), and never reconnects after shutdown()', async () => {
    const shutdown = vi.fn();
    const openSession = vi
      .fn(async () => ({
        port: fakePort(() => 'steam-user-1'),
        personaName: 'Alice',
        shutdown,
      }))
      .mockRejectedValueOnce(new Error('Steam client stopped'));

    const service = await createSteamService({ openSession, onLog: vi.fn() });
    expect(service.getStatus()).toMatchObject({
      enabled: true,
      available: false,
      steamId: null,
      reason: 'Steam client stopped',
    });

    await Promise.all([service.reconnect(), service.reconnect()]);
    expect(service.getStatus()).toMatchObject({
      available: true,
      steamId: 'steam-user-1',
      personaName: 'Alice',
    });

    await service.reconnect();
    service.shutdown();
    service.shutdown();
    await service.reconnect();

    expect(service.getStatus().available).toBe(false);
    expect(openSession).toHaveBeenCalledTimes(2);
    expect(shutdown).toHaveBeenCalledTimes(1);
  });

  it('checks live account state before/after runWithAccount and aborts timed-out operations', async () => {
    let activeAccount = 'alice';
    const gate = new EventEmitter();
    const service = await createSteamService({
      timeoutMs: 20,
      openSession: async () => ({
        port: fakePort(() => activeAccount),
        personaName: 'Alice',
        shutdown: vi.fn(),
      }),
    });

    // Disconnect blocks execution immediately
    activeAccount = '';
    expect(service.getStatus()).toMatchObject({ available: false, steamId: null });
    await expect(service.runWithAccount('op', async () => 'ok', 'alice')).rejects.toThrow(/offline/);

    // Account switch during async operation rejects post-check
    activeAccount = 'alice';
    await expect(
      service.runWithAccount(
        'switch-op',
        async () => {
          activeAccount = 'bob';
          return 'stale';
        },
        'alice',
      ),
    ).rejects.toThrow(/account/);

    // Timeout aborts signal cleanly
    activeAccount = 'bob';
    let aborted = false;
    await expect(
      service.runWithAccount(
        'slow-op',
        async (_port, signal) => {
          signal.addEventListener('abort', () => {
            aborted = true;
          });
          await once(gate, 'never');
          return 'late';
        },
        'bob',
      ),
    ).rejects.toThrow(/slow-op timed out/);
    expect(aborted).toBe(true);
    gate.emit('never');
    service.shutdown();
  });

  it('normalizes zero Steam IDs on renderer and handles web builds without any host bridge', async () => {
    expect(
      effectiveSteamStatus({
        getStatus: () => ({ enabled: true, available: true, steamId: '0', personaName: null }),
        reconnect: async () => {},
      }),
    ).toMatchObject({ available: false, steamId: null });

    const webHost = createGameHost({ appId: 'web-only', hostBridge: null, storage: null }).use(
      createSteamRendererPlugin(),
    );
    await webHost.start();
    expect(webHost.require(STEAM_SERVICE).getStatus()).toBeNull();
    expect(webHost.require(STEAM_SERVICE).isAvailable()).toBe(false);
  });

  it('resolves SDK paths and idempotently patches steamworks-ffi-node details decode bug', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gamekit-sdk-'));
    try {
      const sdkDir = join(dir, 'steamworks_sdk');
      await mkdir(join(sdkDir, 'redistributable_bin', 'win64'), { recursive: true });
      await writeFile(join(sdkDir, 'redistributable_bin', 'win64', 'steam_api64.dll'), '');
      expect(resolveSdkPath([undefined, join(dir, 'missing'), sdkDir])).toBe(sdkDir);

      // Patcher reports missing cleanly
      expect(patchSteamworksLeaderboardDecode(dir).status).toBe('missing');

      const managerDir = join(dir, 'node_modules', 'steamworks-ffi-node', 'dist', 'internal');
      const managerPath = join(managerDir, 'SteamLeaderboardManager.js');
      await mkdir(managerDir, { recursive: true });
      const buggyBlock = [
        '                    const details = [];',
        '                    // Read details if any',
        '                    for (let j = 0; j < entry.m_cDetails && j < 64; j++) {',
        "                        details.push(koffi.decode(detailsArray, 'int32', j));",
        '                    }',
      ].join('\n');
      await writeFile(managerPath, `// a\n${buggyBlock}\n// b\n${buggyBlock}\n`, 'utf8');

      expect(patchSteamworksLeaderboardDecode(dir).status).toBe('patched');
      expect(patchSteamworksLeaderboardDecode(dir).status).toBe('already-patched');
      const fixed = await readFile(managerPath, 'utf8');
      expect(fixed).not.toContain("koffi.decode(detailsArray, 'int32', j)");
      expect(fixed).toContain("koffi.decode(detailsArray, 'int32', detailCount)");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
