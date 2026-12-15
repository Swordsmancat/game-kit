export const STEAM_PLUGIN_ID = 'steam';
export const STEAM_DEV_APP_ID = 480;
export const STEAM_MAX_LEADERBOARD_DETAILS = 64;
export const INVALID_UGC_HANDLE = 0xffffffffffffffffn;

export interface SteamStatus {
  readonly enabled: boolean;
  readonly available: boolean;
  readonly steamId: string | null;
  readonly personaName: string | null;
  readonly overlayAvailable?: boolean;
  readonly reason?: string;
}

/** Renderer-side bridge exposed by `@game-kit/plugin-steam/preload` under `hostBridge.plugins.steam`. */
export interface SteamBridge {
  getStatus(): SteamStatus;
  reconnect(): Promise<void>;
  unlockAchievement?(apiName: string): Promise<boolean>;
}

export interface StoredLeaderboardRow {
  readonly ownerId: string;
  readonly ownerName: string;
  readonly details: readonly number[];
  readonly ugcHandle?: bigint;
}

export interface RemoteUgcClient {
  shareFile(filename: string, bytes: Uint8Array): Promise<bigint | null>;
  downloadUgc(ugcHandle: bigint): Promise<Uint8Array | null>;
}

/**
 * Minimal Steamworks leaderboard & UGC port.
 * Downstream plugins (e.g. async multiplayer ghost pools) depend on this interface instead of touching native FFI directly.
 */
export interface SteamLeaderboardPort {
  selfId(): string;
  open(name: string): Promise<{ handle: bigint; entryCount: number } | null>;
  upload(handle: bigint, score: number, details: number[]): Promise<boolean>;
  downloadAroundSelf(handle: bigint, before: number, after: number): Promise<StoredLeaderboardRow[]>;
  downloadRange(handle: bigint, firstRank: number, lastRank: number): Promise<StoredLeaderboardRow[]>;
  shareFile?(filename: string, bytes: Uint8Array): Promise<bigint | null>;
  attachUgc?(handle: bigint, ugcHandle: bigint): Promise<boolean>;
  downloadUgc?(ugcHandle: bigint): Promise<Uint8Array | null>;
}

export interface SteamAchievementPort {
  activate(apiName: string): boolean;
  isActivated?(apiName: string): boolean;
}

export interface SteamSession {
  readonly port: SteamLeaderboardPort;
  readonly achievements?: SteamAchievementPort;
  readonly personaName?: string | null;
  readonly overlayAvailable?: boolean;
  shutdown(): void;
}

export interface SteamSessionOptions {
  readonly appId: number;
  /** Folder holding Steamworks SDK's `redistributable_bin`. */
  readonly sdkPath?: string;
  /** Maximum UGC payload size in bytes for `downloadUgc` validation. Default: `65536`. */
  readonly maxUgcBytes?: number;
}

export function isValidUgcHandle(handle: bigint | null | undefined): handle is bigint {
  return typeof handle === 'bigint' && handle > 0n && handle < INVALID_UGC_HANDLE;
}
