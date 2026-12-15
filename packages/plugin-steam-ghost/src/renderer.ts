import {
  createServiceToken,
  DEFAULT_HOST_GLOBAL_KEY,
  getHostPluginApi,
  type GameHostBridge,
  type GamePlugin,
} from '@game-kit/core';
import {
  GhostSnapshotError,
  STEAM_GHOST_PLUGIN_ID,
  type Ghost,
  type GhostOwner,
  type GhostProvider,
  type HostGhostBridge,
  type SnapshotCodec,
} from './types';

export { STEAM_GHOST_PLUGIN_ID, type HostGhostBridge } from './types';

export interface SteamGhostRendererService {
  readonly bridge: HostGhostBridge | null;
  createProvider<TSnapshot>(codec: SnapshotCodec<TSnapshot>, owner: GhostOwner): GhostProvider<TSnapshot>;
}

export const STEAM_GHOST_SERVICE = createServiceToken<SteamGhostRendererService>('steam-ghost');

export function getHostGhostBridge(bridgeOrGlobalKey?: GameHostBridge | string | null): HostGhostBridge | null {
  if (typeof bridgeOrGlobalKey === 'object' && bridgeOrGlobalKey !== null) {
    const api = bridgeOrGlobalKey.plugins?.[STEAM_GHOST_PLUGIN_ID];
    return api && typeof (api as Partial<HostGhostBridge>).submit === 'function' ? (api as HostGhostBridge) : null;
  }
  const key = typeof bridgeOrGlobalKey === 'string' ? bridgeOrGlobalKey : DEFAULT_HOST_GLOBAL_KEY;
  return getHostPluginApi<HostGhostBridge>(STEAM_GHOST_PLUGIN_ID, key);
}

/**
 * Adapts the sandboxed desktop `HostGhostBridge` into a typed `GhostProvider<TSnapshot>` in the renderer.
 */
export function createHostGhostProvider<TSnapshot>(
  bridge: HostGhostBridge,
  codec: SnapshotCodec<TSnapshot>,
  owner: GhostOwner,
): GhostProvider<TSnapshot> {
  if (!owner.id || owner.id === '0') {
    throw new Error('A valid owner account id is required for Steam ghost duels');
  }
  const expectedPoolTag = codec.poolTag ?? 0;

  return {
    async submit(snapshot) {
      const meta = codec.metaOf(snapshot);
      if ((meta.poolTag ?? 0) !== expectedPoolTag) {
        throw new GhostSnapshotError('format', 'Snapshot poolTag does not match codec');
      }
      const uploaded = await bridge.submit(codec.encode(snapshot), {
        bucket: meta.bucket,
        scoreKey: meta.scoreKey,
        poolTag: expectedPoolTag,
        ownerId: owner.id,
        ownerName: owner.name,
      });
      if (uploaded !== true) throw new Error('Ghost upload unconfirmed');
    },

    async fetchOpponent(query) {
      const dto = await bridge.fetchOpponent({ ...query, poolTag: expectedPoolTag }, owner);
      if (!dto) return null;
      if (dto.source !== 'steam' || !dto.ownerId || dto.ownerId === '0' || dto.ownerId === owner.id) return null;
      try {
        const snapshot = codec.decode(dto.bytes);
        const meta = codec.metaOf(snapshot);
        if (meta.bucket !== query.bucket || meta.contentVersion !== codec.contentVersion) return null;
        return {
          ownerId: dto.ownerId,
          ownerName: dto.ownerName,
          source: dto.source,
          snapshot,
        } satisfies Ghost<TSnapshot>;
      } catch (error) {
        if (error instanceof GhostSnapshotError) return null;
        throw error;
      }
    },
  };
}

export interface SteamGhostRendererPluginOptions {
  readonly bridge?: HostGhostBridge | null;
}

export function createSteamGhostRendererPlugin(options: SteamGhostRendererPluginOptions = {}): GamePlugin {
  return {
    id: STEAM_GHOST_PLUGIN_ID,
    setup(ctx) {
      const bridge = options.bridge !== undefined ? options.bridge : getHostGhostBridge(ctx.hostBridge);
      ctx.provide(STEAM_GHOST_SERVICE, {
        bridge,
        createProvider(codec, owner) {
          if (!bridge) throw new Error('Steam ghost desktop bridge is not available in this runtime');
          return createHostGhostProvider(bridge, codec, owner);
        },
      });
    },
  };
}
