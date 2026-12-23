import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { withTimeout } from '@game-kit/core';
import { openSteamSession } from './steamworksPort';
import {
  STEAM_DEV_APP_ID,
  type SteamLeaderboardPort,
  type SteamSession,
  type SteamSessionOptions,
  type SteamStatus,
} from './types';

const DEFAULT_TIMEOUT_MS = 5000;

export function resolveSdkPath(candidates: readonly (string | undefined)[]): string | undefined {
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (existsSync(join(candidate, 'redistributable_bin', 'win64', 'steam_api64.dll'))) return candidate;
    if (existsSync(join(candidate, 'redistributable_bin'))) return candidate;
  }
  return undefined;
}

export interface SteamServiceOptions {
  /** Steam App ID. Defaults to `480` (Spacewar dev App ID). */
  readonly appId?: number;
  readonly sdkPath?: string;
  readonly timeoutMs?: number;
  /** When true, Steam is intentionally omitted for this build (e.g. standalone/itch.io) and never initialized. */
  readonly standalone?: boolean;
  /** Disables SDK initialization while keeping `enabled: true` (useful for dev/CI flags). */
  readonly disableSteam?: boolean;
  readonly maxUgcBytes?: number;
  /** Injectable session factory for unit testing without native Steam SDK. */
  readonly openSession?: (opts: SteamSessionOptions) => Promise<SteamSession>;
  readonly onLog?: (msg: string) => void;
}

export interface SteamService {
  getStatus(): SteamStatus;
  reconnect(): Promise<void>;
  /** Returns the live Steam leaderboard/UGC port when connected, or null when offline. */
  getLeaderboardPort(): SteamLeaderboardPort | null;
  /** Ensures Steam is currently logged in (and optionally matches `expectedOwnerId`), returning the port. */
  requireAccount(expectedOwnerId?: string): SteamLeaderboardPort;
  /** Executes a Steam operation with timeout and pre/post live-account verification. */
  runWithAccount<T>(
    label: string,
    work: (port: SteamLeaderboardPort, signal: AbortSignal) => Promise<T>,
    expectedOwnerId?: string,
  ): Promise<T>;
  /** Unlocks a Steam achievement by API name when connected; returns `false` offline/standalone. */
  unlockAchievement(apiName: string): boolean;
  shutdown(): void;
}

/**
 * Manages the native Steamworks session lifecycle:
 * - Never initializes native DLLs in `standalone` or `disableSteam` mode
 * - Graceful offline fallback with preserved error reason
 * - Single-flight idempotent `reconnect()` (never opens overlapping SDK sessions or restarts after `shutdown()`)
 * - Live login checks detecting disconnects and account switches before/after async work
 */
export async function createSteamService(options: SteamServiceOptions = {}): Promise<SteamService> {
  const appId = options.appId ?? STEAM_DEV_APP_ID;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const log = options.onLog ?? ((msg: string) => console.warn(msg));
  const opener = options.openSession ?? openSteamSession;

  let session: SteamSession | null = null;
  let initialId: string | undefined;
  let connecting: Promise<void> | undefined;
  let stopped = false;
  let reason = options.standalone ? 'standalone' : options.disableSteam ? 'steam-disabled' : 'Steam offline';

  async function connect(): Promise<void> {
    try {
      const opened = await opener({
        appId,
        ...(options.sdkPath ? { sdkPath: options.sdkPath } : {}),
        ...(options.maxUgcBytes !== undefined ? { maxUgcBytes: options.maxUgcBytes } : {}),
      });
      if (stopped) {
        opened.shutdown();
        return;
      }
      try {
        initialId = opened.port.selfId();
      } catch (error) {
        opened.shutdown();
        throw error;
      }
      session = opened;
      reason = 'Steam offline';
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error);
      log(`[plugin-steam] running offline: ${reason}`);
    }
  }

  async function reconnect(): Promise<void> {
    if (session || stopped || options.standalone || options.disableSteam) return;
    connecting ??= connect().finally(() => {
      connecting = undefined;
    });
    return connecting;
  }

  await reconnect();

  const currentId = (): string | null => {
    const id = session?.port.selfId();
    return id && id !== '0' ? id : null;
  };

  const requireAccount = (expectedOwnerId?: string): SteamLeaderboardPort => {
    const id = currentId();
    if (!session || !id) throw new Error('Steam offline');
    if (expectedOwnerId !== undefined && expectedOwnerId !== id) {
      throw new Error('Steam offline or different account');
    }
    return session.port;
  };

  return {
    reconnect,

    getStatus() {
      const steamId = currentId();
      return {
        enabled: !options.standalone,
        available: steamId !== null,
        steamId,
        personaName: steamId && steamId === initialId ? (session?.personaName ?? null) : null,
        overlayAvailable: Boolean(steamId && session?.overlayAvailable),
        ...(steamId ? {} : { reason }),
      };
    },

    getLeaderboardPort() {
      return currentId() !== null && session ? session.port : null;
    },

    requireAccount,

    async runWithAccount(label, work, expectedOwnerId) {
      const port = requireAccount(expectedOwnerId);
      const result = await withTimeout((signal) => work(port, signal), timeoutMs, label);
      requireAccount(expectedOwnerId);
      return result;
    },

    unlockAchievement(apiName) {
      if (!apiName.trim() || currentId() === null || !session?.achievements) return false;
      try {
        return session.achievements.activate(apiName);
      } catch {
        return false;
      }
    },

    shutdown() {
      if (stopped) return;
      stopped = true;
      const active = session;
      session = null;
      active?.shutdown();
    },
  };
}
