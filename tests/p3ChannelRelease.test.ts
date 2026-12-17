import { describe, expect, it } from 'vitest';
import { activeStorage } from '@game-kit/core';
import { createDevWorkbench } from '@game-kit/plugin-dev-workbench';
import { createSteamService, type SteamLeaderboardPort, type SteamSession } from '@game-kit/plugin-steam';

describe('P3 Channel Release Gates: production workbench block, storage-unavailable fallback & Steam reconciliation', () => {
  it('returns null from activeStorage() when localStorage getter throws SecurityError', () => {
    const originalDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError: storage blocked');
      },
    });
    try {
      expect(activeStorage()).toBeNull();
    } finally {
      if (originalDesc) {
        Object.defineProperty(globalThis, 'localStorage', originalDesc);
      } else {
        delete (globalThis as Record<string, unknown>).localStorage;
      }
    }
  });

  it('blocks dev-workbench and direct-jump queries (?workbench, ?repro, ?scene) when enabled is false', () => {
    const wb = createDevWorkbench({
      enabled: false,
      surfaces: [
        {
          group: 'repro',
          id: 'outpost-buy',
          title: 'Repro',
          mount: () => {},
        },
        {
          group: 'scene',
          id: 'stress',
          title: 'Stress',
          mount: () => {},
        },
      ],
    });

    expect(wb.match('?workbench=index')).toBeNull();
    expect(wb.match('?repro=outpost-buy')).toBeNull();
    expect(wb.match('?scene=stress')).toBeNull();
  });

  it('verifies Steam offline fallback, reconnect, achievement unlock, and local-vs-platform leaderboard reconciliation', async () => {
    let allowConnect = false;
    let online = true;
    const unlockedOnSteam = new Set<string>();
    const uploadedScores: Array<{ board: string; score: number }> = [];

    const fakePort: SteamLeaderboardPort = {
      selfId: () => (online ? '76561198000000042' : '0'),
      open: async () => ({ handle: 1n, entryCount: 1 }),
      upload: async (_handle, score) => {
        uploadedScores.push({ board: 'daily_score', score });
        return true;
      },
      downloadAroundSelf: async () => [],
      downloadRange: async () => [],
    };

    const service = await createSteamService({
      appId: 480,
      openSession: async (): Promise<SteamSession> => {
        if (!allowConnect) throw new Error('Steam client not running');
        return {
          personaName: 'ReleaseTester',
          overlayAvailable: true,
          port: fakePort,
          achievements: {
            activate: (apiName: string) => {
              unlockedOnSteam.add(apiName);
              return true;
            },
            isActivated: (apiName: string) => unlockedOnSteam.has(apiName),
          },
          shutdown: () => {
            online = false;
          },
        };
      },
      onLog: () => {},
    });

    // 1. Offline fallback: local settlement still records pending platform sync
    const localAchievements = new Set<string>(['ACH_FIRST_WIN']);
    const localBestScore = 420;
    expect(service.getStatus().enabled).toBe(true);
    expect(service.getStatus().available).toBe(false);
    expect(service.unlockAchievement('ACH_FIRST_WIN')).toBe(false);

    // 2. Reconnect once Steam comes online and reconcile local state -> platform state
    allowConnect = true;
    await service.reconnect();
    expect(service.getStatus().available).toBe(true);
    expect(service.getStatus().personaName).toBe('ReleaseTester');

    for (const ach of localAchievements) {
      expect(service.unlockAchievement(ach)).toBe(true);
    }
    await service.runWithAccount('upload_score', async (port) => {
      const board = await port.open('daily_score');
      expect(board).not.toBeNull();
      return port.upload(board!.handle, localBestScore, []);
    });

    // 3. Verify reconciliation between local state and Steam platform state
    expect([...unlockedOnSteam]).toEqual([...localAchievements]);
    expect(uploadedScores).toEqual([{ board: 'daily_score', score: localBestScore }]);

    service.shutdown();
    expect(service.getStatus().available).toBe(false);
  });
});
