import { isValidUgcHandle, STEAM_MAX_LEADERBOARD_DETAILS } from '@game-kit/plugin-steam';
import { GhostSnapshotError } from './types';

export const INLINE_ENVELOPE_MAGIC = 0xa7;
export const ATTACHMENT_STUB_MAGIC = 0xa8;
export const ATTACHMENT_STUB_VERSION = 1;
export const ATTACHMENT_STUB_BYTES = 20;
export const INLINE_HEADER_BYTES = 7;
export const INLINE_CHECKSUM_BYTES = 4;
export const MAX_INLINE_ENVELOPE_BYTES = STEAM_MAX_LEADERBOARD_DETAILS * 4; // 256 bytes
export const MAX_INLINE_PAYLOAD_BYTES = MAX_INLINE_ENVELOPE_BYTES - INLINE_HEADER_BYTES - INLINE_CHECKSUM_BYTES; // 245 bytes
export const DEFAULT_MAX_SNAPSHOT_BYTES = 65535;

export interface InlineEnvelope {
  readonly poolTag: number;
  readonly contentVersion: number;
  readonly bucket: number;
  readonly scoreKey: number;
  readonly payload: Uint8Array;
}

export interface AttachmentStub {
  readonly poolTag: number;
  readonly contentVersion: number;
  readonly bucket: number;
  readonly scoreKey: number;
  readonly byteLength: number;
  readonly checksum32: number;
  readonly ugcHandle: bigint;
}

function assertByte(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new GhostSnapshotError('invalid', `${name} must be an integer 0..255, got ${value}`);
  }
}

export function fnv1a32(bytes: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (const byte of bytes) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  }
  return hash;
}

/** Packs arbitrary bytes into signed little-endian int32 words for Steam leaderboard `details`. */
export function bytesToDetails(bytes: Uint8Array): number[] {
  const count = Math.ceil(bytes.length / 4);
  const details = new Array<number>(count);
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    const b0 = bytes[o] ?? 0;
    const b1 = bytes[o + 1] ?? 0;
    const b2 = bytes[o + 2] ?? 0;
    const b3 = bytes[o + 3] ?? 0;
    details[i] = (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) | 0;
  }
  return details;
}

/** Unpacks signed little-endian int32 words back into raw bytes. */
export function detailsToBytes(details: readonly number[]): Uint8Array {
  const out = new Uint8Array(details.length * 4);
  const view = new DataView(out.buffer);
  for (let i = 0; i < details.length; i++) {
    view.setInt32(i * 4, details[i]! | 0, true);
  }
  return out;
}

export function detailsMagic(details: readonly number[]): number | null {
  return details.length > 0 ? details[0]! & 0xff : null;
}

/** Zero-allocation header check before decoding a foreign leaderboard entry. */
export function matchesInlineHeader(details: readonly number[], contentVersion: number, poolTag: number): boolean {
  const header = details[0];
  if (header === undefined) return false;
  return (
    (header & 0xff) === INLINE_ENVELOPE_MAGIC &&
    ((header >>> 8) & 0xff) === poolTag &&
    ((header >>> 16) & 0xff) === contentVersion
  );
}

/**
 * Wraps a game payload in a self-delimiting, checksummed inline envelope:
 * `[magic(0xa7), poolTag, contentVersion, bucket, scoreKey, payloadLen(u16 LE), payload..., fnv1a32(u32 LE)]`.
 */
export function packInlineEnvelope(env: InlineEnvelope): Uint8Array {
  assertByte(env.poolTag, 'poolTag');
  assertByte(env.contentVersion, 'contentVersion');
  assertByte(env.bucket, 'bucket');
  assertByte(env.scoreKey, 'scoreKey');
  if (env.payload.length < 1 || env.payload.length > DEFAULT_MAX_SNAPSHOT_BYTES) {
    throw new GhostSnapshotError('malformed', `payload length out of range: ${env.payload.length}`);
  }
  const total = INLINE_HEADER_BYTES + env.payload.length + INLINE_CHECKSUM_BYTES;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint8(0, INLINE_ENVELOPE_MAGIC);
  view.setUint8(1, env.poolTag);
  view.setUint8(2, env.contentVersion);
  view.setUint8(3, env.bucket);
  view.setUint8(4, env.scoreKey);
  view.setUint16(5, env.payload.length, true);
  out.set(env.payload, INLINE_HEADER_BYTES);
  const body = out.subarray(0, INLINE_HEADER_BYTES + env.payload.length);
  view.setUint32(INLINE_HEADER_BYTES + env.payload.length, fnv1a32(body), true);
  return out;
}

export function unpackInlineEnvelope(raw: Uint8Array): InlineEnvelope {
  if (raw.length < INLINE_HEADER_BYTES + 1 + INLINE_CHECKSUM_BYTES) {
    throw new GhostSnapshotError('malformed', 'inline envelope too short');
  }
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (view.getUint8(0) !== INLINE_ENVELOPE_MAGIC) {
    throw new GhostSnapshotError('format', 'unexpected inline envelope magic');
  }
  const poolTag = view.getUint8(1);
  const contentVersion = view.getUint8(2);
  const bucket = view.getUint8(3);
  const scoreKey = view.getUint8(4);
  const payloadLen = view.getUint16(5, true);
  const total = INLINE_HEADER_BYTES + payloadLen + INLINE_CHECKSUM_BYTES;
  if (payloadLen < 1 || total > raw.length) {
    throw new GhostSnapshotError('malformed', `invalid inline payload length ${payloadLen}`);
  }
  const body = raw.subarray(0, INLINE_HEADER_BYTES + payloadLen);
  const storedChecksum = view.getUint32(INLINE_HEADER_BYTES + payloadLen, true);
  if (fnv1a32(body) !== storedChecksum) {
    throw new GhostSnapshotError('checksum', 'inline envelope checksum mismatch');
  }
  return {
    poolTag,
    contentVersion,
    bucket,
    scoreKey,
    payload: raw.slice(INLINE_HEADER_BYTES, INLINE_HEADER_BYTES + payloadLen),
  };
}

export function encodeAttachmentStub(stub: AttachmentStub, maxBytes = DEFAULT_MAX_SNAPSHOT_BYTES): number[] {
  assertByte(stub.poolTag, 'poolTag');
  assertByte(stub.contentVersion, 'contentVersion');
  assertByte(stub.bucket, 'bucket');
  assertByte(stub.scoreKey, 'scoreKey');
  if (!isValidUgcHandle(stub.ugcHandle)) {
    throw new GhostSnapshotError('invalid', `invalid UGC handle: ${String(stub.ugcHandle)}`);
  }
  if (!Number.isInteger(stub.byteLength) || stub.byteLength < 1 || stub.byteLength > maxBytes) {
    throw new GhostSnapshotError('malformed', `attachment byteLength out of range: ${stub.byteLength}`);
  }
  const bytes = new Uint8Array(ATTACHMENT_STUB_BYTES);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, ATTACHMENT_STUB_MAGIC);
  view.setUint8(1, ATTACHMENT_STUB_VERSION);
  view.setUint8(2, stub.contentVersion);
  view.setUint8(3, stub.bucket);
  view.setUint8(4, stub.scoreKey);
  view.setUint8(5, stub.poolTag);
  view.setUint16(6, stub.byteLength, true);
  view.setUint32(8, stub.checksum32 >>> 0, true);
  view.setBigUint64(12, stub.ugcHandle, true);
  return bytesToDetails(bytes);
}

export function parseAttachmentStub(details: readonly number[], maxBytes = DEFAULT_MAX_SNAPSHOT_BYTES): AttachmentStub | null {
  if (details.length !== ATTACHMENT_STUB_BYTES / 4) return null;
  const bytes = detailsToBytes(details);
  if (bytes[0] !== ATTACHMENT_STUB_MAGIC || bytes[1] !== ATTACHMENT_STUB_VERSION) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const contentVersion = view.getUint8(2);
  const bucket = view.getUint8(3);
  const scoreKey = view.getUint8(4);
  const poolTag = view.getUint8(5);
  const byteLength = view.getUint16(6, true);
  const checksum32 = view.getUint32(8, true);
  const ugcHandle = view.getBigUint64(12, true);
  if (byteLength < 1 || byteLength > maxBytes || !isValidUgcHandle(ugcHandle)) return null;
  return { poolTag, contentVersion, bucket, scoreKey, byteLength, checksum32, ugcHandle };
}

export function boardNameForBucket(
  bucket: number,
  contentVersion: number,
  prefix = 'gk_',
  poolTag = 0,
): string {
  const poolSeg = poolTag > 0 ? `p${poolTag}_` : '';
  return `${prefix}${poolSeg}c${contentVersion}_b${String(bucket).padStart(2, '0')}`;
}

export function attachmentFileName(
  bucket: number,
  contentVersion: number,
  prefix = 'gk_',
  poolTag = 0,
): string {
  return `${boardNameForBucket(bucket, contentVersion, prefix, poolTag)}.bin`.toLowerCase();
}
