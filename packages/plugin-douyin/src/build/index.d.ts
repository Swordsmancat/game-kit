import type { BuildOptions } from 'esbuild';

export interface DouyinBundleConfig {
  readonly entryPoint: string;
  readonly outfile: string;
  readonly minify?: boolean;
  readonly sourcemap?: boolean;
  readonly target?: readonly string[];
  readonly intlShimGlobal?: string;
  readonly bootErrorTitle?: string;
  readonly define?: Readonly<Record<string, string>>;
  readonly alias?: Readonly<Record<string, string>>;
}

export declare function createDouyinBundleOptions(config: DouyinBundleConfig): BuildOptions;

export declare const DEFAULT_DOUYIN_MAX_BYTES: number;
export declare const DEFAULT_DOUYIN_REQUIRED_FILES: readonly ['game.js', 'game.json', 'project.config.json'];
export declare const DEFAULT_DOUYIN_REQUIRED_TOKENS: readonly [
  'onShow',
  'checkScene',
  'navigateToScene',
  'createRewardedVideoAd',
  'shareAppMessage',
  'getGameRecorderManager',
  'login',
  'setImRankData',
  'getImRankList',
];

export interface VerifyDouyinPackageOptions {
  readonly outDir: string;
  readonly maxBytes?: number;
  readonly requiredFiles?: readonly string[];
  readonly jsonFiles?: readonly string[];
  readonly requiredTokens?: readonly string[];
}

export interface VerifyDouyinPackageResult {
  readonly ok: boolean;
  readonly totalBytes: number;
  readonly maxBytes: number;
  readonly missingFiles: readonly string[];
  readonly invalidJsonFiles: readonly string[];
  readonly missingTokens: readonly string[];
  readonly errors: readonly string[];
}

export declare function verifyDouyinPackage(options: VerifyDouyinPackageOptions): VerifyDouyinPackageResult;

export declare const DOUYIN_STRIPPED_OPTIONAL_BUILTINS: readonly [
  'Intl',
  'WebAssembly',
  'SharedArrayBuffer',
  'Atomics',
  'WeakRef',
  'FinalizationRegistry',
  'BigInt',
  'BigInt64Array',
  'BigUint64Array',
];

export interface DouyinBootTapPoint {
  readonly x: number;
  readonly y: number;
  readonly waitMs?: number;
}

export interface DouyinBootSmokeOptions {
  readonly code?: string;
  readonly bundlePath?: string;
  readonly audioMode?: 'buffer' | 'oscillator';
  readonly bootWaitMs?: number;
  readonly taps?: readonly DouyinBootTapPoint[];
  readonly settleWaitMs?: number;
  readonly stripOptionalBuiltins?: boolean;
  readonly imageSizeForSrc?: (src: string) => { readonly width: number; readonly height: number };
}

export interface DouyinBootGlStats {
  readonly contexts: number;
  readonly onScreenContexts: number;
  readonly drawCalls: number;
  readonly imageUploads: number;
  readonly canvasUploads: number;
  readonly lostContext: number;
}

export interface DouyinBootAudioStats {
  readonly mode: 'buffer' | 'oscillator';
  readonly contexts: number;
  readonly resumes: number;
  readonly oscillatorStarts: number;
  readonly bufferStarts: number;
  readonly silentBuffers: number;
  readonly loopStarts: number;
  readonly loopSeconds: readonly number[];
}

export interface DouyinBootSmokeReport {
  readonly bootOk: boolean;
  readonly touchHandlersRegistered: boolean;
  readonly canvasesCreated: number;
  readonly gl: DouyinBootGlStats;
  readonly audio: DouyinBootAudioStats;
  readonly storageKeysWritten: number;
  readonly logs: readonly string[];
  readonly problems: readonly string[];
}

export declare function runDouyinBootSmoke(options: DouyinBootSmokeOptions): Promise<DouyinBootSmokeReport>;
