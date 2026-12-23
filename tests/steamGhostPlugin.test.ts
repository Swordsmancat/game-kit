import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createGameHost, createMemoryStorage } from '@game-kit/core';
import { createHostPreloadBridge, createUserDataStore, mountDesktopPlugins } from '@game-kit/desktop-host';
import {
  createSteamDesktopPlugin,
  type SteamLeaderboardPort,
  type SteamService,
  type StoredLeaderboardRow,
} from '@game-kit/plugin-steam';
import {
  ATTACHMENT_STUB_MAGIC,
  GhostSnapshotError,
  MAX_INLINE_PAYLOAD_BYTES,
  MemoryGhostProvider,
  ResilientGhostProvider,
  SplitGhostProvider,
  SteamGhostProvider,
  StorageGhostProvider,
  bytesToDetails,
  createMemoryGhostPool,
  createSteamGhostDesktopPlugin,
  detailsMagic,
  encodeAttachmentStub,
  fnv1a32,
  packInlineEnvelope,
  parseAttachmentStub,
  unpackInlineEnvelope,
  type SnapshotCodec,
} from '@game-kit/plugin-steam-ghost';
import { createSteamGhostPreloadExtension } from '@game-kit/plugin-steam-ghost/preload';
import { createSteamGhostRendererPlugin, STEAM_GHOST_SERVICE } from '@game-kit/plugin-steam-ghost/renderer';
import { createMockIpcBus } from './desktopHost.test';

interface DemoBuild {
  readonly contentVersion: number;
  readonly poolTag: number;
  readonly floor: number;
  readonly wins: number;
  readonly deck: readonly number[];
}

const demoCodec: SnapshotCodec<DemoBuild> = {
  contentVersion: 5,
  poolTag: 1,
  encode(snap) {
    return new TextEncoder().encode(JSON.stringify(snap));
  },
  decode(bytes) {
    try {
      const parsed = JSON.parse(new TextDecoder().decode(bytes)) as DemoBuild;
      if (typeof parsed.floor !== 'number' || typeof parsed.wins !== 'number' || !Array.isArray(parsed.deck)) {
        throw new GhostSnapshotError('malformed', 'invalid demo snapshot');
      }
      return parsed;
    } catch (error) {
      if (error instanceof GhostSnapshotError) throw error;
      throw new GhostSnapshotError('malformed', 'corrupt JSON snapshot');
    }
  },
  metaOf: (snap) => ({
    bucket: snap.floor,
    scoreKey: snap.wins,
    contentVersion: snap.contentVersion,
    poolTag: snap.poolTag,
  }),
  isValidQuery: (q) => Number.isInteger(q.bucket) && q.bucket >= 1 && q.bucket <= 20 && q.scoreKey >= 0,
};

/** Minimal in-memory FakeSteam supporting both inline leaderboard details and shared UGC attachments. */
class FakeSteamBackend {
  private nextBoardHandle = 1n;
  private nextUgcHandle = 100n;
  private readonly boards = new Map<
    string,
    { handle: bigint; entries: Map<string, { score: number; details: number[]; ugcHandle: bigint }> }
  >();
  private readonly boardsByHandle = new Map<bigint, string>();
  readonly ugcFiles = new Map<bigint, Uint8Array>();

  portFor(selfId: string): SteamLeaderboardPort {
    return {
      selfId: () => selfId,
      open: async (name) => {
        let board = this.boards.get(name);
        if (!board) {
          const handle = this.nextBoardHandle++;
          board = { handle, entries: new Map() };
          this.boards.set(name, board);
          this.boardsByHandle.set(handle, name);
        }
        return { handle: board.handle, entryCount: board.entries.size };
      },
      upload: async (handle, score, details) => {
        const name = this.boardsByHandle.get(handle);
        if (!name) return false;
        this.boards.get(name)!.entries.set(selfId, { score, details: [...details], ugcHandle: 0n });
        return true;
      },
      downloadAroundSelf: async (handle) => this.rowsFor(handle),
      downloadRange: async (handle, first, last) => this.rowsFor(handle).slice(first - 1, last),
      shareFile: async (_filename, bytes) => {
        const handle = this.nextUgcHandle++;
        this.ugcFiles.set(handle, bytes.slice());
        return handle;
      },
      attachUgc: async (handle, ugcHandle) => {
        const name = this.boardsByHandle.get(handle);
        const entry = name ? this.boards.get(name)?.entries.get(selfId) : undefined;
        if (!entry) return false;
        entry.ugcHandle = ugcHandle;
        return true;
      },
      downloadUgc: async (ugcHandle) => this.ugcFiles.get(ugcHandle)?.slice() ?? null,
    };
  }

  private rowsFor(handle: bigint): StoredLeaderboardRow[] {
    const name = this.boardsByHandle.get(handle);
    if (!name) return [];
    return [...this.boards.get(name)!.entries.entries()]
      .sort((a, b) => b[1].score - a[1].score)
      .map(([ownerId, entry]) => ({
        ownerId,
        ownerName: `User ${ownerId}`,
        details: entry.details,
        ugcHandle: entry.ugcHandle,
      }));
  }
}

describe('@game-kit/plugin-steam-ghost', () => {
  it('packs/unpacks inline envelopes, detects checksum tampering, and round-trips UGC stubs', () => {
    const payload = new Uint8Array([10, 20, 30, 40, 50]);
    const packed = packInlineEnvelope({
      poolTag: 1,
      contentVersion: 5,
      bucket: 3,
      scoreKey: 2,
      payload,
    });
    const unpacked = unpackInlineEnvelope(packed);
    expect(unpacked.payload).toEqual(payload);
    expect(unpacked.bucket).toBe(3);

    // Flipping any payload byte fails FNV-1a checksum
    const tampered = packed.slice();
    tampered[8] = tampered[8]! ^ 0xff;
    expect(() => unpackInlineEnvelope(tampered)).toThrow(/checksum/);

    const stubDetails = encodeAttachmentStub({
      poolTag: 1,
      contentVersion: 5,
      bucket: 9,
      scoreKey: 6,
      byteLength: 1024,
      checksum32: fnv1a32(payload),
      ugcHandle: 987654321n,
    });
    expect(detailsMagic(stubDetails)).toBe(ATTACHMENT_STUB_MAGIC);
    expect(parseAttachmentStub(stubDetails)).toEqual({
      poolTag: 1,
      contentVersion: 5,
      bucket: 9,
      scoreKey: 6,
      byteLength: 1024,
      checksum32: fnv1a32(payload),
      ugcHandle: 987654321n,
    });
    expect(bytesToDetails(new Uint8Array([1, 2, 3, 4])).length).toBe(1);
  });

  it('keeps inline submissions usable after an unavailable attachment transport', async () => {
    const backend = new FakeSteamBackend();
    const port = backend.portFor('alice');
    const alice = new SteamGhostProvider({ ...port, shareFile: async () => { throw new Error('UGC attachment transport is unavailable'); } }, demoCodec, { strict: true });
    const bob = new SteamGhostProvider(backend.portFor('bob'), demoCodec, { strict: true });
    const small: DemoBuild = { contentVersion: 5, poolTag: 1, floor: 3, wins: 2, deck: [1, 2, 3] };
    await expect(alice.submit({ ...small, deck: Array.from({ length: 120 }, (_, i) => i) })).rejects.toThrow(/UGC attachment/);
    await alice.submit(small);
    expect(await bob.fetchOpponent({ bucket: 3, scoreKey: 2, seed: 42 })).toMatchObject({ ownerId: 'alice', snapshot: small });
  });

  it('round-trips both inline and UGC-overflow snapshots on SteamGhostProvider and prefers close scoreKey', async () => {
    const backend = new FakeSteamBackend();
    const alice = new SteamGhostProvider(backend.portFor('alice'), demoCodec, { strict: true });
    const bob = new SteamGhostProvider(backend.portFor('bob'), demoCodec, { strict: true });
    const carol = new SteamGhostProvider(backend.portFor('carol'), demoCodec, { strict: true });

    const smallBuild: DemoBuild = { contentVersion: 5, poolTag: 1, floor: 3, wins: 2, deck: [1, 2, 3] };
    const farBuild: DemoBuild = { contentVersion: 5, poolTag: 1, floor: 3, wins: 9, deck: [9, 9] };
    const hugeBuild: DemoBuild = {
      contentVersion: 5,
      poolTag: 1,
      floor: 12,
      wins: 8,
      deck: Array.from({ length: 120 }, (_, i) => i),
    };

    expect(demoCodec.encode(smallBuild).length).toBeLessThanOrEqual(MAX_INLINE_PAYLOAD_BYTES);
    expect(demoCodec.encode(hugeBuild).length).toBeGreaterThan(MAX_INLINE_PAYLOAD_BYTES);

    await alice.submit(smallBuild);
    await carol.submit(farBuild);
    // Bob (wins=2) prefers Alice (wins=2) over Carol (wins=9)
    const matched = await bob.fetchOpponent({ bucket: 3, scoreKey: 2, seed: 42 });
    expect(matched).toEqual({
      ownerId: 'alice',
      ownerName: 'User alice',
      source: 'steam',
      snapshot: smallBuild,
    });

    // Huge snapshot spills automatically to Steam UGC attachment and verifies checksum on download
    await alice.submit(hugeBuild);
    expect(backend.ugcFiles.size).toBe(1);
    const matchedHuge = await bob.fetchOpponent({ bucket: 12, scoreKey: 8, seed: 7 });
    expect(matchedHuge?.snapshot).toEqual(hugeBuild);

    // Tampered UGC bytes are rejected cleanly
    for (const [handle, bytes] of backend.ugcFiles.entries()) {
      bytes[0] = bytes[0]! ^ 1;
      backend.ugcFiles.set(handle, bytes);
    }
    expect(await bob.fetchOpponent({ bucket: 12, scoreKey: 8, seed: 7 })).toBeNull();
  });

  it('supports Memory, Storage (LRU eviction), Resilient fallback, and Split ghost providers', async () => {
    const pool = createMemoryGhostPool();
    const memA = new MemoryGhostProvider(pool, demoCodec, { id: 'a', name: 'A' });
    const memB = new MemoryGhostProvider(pool, demoCodec, { id: 'b', name: 'B' });
    const snap: DemoBuild = { contentVersion: 5, poolTag: 1, floor: 2, wins: 1, deck: [7, 8] };

    await memA.submit(snap);
    expect(await memA.fetchOpponent({ bucket: 2, scoreKey: 1, seed: 1 })).toBeNull();
    expect((await memB.fetchOpponent({ bucket: 2, scoreKey: 1, seed: 1 }))?.snapshot).toEqual(snap);

    // StorageGhostProvider evicts oldest owner beyond maxOwners
    const kv = createMemoryStorage();
    const st1 = new StorageGhostProvider(kv, 'ghost.pool', demoCodec, { id: 'p1', name: 'P1' }, { maxOwners: 2 });
    const st2 = new StorageGhostProvider(kv, 'ghost.pool', demoCodec, { id: 'p2', name: 'P2' }, { maxOwners: 2 });
    const st3 = new StorageGhostProvider(kv, 'ghost.pool', demoCodec, { id: 'p3', name: 'P3' }, { maxOwners: 2 });
    await st1.submit(snap);
    await st2.submit(snap);
    await st3.submit(snap);
    expect(st3.ownerCount()).toBe(2);

    // ResilientGhostProvider swallows primary upload/fetch errors and falls back to local pool
    const errors: string[] = [];
    const failing = {
      submit: async () => {
        throw new Error('offline');
      },
      fetchOpponent: async () => {
        throw new Error('timeout');
      },
    };
    const resilient = new ResilientGhostProvider(failing, memB, {
      timeoutMs: 50,
      onError: (stage) => errors.push(stage),
    });
    await resilient.submit(snap);
    const fallbackMatch = await resilient.fetchOpponent({ bucket: 2, scoreKey: 1, seed: 1 });
    expect(fallbackMatch?.snapshot).toEqual(snap);
    expect(errors).toEqual(['submit', 'fetch']);

    // SplitGhostProvider publishes to one pool and draws from another
    const sink = vi.fn(async () => {});
    const split = new SplitGhostProvider({ submit: sink, fetchOpponent: async () => null }, memB);
    await split.submit(snap);
    expect(sink).toHaveBeenCalledTimes(1);
    expect((await split.fetchOpponent({ bucket: 2, scoreKey: 1, seed: 1 }))?.ownerId).toBe('a');
  });

  it('wires Main SteamGhostDesktopPlugin -> Preload -> Renderer GameHost end-to-end', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gamekit-ghost-e2e-'));
    try {
      const backend = new FakeSteamBackend();
      const aliceBus = createMockIpcBus();
      const bobBus = createMockIpcBus();

      const mountClient = async (bus: ReturnType<typeof createMockIpcBus>, id: string, name: string) => {
        let steamSvc: SteamService | null = null;
        const mounted = await mountDesktopPlugins({
          appId: 'com.test.ghost',
          channel: 'steam',
          ipcMain: bus.ipcMain,
          store: createUserDataStore({ baseDir: dir }),
          resourcesPath: dir,
          appRootDir: dir,
          getWindow: () => null,
          plugins: [
            createSteamDesktopPlugin({
              openSession: async () => ({ port: backend.portFor(id), personaName: name, shutdown: vi.fn() }),
              onReady: (svc) => {
                steamSvc = svc;
              },
            }),
            createSteamGhostDesktopPlugin({
              getSteamService: () => steamSvc,
              codec: demoCodec,
            }),
          ],
        });

        const preloadBridge = createHostPreloadBridge({
          ipcRenderer: bus.ipcRenderer,
          channel: 'steam',
          plugins: [createSteamGhostPreloadExtension()],
        });

        const host = createGameHost({ appId: 'com.test.ghost', hostBridge: preloadBridge }).use(
          createSteamGhostRendererPlugin(),
        );
        await host.start();
        const provider = host.require(STEAM_GHOST_SERVICE).createProvider(demoCodec, { id, name });
        return { provider, shutdown: () => mounted.shutdown() };
      };

      const alice = await mountClient(aliceBus, 'steam-alice', 'Alice');
      const bob = await mountClient(bobBus, 'steam-bob', 'Bob');

      const build: DemoBuild = { contentVersion: 5, poolTag: 1, floor: 4, wins: 3, deck: [11, 22, 33] };
      await alice.provider.submit(build);
      const opponent = await bob.provider.fetchOpponent({ bucket: 4, scoreKey: 3, seed: 99 });
      expect(opponent).toEqual({
        ownerId: 'steam-alice',
        ownerName: 'User steam-alice',
        source: 'steam',
        snapshot: build,
      });

      await alice.shutdown();
      await bob.shutdown();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
