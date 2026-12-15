export const STEAM_GHOST_PLUGIN_ID = 'steam-ghost';

export type GhostSource = 'steam' | 'local' | 'bot';

/** Another player's frozen state published into an async pool. */
export interface Ghost<TSnapshot> {
  readonly ownerId: string;
  readonly ownerName: string;
  readonly source: GhostSource;
  readonly snapshot: TSnapshot;
}

/** Query describing which bucket/tier to draw an opponent from. */
export interface GhostQuery {
  /** Progression bucket (e.g. round, floor, day, act; integer 0..255). */
  readonly bucket: number;
  /** Matchmaking tier inside the bucket (e.g. wins, rank tier; integer 0..255). */
  readonly scoreKey: number;
  /** Seed making opponent selection deterministic for a given candidate set. */
  readonly seed: number;
  /** Optional pool discriminator (e.g. 0 = casual, 1 = ranked; integer 0..255). */
  readonly poolTag?: number;
}

/** Metadata extracted from a game snapshot for routing and matchmaking. */
export interface GhostSnapshotMeta {
  readonly bucket: number;
  readonly scoreKey: number;
  readonly contentVersion: number;
  readonly poolTag?: number;
}

export type GhostSnapshotErrorReason = 'malformed' | 'format' | 'content-version' | 'checksum' | 'invalid';

export class GhostSnapshotError extends Error {
  readonly reason: GhostSnapshotErrorReason;

  constructor(reason: GhostSnapshotErrorReason, message: string) {
    super(message);
    this.name = 'GhostSnapshotError';
    this.reason = reason;
  }
}

/** Game-supplied serializer & validator decoupling transport from game rules. */
export interface SnapshotCodec<TSnapshot> {
  /** Balance/content patch version (0..255). Automatically isolates old patches on separate leaderboards. */
  readonly contentVersion: number;
  /** Optional pool discriminator byte (0..255, default 0). Separates modes such as casual vs ranked. */
  readonly poolTag?: number;
  /** Hard byte limit for encoded snapshots (default: 65535). */
  readonly maxBytes?: number;
  encode(snapshot: TSnapshot): Uint8Array;
  decode(bytes: Uint8Array): TSnapshot;
  metaOf(snapshot: TSnapshot): GhostSnapshotMeta;
  /** Optional query validator rejecting impossible `(bucket, scoreKey)` pairs before hitting the network. */
  isValidQuery?(query: GhostQuery): boolean;
}

export interface GhostProvider<TSnapshot> {
  submit(snapshot: TSnapshot, signal?: AbortSignal): Promise<void>;
  fetchOpponent(query: GhostQuery, signal?: AbortSignal): Promise<Ghost<TSnapshot> | null>;
}

export interface GhostOwner {
  readonly id: string;
  readonly name: string;
}

export interface HostGhostSubmitMeta {
  readonly bucket: number;
  readonly scoreKey: number;
  readonly poolTag?: number;
  readonly ownerId?: string;
  readonly ownerName?: string;
}

export interface HostGhostDto {
  readonly ownerId: string;
  readonly ownerName: string;
  readonly source: GhostSource;
  readonly bytes: Uint8Array;
}

/** Renderer-side bridge exposed by `@game-kit/plugin-steam-ghost/preload`. */
export interface HostGhostBridge {
  submit(bytes: Uint8Array, meta: HostGhostSubmitMeta): Promise<boolean>;
  fetchOpponent(query: GhostQuery, owner?: GhostOwner): Promise<HostGhostDto | null>;
}
