import { isValidUgcHandle, type RemoteUgcClient } from './types';

const FILE_SHARE_CALLBACK_ID = 1307;
const UGC_DOWNLOAD_CALLBACK_ID = 1317;
const ERESULT_OK = 1;
const ERESULT_NO_CONNECTION = 3;
const ERESULT_FILE_NOT_FOUND = 9;
const ERESULT_TIMEOUT = 16;
const EUGCREAD_CONTINUE_UNTIL_FINISHED = 0;
const DEFAULT_MAX_UGC_BYTES = 64 * 1024;

interface KoffiLib {
  func(name: string, ret: string, args: readonly string[]): (...args: unknown[]) => unknown;
}

interface InternalLoader {
  readonly steamLib?: KoffiLib;
  SteamAPI_ISteamUtils_IsAPICallCompleted(utils: unknown, callHandle: bigint, failed: unknown): boolean;
  SteamAPI_ISteamUtils_GetAPICallResult(
    utils: unknown,
    callHandle: bigint,
    callbackBuf: unknown,
    callbackSize: number,
    callbackId: number,
    failed: unknown,
  ): boolean;
  SteamAPI_ISteamUtils_GetAPICallFailureReason(utils: unknown, callHandle: bigint): number;
}

interface InternalApiCore {
  isInitialized(): boolean;
  getRemoteStorageInterface(): unknown;
  getUtilsInterface(): unknown;
  runCallbacks(): void;
}

interface InternalSteam {
  readonly libraryLoader?: InternalLoader;
  readonly apiCore?: InternalApiCore;
  readonly cloud: {
    fileWrite(filename: string, data: Buffer): boolean;
  };
}

export interface RemoteUgcClientOptions {
  /** Reject UGC downloads larger than this many bytes. Default: 65536 (64 KiB). */
  readonly maxBytes?: number;
}

/**
 * Binds Steamworks `ISteamRemoteStorage` UGC methods (`FileShare`, `UGCDownload`, `UGCRead`) on top of
 * `steamworks-ffi-node`'s already-loaded `koffi` handle without patching `node_modules`.
 */
export async function createRemoteUgcClient(
  steamInput: unknown,
  options: RemoteUgcClientOptions = {},
): Promise<RemoteUgcClient> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_UGC_BYTES;
  const steam = steamInput as InternalSteam;
  const loader = steam.libraryLoader;
  const apiCore = steam.apiCore;
  const steamLib = loader?.steamLib;
  if (!loader || !apiCore || !steamLib) {
    throw new Error('steamworks-ffi-node internal loader/apiCore is unavailable for RemoteStorage UGC');
  }

  const koffiModuleName = 'koffi';
  const koffiMod = (await import(koffiModuleName)) as {
    default?: unknown;
    alloc?: (type: string, count: number) => unknown;
    decode?: (buf: unknown, type: string) => unknown;
  };
  const koffi = (koffiMod.default ?? koffiMod) as {
    alloc(type: string, count: number): unknown;
    decode(buf: unknown, type: string): unknown;
  };

  const fileShareFn = steamLib.func('SteamAPI_ISteamRemoteStorage_FileShare', 'uint64', ['void*', 'str']);
  const ugcDownloadFn = steamLib.func('SteamAPI_ISteamRemoteStorage_UGCDownload', 'uint64', ['void*', 'uint64', 'uint32']);
  const ugcReadFn = steamLib.func('SteamAPI_ISteamRemoteStorage_UGCRead', 'int32', [
    'void*',
    'uint64',
    'void*',
    'int32',
    'uint32',
    'int',
  ]);

  const pollRawCallback = async (
    callHandle: bigint,
    structSize: number,
    callbackId: number,
    maxRetries = 80,
    delayMs = 100,
  ): Promise<Buffer> => {
    const utils = apiCore.getUtilsInterface();
    if (!utils) throw new Error('Steam offline');

    for (let i = 0; i < maxRetries; i++) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      apiCore.runCallbacks();
      const failed = koffi.alloc('bool', 1);
      if (loader.SteamAPI_ISteamUtils_IsAPICallCompleted(utils, callHandle, failed)) {
        const outBuf = Buffer.alloc(structSize);
        const failedResult = koffi.alloc('bool', 1);
        const ok = loader.SteamAPI_ISteamUtils_GetAPICallResult(
          utils,
          callHandle,
          outBuf,
          structSize,
          callbackId,
          failedResult,
        );
        if (ok && !koffi.decode(failedResult, 'bool')) {
          return outBuf;
        }
        const reason = loader.SteamAPI_ISteamUtils_GetAPICallFailureReason(utils, callHandle);
        throw new Error(`Steam Remote Storage request failed (${reason})`);
      }
    }
    throw new Error('Steam Remote Storage request timed out');
  };

  const win32 = process.platform === 'win32';
  const fileShareSize = win32 ? 280 : 272;
  const handleOffset = win32 ? 8 : 4;
  const ugcDownloadSize = win32 ? 296 : 288;
  const ugcSizeOffset = win32 ? 20 : 16;

  return {
    async shareFile(filename, bytes) {
      if (!apiCore.isInitialized()) return null;
      const remoteStorage = apiCore.getRemoteStorageInterface();
      if (!remoteStorage) return null;

      const payload = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (!steam.cloud.fileWrite(filename, payload)) return null;

      const callHandle = BigInt(fileShareFn(remoteStorage, filename) as number | bigint);
      if (callHandle === 0n) return null;

      const buf = await pollRawCallback(callHandle, fileShareSize, FILE_SHARE_CALLBACK_ID);
      const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      const eResult = view.getInt32(0, true);
      const hFile = view.getBigUint64(handleOffset, true);
      if (eResult !== ERESULT_OK || !isValidUgcHandle(hFile)) return null;
      return hFile;
    },

    async downloadUgc(ugcHandle) {
      if (!isValidUgcHandle(ugcHandle)) return null;
      if (!apiCore.isInitialized()) throw new Error('Steam offline');
      const remoteStorage = apiCore.getRemoteStorageInterface();
      if (!remoteStorage) throw new Error('Steam Remote Storage is unavailable');

      const callHandle = BigInt(ugcDownloadFn(remoteStorage, ugcHandle, 0) as number | bigint);
      if (callHandle === 0n) throw new Error('Steam UGC download failed');

      const buf = await pollRawCallback(callHandle, ugcDownloadSize, UGC_DOWNLOAD_CALLBACK_ID);
      const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      const eResult = view.getInt32(0, true);
      const hFile = view.getBigUint64(handleOffset, true);
      const sizeInBytes = view.getInt32(ugcSizeOffset, true);
      if (eResult === ERESULT_FILE_NOT_FOUND) return null;
      if (eResult === ERESULT_NO_CONNECTION) throw new Error('Steam offline');
      if (eResult === ERESULT_TIMEOUT) throw new Error('Steam UGC download timed out');
      if (eResult !== ERESULT_OK) throw new Error(`Steam UGC download failed (${eResult})`);
      if (hFile !== ugcHandle || sizeInBytes <= 0 || sizeInBytes > maxBytes) {
        return null;
      }

      const out = new Uint8Array(sizeInBytes);
      let offset = 0;
      while (offset < sizeInBytes) {
        const remaining = sizeInBytes - offset;
        const chunk = Buffer.alloc(remaining);
        const read = Number(
          ugcReadFn(remoteStorage, ugcHandle, chunk, remaining, offset, EUGCREAD_CONTINUE_UNTIL_FINISHED),
        );
        if (!Number.isInteger(read) || read <= 0 || offset + read > sizeInBytes) {
          throw new Error('Steam UGC read failed');
        }
        out.set(chunk.subarray(0, read), offset);
        offset += read;
      }
      return out;
    },
  };
}
