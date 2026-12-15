export {
  GhostSnapshotError,
  STEAM_GHOST_PLUGIN_ID,
  type Ghost,
  type GhostOwner,
  type GhostProvider,
  type GhostQuery,
  type GhostSnapshotErrorReason,
  type GhostSnapshotMeta,
  type GhostSource,
  type HostGhostBridge,
  type HostGhostDto,
  type HostGhostSubmitMeta,
  type SnapshotCodec,
} from './types';

export {
  ATTACHMENT_STUB_BYTES,
  ATTACHMENT_STUB_MAGIC,
  ATTACHMENT_STUB_VERSION,
  DEFAULT_MAX_SNAPSHOT_BYTES,
  INLINE_CHECKSUM_BYTES,
  INLINE_ENVELOPE_MAGIC,
  INLINE_HEADER_BYTES,
  MAX_INLINE_ENVELOPE_BYTES,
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
  type InlineEnvelope,
} from './envelope';

export {
  DEFAULT_BOARD_PREFIX,
  SCORE_STEP,
  SteamGhostProvider,
  type SteamGhostProviderOptions,
} from './providers/steamGhostProvider';

export {
  MemoryGhostProvider,
  createMemoryGhostPool,
  pickGhostCandidate,
  type MemoryGhostEntry,
  type MemoryGhostPool,
} from './providers/memoryGhostProvider';

export { StorageGhostProvider, type StorageGhostOptions } from './providers/storageGhostProvider';
export { ResilientGhostProvider, type ResilientGhostOptions } from './providers/resilientGhostProvider';
export { SplitGhostProvider } from './providers/splitGhostProvider';

export { createSteamGhostDesktopPlugin, type SteamGhostDesktopPluginOptions } from './desktopPlugin';
