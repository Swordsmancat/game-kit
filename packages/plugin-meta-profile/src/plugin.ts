import { createServiceToken, type GamePlugin } from '@game-kit/core';
import {
  evaluateAchievements,
  hasSeenHint,
  markHintSeen,
  type AchievementDef,
  type AchievementEvaluation,
} from './achievements';
import { createProfileStore, type ProfileLoadResult, type ProfileStoreOptions } from './profileStore';

export const META_PROFILE_PLUGIN_ID = 'meta-profile';

export interface MetaProfileState<TAchievementId extends string = string, THintId extends string = string> {
  readonly achievements: readonly TAchievementId[];
  readonly seenHints: readonly THintId[];
}

export interface AchievementSettlementResult<TContext, TAchievementId extends string = string, TReward = unknown>
  extends AchievementEvaluation<TContext, TAchievementId, TReward> {
  /** True when local persistence succeeded (or no write was needed); false when local storage rejected the write. */
  readonly saved: boolean;
  /** Steam achievement IDs successfully synced during this settlement call. */
  readonly syncedSteamIds: readonly string[];
  /** Steam achievement IDs still pending retry (e.g. platform offline). */
  readonly pendingSteamIds: readonly string[];
}

export interface SteamSyncResult {
  readonly synced: readonly string[];
  readonly pending: readonly string[];
}

export interface MetaProfileService<
  TProfile extends MetaProfileState<TAchievementId, THintId>,
  TContext = unknown,
  TAchievementId extends string = string,
  THintId extends string = string,
  TReward = unknown,
> {
  readonly loadStatus: ProfileLoadResult<TProfile>['status'];
  getProfile(): TProfile;
  /** Applies a pure transform to the profile and commits it in memory only if persistence succeeds. */
  update(transform: (current: TProfile) => TProfile): boolean;
  save(): boolean;
  reset(): TProfile;
  hasSeenHint(hintId: THintId): boolean;
  markHintSeen(hintId: THintId): boolean;
  /**
   * Evaluates declarative achievements, persists locally before mutating memory or syncing Steam,
   * and queues failed Steam syncs for non-blocking retry.
   */
  settleAchievements(
    context: TContext,
    applyUnlock?: (current: TProfile, evaluation: AchievementEvaluation<TContext, TAchievementId, TReward>) => TProfile,
  ): Promise<AchievementSettlementResult<TContext, TAchievementId, TReward>>;
  /** Returns Steam achievement IDs queued for retry after an offline or failed platform sync. */
  getPendingSteamSync(): readonly string[];
  /**
   * Retries pending Steam achievement syncs. Pass `{ includeUnlocked: true }` after restart/reconnect
   * to idempotently reconcile all locally unlocked achievements with Steam.
   */
  syncPendingSteamAchievements(opts?: { readonly includeUnlocked?: boolean }): Promise<SteamSyncResult>;
}

export const META_PROFILE_SERVICE = createServiceToken<
  MetaProfileService<MetaProfileState, unknown, string, string, unknown>
>('meta-profile');

export interface MetaProfilePluginOptions<
  TProfile extends MetaProfileState<TAchievementId, THintId>,
  TContext = unknown,
  TAchievementId extends string = string,
  THintId extends string = string,
  TReward = unknown,
> extends ProfileStoreOptions<TProfile> {
  readonly achievements?: readonly AchievementDef<TContext, TAchievementId, TReward>[];
  readonly onCorruptLoad?: (status: 'corrupt') => void;
  /** Optional platform callback invoked for each newly unlocked achievement carrying a `steamId`. */
  readonly onSyncSteamAchievement?: (steamId: string) => Promise<boolean> | boolean;
}

/**
 * Opt-in cross-run meta-progression plugin for `@game-kit/core`'s `GameHost`.
 */
export function createMetaProfilePlugin<
  TProfile extends MetaProfileState<TAchievementId, THintId>,
  TContext = unknown,
  TAchievementId extends string = string,
  THintId extends string = string,
  TReward = unknown,
>(options: MetaProfilePluginOptions<TProfile, TContext, TAchievementId, THintId, TReward>): GamePlugin {
  return {
    id: META_PROFILE_PLUGIN_ID,
    setup(ctx) {
      const store = createProfileStore<TProfile>({
        ...options,
        getStorage: options.getStorage ?? (() => ctx.storage),
      });

      const initial = store.loadDetailed();
      if (initial.status === 'corrupt') options.onCorruptLoad?.('corrupt');
      let profile = initial.profile;
      const defs = options.achievements ?? [];
      const pendingSteamSync = new Set<string>();

      const flushPendingSteamSync = async (includeUnlocked = false): Promise<SteamSyncResult> => {
        if (includeUnlocked) {
          const unlocked = new Set<string>(profile.achievements);
          for (const def of defs) {
            if (def.steamId && unlocked.has(def.id)) {
              pendingSteamSync.add(def.steamId);
            }
          }
        }
        const synced: string[] = [];
        if (options.onSyncSteamAchievement && pendingSteamSync.size > 0) {
          for (const steamId of [...pendingSteamSync]) {
            try {
              const ok = await options.onSyncSteamAchievement(steamId);
              if (ok) {
                pendingSteamSync.delete(steamId);
                synced.push(steamId);
              }
            } catch {
              // Keep queued for retry; platform failures never block local settlement.
            }
          }
        }
        return { synced, pending: [...pendingSteamSync] };
      };

      const service: MetaProfileService<TProfile, TContext, TAchievementId, THintId, TReward> = {
        loadStatus: initial.status,

        getProfile() {
          return profile;
        },

        update(transform) {
          const next = transform(profile);
          if (next === profile) return true;
          if (!store.save(next)) return false;
          profile = next;
          return true;
        },

        save() {
          return store.save(profile);
        },

        reset() {
          profile = store.reset();
          pendingSteamSync.clear();
          return profile;
        },

        hasSeenHint(hintId) {
          return hasSeenHint(profile.seenHints, hintId);
        },

        markHintSeen(hintId) {
          const nextHints = markHintSeen(profile.seenHints, hintId);
          if (nextHints === profile.seenHints) return true;
          const next = { ...profile, seenHints: nextHints };
          if (!store.save(next)) return false;
          profile = next;
          return true;
        },

        async settleAchievements(context, applyUnlock) {
          const evaluation = evaluateAchievements(defs, profile.achievements, context);
          if (evaluation.newlyUnlocked.length > 0) {
            const next = applyUnlock
              ? applyUnlock(profile, evaluation)
              : { ...profile, achievements: evaluation.unlockedIds };
            if (!store.save(next)) {
              return {
                ...evaluation,
                saved: false,
                syncedSteamIds: [],
                pendingSteamIds: [...pendingSteamSync],
              };
            }
            profile = next;
            for (const steamId of evaluation.newSteamIds) {
              pendingSteamSync.add(steamId);
            }
          }
          const syncResult = await flushPendingSteamSync(false);
          return {
            ...evaluation,
            saved: true,
            syncedSteamIds: syncResult.synced,
            pendingSteamIds: syncResult.pending,
          };
        },

        getPendingSteamSync() {
          return [...pendingSteamSync];
        },

        syncPendingSteamAchievements(opts) {
          return flushPendingSteamSync(opts?.includeUnlocked === true);
        },
      };

      ctx.provide(
        META_PROFILE_SERVICE,
        service as unknown as MetaProfileService<MetaProfileState, unknown, string, string, unknown>,
      );
    },
  };
}
