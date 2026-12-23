import { createRemoteUgcClient } from './steamRemoteUgc';
import {
  STEAM_MAX_LEADERBOARD_DETAILS,
  type RemoteUgcClient,
  type SteamLeaderboardPort,
  type SteamSession,
  type SteamSessionOptions,
  type StoredLeaderboardRow,
} from './types';

interface SteamLeaderboardEntryLike {
  readonly steamId: string;
  readonly details: readonly number[];
  readonly ugcHandle: string | number | bigint;
}

interface SteamworksSdkInstance {
  setSdkPath(path: string): void;
  init(opts: { appId: number }): boolean;
  runCallbacks(): void;
  shutdown(): void;
  getStatus(): { steamId: string };
  user: { isLoggedOn(): boolean };
  friends: { getFriendPersonaName(steamId: string): string };
  utils?: { isOverlayEnabled?(): boolean };
  achievement?: {
    activate?(apiName: string): boolean;
    isActivated?(apiName: string): boolean;
  };
  leaderboards: {
    findOrCreateLeaderboard(
      name: string,
      sortMethod: unknown,
      displayType: unknown,
    ): Promise<{ handle: bigint; entryCount: number } | null>;
    uploadScore(
      handle: bigint,
      score: number,
      method: unknown,
      details: number[],
    ): Promise<{ success: boolean } | null>;
    downloadLeaderboardEntries(
      handle: bigint,
      dataRequest: unknown,
      start: number,
      end: number,
    ): Promise<SteamLeaderboardEntryLike[]>;
    attachLeaderboardUGC(handle: bigint, ugcHandle: bigint): Promise<boolean>;
  };
}

interface SteamworksLibLike {
  SteamworksSDK: { getInstance(): SteamworksSdkInstance };
  LeaderboardSortMethod: { Descending: unknown };
  LeaderboardDisplayType: { Numeric: unknown };
  LeaderboardUploadScoreMethod: { ForceUpdate: unknown };
  LeaderboardDataRequest: { GlobalAroundUser: unknown; Global: unknown };
}

/**
 * Connects to the running Steam client via `steamworks-ffi-node` (loaded lazily so standalone builds
 * and unit tests never require native Steam libraries).
 */
export async function openSteamSession(options: SteamSessionOptions): Promise<SteamSession> {
  const pkgName = 'steamworks-ffi-node';
  const loaded: unknown = await import(pkgName);
  const lib = (typeof loaded === 'object' && loaded !== null && 'SteamworksSDK' in loaded
    ? loaded
    : (loaded as { default: unknown }).default) as SteamworksLibLike;

  const steam = lib.SteamworksSDK.getInstance();
  if (options.sdkPath) steam.setSdkPath(options.sdkPath);
  if (!steam.init({ appId: options.appId })) {
    throw new Error(
      `Steam did not initialise for app ${options.appId}. Check that Steam is running and logged in, ` +
        'that the account owns the app, and that steamworks_sdk/redistributable_bin holds the Steamworks SDK libraries.',
    );
  }

  try {
    return createSession(steam, lib, options.maxUgcBytes);
  } catch (error) {
    steam.shutdown();
    throw error;
  }
}

function createSession(steam: SteamworksSdkInstance, lib: SteamworksLibLike, maxBytes?: number): SteamSession {
  // Lazy and single-flight: ordinary leaderboards and inline snapshots never bind RemoteStorage.
  let ugc: Promise<RemoteUgcClient> | undefined;
  const attachments = () => ugc ??= createRemoteUgcClient(steam, { maxBytes }).catch(cause => {
    throw new Error('Steam UGC attachment transport is unavailable', { cause });
  });

  const toRows = (entries: readonly SteamLeaderboardEntryLike[]): StoredLeaderboardRow[] =>
    entries.map((entry) => {
      const name = steam.friends.getFriendPersonaName(entry.steamId);
      const known = name !== '' && name !== '[unknown]';
      return {
        ownerId: entry.steamId,
        ownerName: known ? name : `Player ${entry.steamId.slice(-4)}`,
        details: entry.details,
        ugcHandle: BigInt(entry.ugcHandle),
      };
    });

  const port: SteamLeaderboardPort = {
    selfId: () => (steam.user.isLoggedOn() ? steam.getStatus().steamId : ''),
    async open(name) {
      const info = await steam.leaderboards.findOrCreateLeaderboard(
        name,
        lib.LeaderboardSortMethod.Descending,
        lib.LeaderboardDisplayType.Numeric,
      );
      return info ? { handle: info.handle, entryCount: info.entryCount } : null;
    },
    async upload(handle, score, details) {
      if (details.length > STEAM_MAX_LEADERBOARD_DETAILS) {
        throw new Error(
          `A Steam leaderboard entry carries at most ${STEAM_MAX_LEADERBOARD_DETAILS} details, got ${details.length}`,
        );
      }
      const result = await steam.leaderboards.uploadScore(
        handle,
        score,
        lib.LeaderboardUploadScoreMethod.ForceUpdate,
        details,
      );
      return result?.success === true;
    },
    async downloadAroundSelf(handle, before, after) {
      return toRows(
        await steam.leaderboards.downloadLeaderboardEntries(
          handle,
          lib.LeaderboardDataRequest.GlobalAroundUser,
          -before,
          after,
        ),
      );
    },
    async downloadRange(handle, firstRank, lastRank) {
      return toRows(
        await steam.leaderboards.downloadLeaderboardEntries(
          handle,
          lib.LeaderboardDataRequest.Global,
          firstRank,
          lastRank,
        ),
      );
    },
    shareFile: async (filename, bytes) => (await attachments()).shareFile(filename, bytes),
    attachUgc: (handle, ugcHandle) => steam.leaderboards.attachLeaderboardUGC(handle, ugcHandle),
    downloadUgc: async (ugcHandle) => (await attachments()).downloadUgc(ugcHandle),
  };

  const selfId = steam.getStatus().steamId;
  const rawSelfName = selfId ? steam.friends.getFriendPersonaName(selfId) : '';
  const personaName = rawSelfName !== '' && rawSelfName !== '[unknown]' ? rawSelfName : null;
  let overlayAvailable = false;
  try {
    overlayAvailable = Boolean(steam.utils?.isOverlayEnabled?.());
  } catch {
    overlayAvailable = false;
  }

  const achievements = steam.achievement?.activate
    ? {
        activate: (apiName: string) => Boolean(steam.achievement!.activate!(apiName)),
        ...(steam.achievement.isActivated
          ? { isActivated: (apiName: string) => Boolean(steam.achievement!.isActivated!(apiName)) }
          : {}),
      }
    : undefined;

  const pump = setInterval(() => steam.runCallbacks(), 100);
  pump.unref();
  return {
    port,
    ...(achievements ? { achievements } : {}),
    personaName,
    overlayAvailable,
    shutdown() {
      clearInterval(pump);
      steam.shutdown();
    },
  };
}
