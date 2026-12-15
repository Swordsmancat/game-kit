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

export interface MetaProfileService<
  TProfile extends MetaProfileState<TAchievementId, THintId>,
  TContext = unknown,
  TAchievementId extends string = string,
  THintId extends string = string,
  TReward = unknown,
> {
  readonly loadStatus: ProfileLoadResult<TProfile>['status'];
  getProfile(): TProfile;
  /** Applies a pure transform to the profile and persists it (returns whether save succeeded). */
  update(transform: (current: TProfile) => TProfile): boolean;
  save(): boolean;
  reset(): TProfile;
  hasSeenHint(hintId: THintId): boolean;
  markHintSeen(hintId: THintId): boolean;
  /**
   * Evaluates declarative achievements, applies unlocked ids via `applyUnlock`, persists the profile,
   * and forwards any `steamId`s to `onSyncSteamAchievement`.
   */
  settleAchievements(
    context: TContext,
    applyUnlock?: (current: TProfile, evaluation: AchievementEvaluation<TContext, TAchievementId, TReward>) => TProfile,
  ): Promise<AchievementEvaluation<TContext, TAchievementId, TReward>>;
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

      const service: MetaProfileService<TProfile, TContext, TAchievementId, THintId, TReward> = {
        loadStatus: initial.status,

        getProfile() {
          return profile;
        },

        update(transform) {
          const next = transform(profile);
          if (next === profile) return true;
          profile = next;
          return store.save(profile);
        },

        save() {
          return store.save(profile);
        },

        reset() {
          profile = store.reset();
          return profile;
        },

        hasSeenHint(hintId) {
          return hasSeenHint(profile.seenHints, hintId);
        },

        markHintSeen(hintId) {
          const nextHints = markHintSeen(profile.seenHints, hintId);
          if (nextHints === profile.seenHints) return true;
          profile = { ...profile, seenHints: nextHints };
          return store.save(profile);
        },

        async settleAchievements(context, applyUnlock) {
          const evaluation = evaluateAchievements(defs, profile.achievements, context);
          if (evaluation.newlyUnlocked.length > 0) {
            profile = applyUnlock
              ? applyUnlock(profile, evaluation)
              : { ...profile, achievements: evaluation.unlockedIds };
            store.save(profile);
            if (options.onSyncSteamAchievement) {
              for (const steamId of evaluation.newSteamIds) {
                try {
                  await options.onSyncSteamAchievement(steamId);
                } catch {
                  // Platform achievement sync is best-effort and must never fail run settlement.
                }
              }
            }
          }
          return evaluation;
        },
      };

      ctx.provide(
        META_PROFILE_SERVICE,
        service as unknown as MetaProfileService<MetaProfileState, unknown, string, string, unknown>,
      );
    },
  };
}
