import { Rng, mixSeed } from '@game-kit/core';
import { isValidUgcHandle, STEAM_MAX_LEADERBOARD_DETAILS, type SteamLeaderboardPort, type StoredLeaderboardRow } from '@game-kit/plugin-steam';
import {
  ATTACHMENT_STUB_MAGIC,
  DEFAULT_MAX_SNAPSHOT_BYTES,
  INLINE_ENVELOPE_MAGIC,
  MAX_INLINE_PAYLOAD_BYTES,
  attachmentFileName,
  boardNameForBucket,
  bytesToDetails,
  detailsMagic,
  detailsToBytes,
  encodeAttachmentStub,
  fnv1a32,
  matchesInlineHeader,
  packInlineEnvelope,
  parseAttachmentStub,
  unpackInlineEnvelope,
  type AttachmentStub,
} from '../envelope';
import {
  GhostSnapshotError,
  type Ghost,
  type GhostProvider,
  type GhostQuery,
  type SnapshotCodec,
} from '../types';

export const DEFAULT_BOARD_PREFIX = 'gk_';
/** Score layout: `scoreKey * SCORE_STEP + salt`, sorting by tier while randomising neighbours inside a tier. */
export const SCORE_STEP = 1_000_000;

export interface SteamGhostProviderOptions {
  readonly boardPrefix?: string;
  /** Entries downloaded on each side of the player's own rank. Default: `10`. */
  readonly neighbours?: number;
  /** Random global window size when nearby rows yield no usable opponent. Default: `20`. */
  readonly windowSize?: number;
  /** Prefer opponents whose `scoreKey` is within this distance of `query.scoreKey`. Default: `1`. */
  readonly scoreTolerance?: number;
  /** When true, rejects offline/unreadable empty slices with explicit errors instead of returning `null`. */
  readonly strict?: boolean;
  /** Injectable intra-tier random salt in `[0, SCORE_STEP)` for deterministic tests. */
  readonly salt?: () => number;
}

type Candidate<TSnapshot> =
  | {
      readonly kind: 'inline';
      readonly ownerId: string;
      readonly ownerName: string;
      readonly scoreKey: number;
      readonly ghost: Ghost<TSnapshot>;
    }
  | {
      readonly kind: 'attachment';
      readonly ownerId: string;
      readonly ownerName: string;
      readonly scoreKey: number;
      readonly stub: AttachmentStub;
    };

/**
 * Serverless async multiplayer pool backed by Steam Leaderboards + RemoteStorage UGC overflow:
 * - Payloads `<= 245` bytes travel inline in leaderboard `details` (zero extra network round-trips)
 * - Larger payloads automatically spill over to shared Steam UGC with a compact 20-byte FNV-1a stub
 * - Separate boards per `(poolTag, contentVersion, bucket)` prevent cross-patch pollution
 */
export class SteamGhostProvider<TSnapshot> implements GhostProvider<TSnapshot> {
  private readonly port: SteamLeaderboardPort;
  private readonly codec: SnapshotCodec<TSnapshot>;
  private readonly poolTag: number;
  private readonly maxBytes: number;
  private readonly boardPrefix: string;
  private readonly neighbours: number;
  private readonly windowSize: number;
  private readonly scoreTolerance: number;
  private readonly strict: boolean;
  private readonly salt: () => number;

  constructor(
    port: SteamLeaderboardPort,
    codec: SnapshotCodec<TSnapshot>,
    options: SteamGhostProviderOptions = {},
  ) {
    this.port = port;
    this.codec = codec;
    this.poolTag = codec.poolTag ?? 0;
    this.maxBytes = codec.maxBytes ?? DEFAULT_MAX_SNAPSHOT_BYTES;
    this.boardPrefix = options.boardPrefix ?? DEFAULT_BOARD_PREFIX;
    this.neighbours = options.neighbours ?? 10;
    this.windowSize = options.windowSize ?? 20;
    this.scoreTolerance = options.scoreTolerance ?? 1;
    this.strict = options.strict === true;
    this.salt = options.salt ?? (() => Math.floor(Math.random() * SCORE_STEP));
  }

  async submit(snapshot: TSnapshot, signal?: AbortSignal): Promise<void> {
    const meta = this.codec.metaOf(snapshot);
    const snapPoolTag = meta.poolTag ?? 0;
    if (snapPoolTag !== this.poolTag) {
      throw new GhostSnapshotError('format', `wrong leaderboard pool tag: expected ${this.poolTag}, got ${snapPoolTag}`);
    }
    if (meta.contentVersion !== this.codec.contentVersion) {
      throw new GhostSnapshotError(
        'content-version',
        `wrong content version: expected ${this.codec.contentVersion}, got ${meta.contentVersion}`,
      );
    }

    const payload = this.codec.encode(snapshot);
    if (payload.length < 1 || payload.length > this.maxBytes) {
      throw new GhostSnapshotError('malformed', `encoded snapshot size ${payload.length} exceeds limit ${this.maxBytes}`);
    }

    const name = boardNameForBucket(meta.bucket, meta.contentVersion, this.boardPrefix, this.poolTag);
    const score = meta.scoreKey * SCORE_STEP + this.salt();
    const needsAttachment = payload.length > MAX_INLINE_PAYLOAD_BYTES;

    if (needsAttachment && (!this.port.shareFile || !this.port.attachUgc)) {
      throw new Error(
        `Snapshot takes ${payload.length} bytes (inline max ${MAX_INLINE_PAYLOAD_BYTES}) and UGC attachment transport is unavailable`,
      );
    }

    const owner = this.strict ? this.port.selfId() : undefined;
    const checkSubmission = (): void => {
      signal?.throwIfAborted();
      if (this.strict && (!owner || owner !== this.port.selfId())) {
        throw new Error('Steam offline or different account');
      }
    };

    checkSubmission();
    const board = await this.port.open(name);
    if (!board) throw new Error(`Steam leaderboard ${name} is unavailable`);
    checkSubmission();

    let attachmentHandle: bigint | undefined;
    let details: number[];

    if (needsAttachment) {
      const filename = attachmentFileName(meta.bucket, meta.contentVersion, this.boardPrefix, this.poolTag);
      const handle = await this.port.shareFile!(filename, payload);
      if (!isValidUgcHandle(handle)) throw new Error(`Steam failed to share attachment for ${name}`);
      checkSubmission();
      attachmentHandle = handle;
      details = encodeAttachmentStub(
        {
          poolTag: this.poolTag,
          contentVersion: meta.contentVersion,
          bucket: meta.bucket,
          scoreKey: meta.scoreKey,
          byteLength: payload.length,
          checksum32: fnv1a32(payload),
          ugcHandle: handle,
        },
        this.maxBytes,
      );
    } else {
      const envelope = packInlineEnvelope({
        poolTag: this.poolTag,
        contentVersion: meta.contentVersion,
        bucket: meta.bucket,
        scoreKey: meta.scoreKey,
        payload,
      });
      details = bytesToDetails(envelope);
    }

    if (!(await this.port.upload(board.handle, score, details))) {
      throw new Error(`Steam rejected the snapshot upload to ${name}`);
    }
    if (attachmentHandle !== undefined) {
      checkSubmission();
      if (!(await this.port.attachUgc!(board.handle, attachmentHandle))) {
        throw new Error(`Steam failed to attach UGC to ${name}`);
      }
    }
  }

  async fetchOpponent(query: GhostQuery, signal?: AbortSignal): Promise<Ghost<TSnapshot> | null> {
    if (this.codec.isValidQuery && !this.codec.isValidQuery(query)) {
      throw new Error('invalid opponent query');
    }
    const selfId = this.port.selfId();
    if (this.strict && !selfId) throw new Error('Steam offline');

    const name = boardNameForBucket(query.bucket, this.codec.contentVersion, this.boardPrefix, this.poolTag);
    const board = await this.port.open(name);
    if (!board) {
      if (this.strict) throw new Error(`Steam leaderboard ${name} is unavailable`);
      return null;
    }

    signal?.throwIfAborted();
    const nearby = await this.port.downloadAroundSelf(board.handle, this.neighbours, this.neighbours);
    const nearbyGhost = await this.resolveOpponent(nearby, query, selfId, signal);
    if (nearbyGhost) return nearbyGhost;

    if (board.entryCount > nearby.length) {
      signal?.throwIfAborted();
      const size = Math.min(this.windowSize, board.entryCount);
      const first = 1 + new Rng(mixSeed(query.seed, 0x51ea)).int(board.entryCount - size + 1);
      const slice = await this.port.downloadRange(board.handle, first, first + size - 1);
      if (this.strict && slice.length === 0) throw new Error('Steam leaderboard download failed');
      return this.resolveOpponent(slice, query, selfId, signal);
    }
    return null;
  }

  private async resolveOpponent(
    rows: readonly StoredLeaderboardRow[],
    query: GhostQuery,
    selfId: string,
    signal?: AbortSignal,
  ): Promise<Ghost<TSnapshot> | null> {
    signal?.throwIfAborted();
    const candidates: Candidate<TSnapshot>[] = [];

    for (const row of rows) {
      if (!row.ownerId || row.ownerId === '0' || row.ownerId === selfId || row.details.length > STEAM_MAX_LEADERBOARD_DETAILS) {
        continue;
      }
      const magic = detailsMagic(row.details);
      if (magic === INLINE_ENVELOPE_MAGIC && matchesInlineHeader(row.details, this.codec.contentVersion, this.poolTag)) {
        try {
          const env = unpackInlineEnvelope(detailsToBytes(row.details));
          if (env.bucket !== query.bucket) continue;
          const snapshot = this.codec.decode(env.payload);
          const meta = this.codec.metaOf(snapshot);
          if (meta.bucket === query.bucket && meta.scoreKey === env.scoreKey) {
            candidates.push({
              kind: 'inline',
              ownerId: row.ownerId,
              ownerName: row.ownerName,
              scoreKey: meta.scoreKey,
              ghost: { ownerId: row.ownerId, ownerName: row.ownerName, source: 'steam', snapshot },
            });
          }
        } catch (error) {
          if (!(error instanceof GhostSnapshotError)) throw error;
        }
      } else if (magic === ATTACHMENT_STUB_MAGIC) {
        const stub = parseAttachmentStub(row.details, this.maxBytes);
        if (
          stub &&
          stub.poolTag === this.poolTag &&
          stub.contentVersion === this.codec.contentVersion &&
          stub.byteLength > MAX_INLINE_PAYLOAD_BYTES &&
          stub.bucket === query.bucket &&
          isValidUgcHandle(row.ugcHandle) &&
          row.ugcHandle === stub.ugcHandle &&
          this.port.downloadUgc
        ) {
          candidates.push({
            kind: 'attachment',
            ownerId: row.ownerId,
            ownerName: row.ownerName,
            scoreKey: stub.scoreKey,
            stub,
          });
        }
      }
    }

    if (candidates.length === 0) return null;
    const sorted = candidates.sort((a, b) => (a.ownerId < b.ownerId ? -1 : a.ownerId > b.ownerId ? 1 : 0));
    const close = sorted.filter((c) => Math.abs(c.scoreKey - query.scoreKey) <= this.scoreTolerance);
    const far = sorted.filter((c) => Math.abs(c.scoreKey - query.scoreKey) > this.scoreTolerance);
    const rng = new Rng(query.seed);

    if (close.length > 0) {
      const picked = await this.tryBucket(close, rng, query.bucket, signal);
      if (picked) return picked;
    }
    if (far.length > 0) {
      return this.tryBucket(far, rng, query.bucket, signal);
    }
    return null;
  }

  private async tryBucket(
    remaining: Candidate<TSnapshot>[],
    rng: Rng,
    expectedBucket: number,
    signal?: AbortSignal,
  ): Promise<Ghost<TSnapshot> | null> {
    while (remaining.length > 0) {
      signal?.throwIfAborted();
      const idx = rng.int(remaining.length);
      const [candidate] = remaining.splice(idx, 1);
      if (!candidate) continue;
      if (candidate.kind === 'inline') return candidate.ghost;

      const payload = await this.port.downloadUgc!(candidate.stub.ugcHandle);
      if (!payload || payload.length !== candidate.stub.byteLength) continue;
      if (fnv1a32(payload) !== candidate.stub.checksum32) continue;

      try {
        const snapshot = this.codec.decode(payload);
        const meta = this.codec.metaOf(snapshot);
        if (
          meta.bucket === expectedBucket &&
          meta.scoreKey === candidate.stub.scoreKey &&
          meta.contentVersion === this.codec.contentVersion &&
          (meta.poolTag ?? 0) === this.poolTag
        ) {
          return { ownerId: candidate.ownerId, ownerName: candidate.ownerName, source: 'steam', snapshot };
        }
      } catch (error) {
        if (!(error instanceof GhostSnapshotError)) throw error;
      }
    }
    return null;
  }
}
