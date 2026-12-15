export interface AchievementDef<TContext, TId extends string = string, TReward = unknown> {
  readonly id: TId;
  /** Optional Steamworks achievement API name (e.g. `'ACH_FIRST_WIN'`). */
  readonly steamId?: string;
  readonly name: string;
  readonly condition: string;
  readonly rewardText?: string;
  readonly reward?: TReward;
  readonly test: (context: TContext) => boolean;
}

export interface AchievementEvaluation<TContext, TId extends string = string, TReward = unknown> {
  readonly unlockedIds: readonly TId[];
  readonly newlyUnlocked: readonly AchievementDef<TContext, TId, TReward>[];
  readonly newSteamIds: readonly string[];
}

/**
 * Evaluates declarative achievements against a run/event context, returning only newly earned entries
 * plus their Steam API names for optional platform sync.
 */
export function evaluateAchievements<TContext, TId extends string = string, TReward = unknown>(
  defs: readonly AchievementDef<TContext, TId, TReward>[],
  alreadyUnlocked: readonly TId[],
  context: TContext,
): AchievementEvaluation<TContext, TId, TReward> {
  const known = new Set<TId>(alreadyUnlocked);
  const newlyUnlocked: AchievementDef<TContext, TId, TReward>[] = [];
  const newSteamIds: string[] = [];

  for (const def of defs) {
    if (known.has(def.id)) continue;
    if (def.test(context)) {
      known.add(def.id);
      newlyUnlocked.push(def);
      if (def.steamId) newSteamIds.push(def.steamId);
    }
  }

  return {
    unlockedIds: [...known],
    newlyUnlocked,
    newSteamIds,
  };
}

/** Returns true when `hintId` has already been recorded in `seen`. */
export function hasSeenHint<THint extends string>(seen: readonly THint[], hintId: THint): boolean {
  return seen.includes(hintId);
}

/** Purely adds `hintId` to `seen` if absent (preserves input reference when already seen). */
export function markHintSeen<THint extends string>(seen: readonly THint[], hintId: THint): readonly THint[] {
  if (seen.includes(hintId)) return seen;
  return [...seen, hintId];
}
