import { describe, expect, it, vi } from 'vitest';
import { createGameHost, createMemoryStorage } from '@game-kit/core';
import {
  META_PROFILE_SERVICE,
  createMetaProfilePlugin,
  createProfileStore,
  evaluateAchievements,
  hasSeenHint,
  markHintSeen,
  type AchievementDef,
  type MetaProfileService,
  type MetaProfileState,
} from '@game-kit/plugin-meta-profile';

interface DemoProfile extends MetaProfileState<'first_win' | 'high_score', 'shop_tip' | 'boss_tip'> {
  readonly format: number;
  readonly runs: number;
  readonly titles: readonly string[];
}

const defaultDemoProfile = (): DemoProfile => ({
  format: 2,
  runs: 0,
  achievements: [],
  seenHints: [],
  titles: [],
});

const parseDemoProfile = (raw: string): DemoProfile | null => {
  try {
    const obj = JSON.parse(raw) as Partial<DemoProfile>;
    if (!obj || typeof obj !== 'object' || typeof obj.runs !== 'number') return null;
    return {
      format: 2,
      runs: obj.runs,
      achievements: Array.isArray(obj.achievements) ? obj.achievements : [],
      seenHints: Array.isArray(obj.seenHints) ? obj.seenHints : [],
      titles: Array.isArray(obj.titles) ? obj.titles : [],
    };
  } catch {
    return null;
  }
};

const ACHIEVEMENTS: readonly AchievementDef<{ wins: number; score: number }, 'first_win' | 'high_score', { title: string }>[] = [
  {
    id: 'first_win',
    steamId: 'ACH_FIRST_WIN',
    name: 'First Victory',
    condition: 'Win 1 battle',
    reward: { title: 'Initiate' },
    test: (run) => run.wins >= 1,
  },
  {
    id: 'high_score',
    steamId: 'ACH_HIGH_SCORE',
    name: 'Master Scorer',
    condition: 'Score >= 1000',
    reward: { title: 'Grandmaster' },
    test: (run) => run.score >= 1000,
  },
];

describe('@game-kit/plugin-meta-profile', () => {
  it('migrates legacy profile with read-back verification and refuses to overwrite corrupt data', () => {
    const storage = createMemoryStorage({
      'demo.profile.v1': JSON.stringify({ format: 1, runs: 7, achievements: ['first_win'], seenHints: ['shop_tip'] }),
    });

    const store = createProfileStore<DemoProfile>({
      key: 'demo.profile.v2',
      legacyKey: 'demo.profile.v1',
      defaults: defaultDemoProfile,
      parse: parseDemoProfile,
      serialize: (p) => JSON.stringify(p),
      getStorage: () => storage,
    });

    const loaded = store.loadDetailed();
    expect(loaded.status).toBe('migrated');
    expect(loaded.profile.runs).toBe(7);
    expect(storage.getItem('demo.profile.v2')).toContain('"runs":7');

    // Corrupt current slot: load reports corrupt and save REFUSES to overwrite the disk content
    storage.setItem('demo.profile.v2', '{broken-json');
    const onError = vi.fn();
    expect(store.load(onError).runs).toBe(0);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(store.save({ ...defaultDemoProfile(), runs: 1 })).toBe(false);
    expect(storage.getItem('demo.profile.v2')).toBe('{broken-json');

    // Explicit reset overwrites intentionally
    const fresh = store.reset();
    expect(fresh.runs).toBe(0);
    expect(store.save({ ...fresh, runs: 2 })).toBe(true);
    expect(store.load().runs).toBe(2);
  });

  it('evaluates achievements, tracks one-time hints, and syncs newly unlocked Steam achievements via GameHost', async () => {
    const storage = createMemoryStorage();
    const syncedSteamIds: string[] = [];

    const host = createGameHost({ appId: 'meta-test', hostBridge: null, storage }).use(
      createMetaProfilePlugin<DemoProfile, { wins: number; score: number }, 'first_win' | 'high_score', 'shop_tip' | 'boss_tip', { title: string }>({
        key: 'demo.profile.v2',
        defaults: defaultDemoProfile,
        parse: parseDemoProfile,
        serialize: (p) => JSON.stringify(p),
        achievements: ACHIEVEMENTS,
        onSyncSteamAchievement: async (steamId) => {
          syncedSteamIds.push(steamId);
          return true;
        },
      }),
    );

    await host.start();
    const meta = host.require(META_PROFILE_SERVICE) as unknown as MetaProfileService<
      DemoProfile,
      { wins: number; score: number },
      'first_win' | 'high_score',
      'shop_tip' | 'boss_tip',
      { title: string }
    >;

    expect(meta.hasSeenHint('shop_tip')).toBe(false);
    expect(meta.markHintSeen('shop_tip')).toBe(true);
    expect(meta.hasSeenHint('shop_tip')).toBe(true);
    expect(hasSeenHint(markHintSeen([], 'boss_tip'), 'boss_tip')).toBe(true);

    const first = await meta.settleAchievements({ wins: 1, score: 250 }, (cur, evalRes) => ({
      ...cur,
      runs: cur.runs + 1,
      achievements: evalRes.unlockedIds,
      titles: [...cur.titles, ...evalRes.newlyUnlocked.map((a) => a.reward!.title)],
    }));

    expect(first.newlyUnlocked.map((a) => a.id)).toEqual(['first_win']);
    expect(syncedSteamIds).toEqual(['ACH_FIRST_WIN']);
    expect(meta.getProfile().titles).toEqual(['Initiate']);

    // Re-evaluating with same condition yields no duplicate unlock or duplicate Steam sync
    const repeat = await meta.settleAchievements({ wins: 1, score: 250 });
    expect(repeat.newlyUnlocked).toEqual([]);
    expect(syncedSteamIds).toEqual(['ACH_FIRST_WIN']);

    // Pure evaluator check
    const pureEval = evaluateAchievements(ACHIEVEMENTS, ['first_win'], { wins: 3, score: 1500 });
    expect(pureEval.newlyUnlocked.map((a) => a.id)).toEqual(['high_score']);
    expect(pureEval.newSteamIds).toEqual(['ACH_HIGH_SCORE']);
  });
});
