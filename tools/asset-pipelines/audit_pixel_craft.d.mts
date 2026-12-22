export interface AuditPixelCraftOptions {
  readonly maxNubs?: number;
  readonly maxStrips?: number;
  readonly maxHoles?: number;
  readonly minColors?: number;
  readonly maxColors?: number;
  readonly maxDominantShare?: number;
  readonly allowTranslucent?: boolean;
  readonly frames?: number;
  readonly cols?: number | null;
  readonly rows?: number | null;
  readonly calmLoop?: boolean;
  readonly maxFrameDelta?: number;
  readonly checkLoopWrap?: boolean;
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
  }[];
  readonly transitions: readonly {
    readonly from: number;
    readonly to: number;
    readonly changedPixels: number;
    readonly fullFrameRatio: number;
    readonly activeAreaRatio: number;
  }[];
  readonly issues: readonly PixelCraftIssue[];
}

export function auditPixelCraft(
  input: string | { readonly w: number; readonly h: number; readonly px: Uint32Array },
  options?: AuditPixelCraftOptions,
): PixelCraftAuditReport;
