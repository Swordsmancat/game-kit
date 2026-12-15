import { isRecord, type HostStorageBridge } from '@game-kit/core';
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
import { pickGhostCandidate } from './memoryGhostProvider';

export interface StorageGhostOptions {
  /** Maximum unique owners kept before dropping the oldest. Default: `30`. */
  readonly maxOwners?: number;
  readonly scoreTolerance?: number;
}

interface PoolDocument {
  owners: string[];
  buckets: Record<string, Record<string, unknown>>;
}

/**
 * Local key-value ghost pool backed by `HostStorageBridge` (`localStorage` or desktop `UserDataStore`).
 * Lets earlier runs on the same machine appear as local opponents even completely offline.
 */
export class StorageGhostProvider<TSnapshot> implements GhostProvider<TSnapshot> {
  private readonly store: Pick<HostStorageBridge, 'getItem' | 'setItem'>;
  private readonly key: string;
  private readonly codec: SnapshotCodec<TSnapshot>;
  private readonly self: GhostOwner;
  private readonly poolTag: number;
  private readonly maxOwners: number;
  private readonly scoreTolerance: number;

  constructor(
    store: Pick<HostStorageBridge, 'getItem' | 'setItem'>,
    key: string,
    codec: SnapshotCodec<TSnapshot>,
    self: GhostOwner,
    options: StorageGhostOptions = {},
  ) {
    this.store = store;
    this.codec = codec;
    this.poolTag = codec.poolTag ?? 0;
    this.key = this.poolTag > 0 ? `${key}.p${this.poolTag}.c${codec.contentVersion}` : key;
    this.self = self;
    this.maxOwners = Math.max(1, options.maxOwners ?? 30);
    this.scoreTolerance = options.scoreTolerance ?? 1;
  }

  private read(): PoolDocument {
    const empty: PoolDocument = { owners: [], buckets: {} };
    const text = this.store.getItem(this.key);
    if (text === null) return empty;
    try {
      const data: unknown = JSON.parse(text);
      if (!isRecord(data) || !Array.isArray(data.owners) || !isRecord(data.buckets)) return empty;
      if (!data.owners.every((id) => typeof id === 'string') || !Object.values(data.buckets).every(isRecord)) {
        return empty;
      }
      return { owners: data.owners, buckets: data.buckets as Record<string, Record<string, unknown>> };
    } catch {
      return empty;
    }
  }

  async submit(snapshot: TSnapshot): Promise<void> {
    const meta = this.codec.metaOf(snapshot);
    if ((meta.poolTag ?? 0) !== this.poolTag) {
      throw new GhostSnapshotError('format', 'wrong local pool tag');
    }
    const envelope = packInlineEnvelope({
      poolTag: this.poolTag,
      contentVersion: meta.contentVersion,
      bucket: meta.bucket,
      scoreKey: meta.scoreKey,
      payload: this.codec.encode(snapshot),
    });

    const pool = this.read();
    const bucketEntries = (pool.buckets[String(meta.bucket)] ??= {});
    bucketEntries[this.self.id] = { name: this.self.name, details: bytesToDetails(envelope) };

    if (!pool.owners.includes(this.self.id)) pool.owners.push(this.self.id);
    while (pool.owners.length > this.maxOwners) {
      const dropped = pool.owners.shift();
      if (dropped === undefined) break;
      for (const entries of Object.values(pool.buckets)) delete entries[dropped];
    }
    this.store.setItem(this.key, JSON.stringify(pool));
  }

  async fetchOpponent(query: GhostQuery): Promise<Ghost<TSnapshot> | null> {
    const ghosts: Ghost<TSnapshot>[] = [];
    const bucketEntries = this.read().buckets[String(query.bucket)] ?? {};
    for (const [ownerId, entry] of Object.entries(bucketEntries)) {
      if (ownerId === this.self.id || !isRecord(entry) || typeof entry.name !== 'string' || !Array.isArray(entry.details)) {
        continue;
      }
      const details = entry.details as number[];
      if (!matchesInlineHeader(details, this.codec.contentVersion, this.poolTag)) continue;
      try {
        const env = unpackInlineEnvelope(detailsToBytes(details));
        if (env.bucket !== query.bucket) continue;
        const snapshot = this.codec.decode(env.payload);
        if (this.codec.metaOf(snapshot).bucket === query.bucket) {
          ghosts.push({ ownerId, ownerName: entry.name, source: 'local', snapshot });
        }
      } catch (error) {
        if (!(error instanceof GhostSnapshotError)) throw error;
      }
    }
    return pickGhostCandidate(ghosts, this.codec, query, this.scoreTolerance);
  }

  ownerCount(): number {
    return this.read().owners.length;
  }

  removeOwner(ownerId: string): void {
    const pool = this.read();
    if (!pool.owners.includes(ownerId)) return;
    pool.owners = pool.owners.filter((id) => id !== ownerId);
    for (const entries of Object.values(pool.buckets)) delete entries[ownerId];
    this.store.setItem(this.key, JSON.stringify(pool));
  }

  clear(): void {
    this.store.setItem(this.key, JSON.stringify({ owners: [], buckets: {} } satisfies PoolDocument));
  }
}
