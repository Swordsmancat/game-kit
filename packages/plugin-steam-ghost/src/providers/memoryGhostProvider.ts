import { Rng } from '@game-kit/core';
import {
  bytesToDetails,
  detailsToBytes,
  matchesInlineHeader,
  packInlineEnvelope,
  unpackInlineEnvelope,
} from '../envelope';
import {
  GhostSnapshotError,
  type Ghost,
  type GhostOwner,
  type GhostProvider,
  type GhostQuery,
  type SnapshotCodec,
} from '../types';

export interface MemoryGhostEntry {
  readonly name: string;
  readonly details: readonly number[];
}

/** `bucket -> ownerId -> stored envelope`. Providers sharing one pool see each other's snapshots. */
export type MemoryGhostPool = Map<number, Map<string, MemoryGhostEntry>>;

export function createMemoryGhostPool(): MemoryGhostPool {
  return new Map();
}

export function pickGhostCandidate<TSnapshot>(
  candidates: readonly Ghost<TSnapshot>[],
  codec: SnapshotCodec<TSnapshot>,
  query: GhostQuery,
  scoreTolerance = 1,
): Ghost<TSnapshot> | null {
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => (a.ownerId < b.ownerId ? -1 : a.ownerId > b.ownerId ? 1 : 0));
  const close = sorted.filter((g) => Math.abs(codec.metaOf(g.snapshot).scoreKey - query.scoreKey) <= scoreTolerance);
  return new Rng(query.seed).pick(close.length > 0 ? close : sorted);
}

/**
 * In-memory ghost pool for tests and headless balance simulations.
 * Exercises the exact binary envelope + codec path used on the network.
 */
export class MemoryGhostProvider<TSnapshot> implements GhostProvider<TSnapshot> {
  private readonly pool: MemoryGhostPool;
  private readonly codec: SnapshotCodec<TSnapshot>;
  private readonly self: GhostOwner;
  private readonly poolTag: number;
  private readonly scoreTolerance: number;
  private readonly decodeCache = new WeakMap<readonly number[], TSnapshot | null>();

  constructor(
    pool: MemoryGhostPool,
    codec: SnapshotCodec<TSnapshot>,
    self: GhostOwner,
    options: { readonly scoreTolerance?: number } = {},
  ) {
    this.pool = pool;
    this.codec = codec;
    this.self = self;
    this.poolTag = codec.poolTag ?? 0;
    this.scoreTolerance = options.scoreTolerance ?? 1;
  }

  async submit(snapshot: TSnapshot): Promise<void> {
    const meta = this.codec.metaOf(snapshot);
    if ((meta.poolTag ?? 0) !== this.poolTag) {
      throw new GhostSnapshotError('format', 'wrong memory pool tag');
    }
    const envelope = packInlineEnvelope({
      poolTag: this.poolTag,
      contentVersion: meta.contentVersion,
      bucket: meta.bucket,
      scoreKey: meta.scoreKey,
      payload: this.codec.encode(snapshot),
    });
    const details = bytesToDetails(envelope);

    let bucketMap = this.pool.get(meta.bucket);
    if (!bucketMap) {
      bucketMap = new Map();
      this.pool.set(meta.bucket, bucketMap);
    }
    const prev = bucketMap.get(this.self.id);
    if (
      prev &&
      prev.name === this.self.name &&
      prev.details.length === details.length &&
      prev.details.every((v, i) => v === details[i])
    ) {
      return;
    }
    bucketMap.set(this.self.id, { name: this.self.name, details });
  }

  async fetchOpponent(query: GhostQuery): Promise<Ghost<TSnapshot> | null> {
    const ghosts: Ghost<TSnapshot>[] = [];
    for (const [ownerId, entry] of this.pool.get(query.bucket) ?? []) {
      if (ownerId === this.self.id) continue;
      let snapshot = this.decodeCache.get(entry.details);
      if (snapshot === undefined) {
        if (!matchesInlineHeader(entry.details, this.codec.contentVersion, this.poolTag)) continue;
        try {
          const env = unpackInlineEnvelope(detailsToBytes(entry.details));
          snapshot = env.bucket === query.bucket ? this.codec.decode(env.payload) : null;
        } catch (error) {
          if (!(error instanceof GhostSnapshotError)) throw error;
          snapshot = null;
        }
        this.decodeCache.set(entry.details, snapshot);
      }
      if (snapshot !== null && this.codec.metaOf(snapshot).bucket === query.bucket) {
        ghosts.push({ ownerId, ownerName: entry.name, source: 'local', snapshot });
      }
    }
    return pickGhostCandidate(ghosts, this.codec, query, this.scoreTolerance);
  }
}
