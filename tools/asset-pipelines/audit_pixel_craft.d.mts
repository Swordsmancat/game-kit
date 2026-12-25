export declare const LIKENESS_TWIN: number;

export interface AuditPixelCraftOptions {
  readonly mode?: 'sprite' | 'scene' | 'twins';
  readonly role?: 'character' | 'prop' | 'foliage' | 'architecture';
  readonly dark?: boolean;
  readonly calm?: boolean;
  readonly maxNubs?: number;
  readonly maxStrips?: number;
  readonly maxHoles?: number;
  readonly minColors?: number;
  readonly maxColors?: number;
  readonly maxDominantShare?: number;
  readonly allowTranslucent?: boolean;
  readonly checkSpecks?: boolean;
  readonly maxSpecksRatio?: number;
  readonly maxDitherFieldRatio?: number;
  readonly maxLargestFlat?: number;
  readonly maxFlatRatio?: number;
  readonly minContrast?: number;
  readonly maxDead8Ratio?: number;
  readonly maxHotRatio?: number;
  readonly frames?: number;
  readonly cols?: number | null;
  readonly rows?: number | null;
  readonly calmLoop?: boolean;
  readonly maxFrameDelta?: number;
  readonly checkLoopWrap?: boolean;
  readonly checkPulse?: boolean;
  readonly checkMover?: boolean;
  readonly twinThreshold?: number;
}

export interface PixelCraftIssue {
  readonly code: string;
  readonly frameIndex: number;
  readonly message: string;
  readonly count?: number;
  readonly share?: number;
  readonly ratio?: number;
}

export interface PixelCraftAuditReport {
  readonly target: string;
  readonly mode: string;
  readonly passed: boolean;
  readonly frameCount: number;
  readonly frames: readonly {
    readonly frameIndex: number;
    readonly size: readonly [number, number];
    readonly opaquePixels: number;
    readonly translucentPixels: number;
    readonly uniqueColors: number;
    readonly dominantColorShare: number;
    readonly nubs: number;
    readonly strips: number;
    readonly holes: number;
    readonly specksRatio: number;
    readonly ditherFieldRatio: number;
    readonly scene?: {
      readonly flatRatio: number;
      readonly medianContrast: number;
      readonly largestFlatRatio: number;
      readonly dead8Ratio: number;
      readonly hotRatio: number;
    };
  }[];
  readonly transitions: readonly {
    readonly from: number;
    readonly to: number;
    readonly changedPixels: number;
    readonly fullFrameRatio: number;
    readonly activeAreaRatio: number;
    readonly changedSpanPx: number;
  }[];
  readonly transitionStats: {
    readonly mean: number;
    readonly median: number;
    readonly p95: number;
    readonly max: number;
    readonly maxChangedSpanPx: number;
  } | null;
  readonly issues: readonly PixelCraftIssue[];
}

export interface TwinAuditReport {
  readonly passed: boolean;
  readonly count: number;
  readonly threshold: number;
  readonly worstLikeness: number;
  readonly twins: readonly {
    readonly a: string;
    readonly b: string;
    readonly shape: number;
    readonly inner: number;
    readonly all: number;
    readonly flipped: boolean;
  }[];
  readonly issues: readonly PixelCraftIssue[];
}

export type PixelBufLike = { readonly w: number; readonly h: number; readonly px: Uint32Array };

export function measureSpecksAndDither(buf: PixelBufLike): {
  readonly opaquePixels: number;
  readonly specksCount: number;
  readonly specksRatio: number;
  readonly ditherFieldCount: number;
  readonly ditherFieldRatio: number;
};

export function measureSceneMetrics(buf: PixelBufLike): {
  readonly flatRatio: number;
  readonly medianContrast: number;
  readonly largestFlatRatio: number;
  readonly dead8Ratio: number;
  readonly hotRatio: number;
};

export function computeRegionSign(buf: PixelBufLike, grid?: number): {
  readonly g: number;
  readonly occ: Float32Array;
  readonly tone: Float32Array;
  readonly aspect: number;
  readonly area: number;
  readonly w: number;
  readonly h: number;
};

export function compareRegionSigns(
  a: ReturnType<typeof computeRegionSign>,
  b: ReturnType<typeof computeRegionSign>,
): { readonly shape: number; readonly inner: number; readonly all: number; readonly flipped: boolean };

export function auditTwinSprites(
  inputs: readonly (string | PixelBufLike | { readonly label?: string; readonly buf: PixelBufLike })[],
  options?: { readonly threshold?: number; readonly grid?: number },
): TwinAuditReport;

export function auditPixelCraft(
  input: string | PixelBufLike,
  options?: AuditPixelCraftOptions,
): PixelCraftAuditReport;
