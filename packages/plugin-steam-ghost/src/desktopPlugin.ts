import type { DesktopHostPlugin } from '@game-kit/desktop-host';
import type { SteamService } from '@game-kit/plugin-steam';
import { DEFAULT_MAX_SNAPSHOT_BYTES } from './envelope';
import { SteamGhostProvider, type SteamGhostProviderOptions } from './providers/steamGhostProvider';
import {
  STEAM_GHOST_PLUGIN_ID,
  type GhostOwner,
  type GhostQuery,
  type HostGhostDto,
  type HostGhostSubmitMeta,
  type SnapshotCodec,
} from './types';

function asUint8Array(payload: unknown): Uint8Array {
  if (payload instanceof Uint8Array) return payload;
  if (ArrayBuffer.isView(payload)) return new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength);
  if (payload instanceof ArrayBuffer) return new Uint8Array(payload);
  throw new Error('Expected Uint8Array snapshot payload');
}

export interface SteamGhostDesktopPluginOptions<TSnapshot> extends SteamGhostProviderOptions {
  /** Resolver returning the active `SteamService` initialized by `@game-kit/plugin-steam`. */
  readonly getSteamService: () => SteamService | null;
  readonly codec: SnapshotCodec<TSnapshot>;
}

/**
 * Opt-in main-process plugin wiring Steam ghost submission/fetching onto `@game-kit/desktop-host`.
 * Validates snapshot size, metadata match, live Steam account ownership, and timeouts before/after Steam IPC.
 */
export function createSteamGhostDesktopPlugin<TSnapshot>(
  options: SteamGhostDesktopPluginOptions<TSnapshot>,
): DesktopHostPlugin {
  const maxBytes = options.codec.maxBytes ?? DEFAULT_MAX_SNAPSHOT_BYTES;
  const expectedPoolTag = options.codec.poolTag ?? 0;

  return {
    id: STEAM_GHOST_PLUGIN_ID,

    setup(ctx) {
      const requireService = (): SteamService => {
        const svc = options.getSteamService();
        if (!svc) throw new Error('Steam service unavailable');
        return svc;
      };

      ctx.ipcMain.handle(ctx.ipcChannel('submit'), async (_event, rawBytes: unknown, metaRaw: unknown) => {
        const bytes = asUint8Array(rawBytes);
        if (bytes.length < 1 || bytes.length > maxBytes) {
          throw new Error(`Invalid snapshot byte length: ${bytes.length}`);
        }
        const meta = metaRaw as HostGhostSubmitMeta;
        if ((meta.poolTag ?? 0) !== expectedPoolTag) {
          throw new Error('Wrong ghost pool tag');
        }
        const snapshot = options.codec.decode(bytes);
        const decodedMeta = options.codec.metaOf(snapshot);
        if (
          decodedMeta.bucket !== meta.bucket ||
          decodedMeta.scoreKey !== meta.scoreKey ||
          decodedMeta.contentVersion !== options.codec.contentVersion ||
          (decodedMeta.poolTag ?? 0) !== expectedPoolTag
        ) {
          throw new Error('Mismatched ghost submission metadata');
        }

        const svc = requireService();
        await svc.runWithAccount(
          'Steam ghost upload',
          (port, signal) => {
            const pool = new SteamGhostProvider(port, options.codec, { ...options, strict: true });
            return pool.submit(snapshot, signal);
          },
          meta.ownerId,
        );
        return true;
      });

      ctx.ipcMain.handle(
        ctx.ipcChannel('fetch'),
        async (_event, queryRaw: unknown, ownerRaw: unknown): Promise<HostGhostDto | null> => {
          const query = queryRaw as GhostQuery;
          const owner = ownerRaw as GhostOwner | undefined;
          if (!Number.isFinite(query.seed) || (query.poolTag ?? 0) !== expectedPoolTag) {
            throw new Error('Invalid opponent query');
          }
          if (options.codec.isValidQuery && !options.codec.isValidQuery(query)) {
            throw new Error('Invalid opponent query');
          }

          const svc = requireService();
          const ghost = await svc.runWithAccount(
            'Steam ghost download',
            (port, signal) => {
              const pool = new SteamGhostProvider(port, options.codec, { ...options, strict: true });
              return pool.fetchOpponent(query, signal);
            },
            owner?.id,
          );
          if (!ghost) return null;
          return {
            ownerId: ghost.ownerId,
            ownerName: ghost.ownerName,
            source: ghost.source,
            bytes: options.codec.encode(ghost.snapshot),
          };
        },
      );
    },
  };
}
