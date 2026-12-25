import type { DualPlaneSheetManifest, VisualBibleLike } from '../../packages/plugin-pixelfx/src/types';

export interface ExportPixelfxConfig {
  /** Resolve project assets relative to this directory; record portable rebuild evidence. */
  readonly project?: string;
  readonly id?: string;
  readonly file?: string;
  /** Required for project-authored files; not an authorization check. */
  readonly license?: string;
  readonly outDir: string;
  readonly name?: string;
  readonly biblePath?: string;
  readonly ramp?: string;
  readonly optsJson?: string;
  readonly fps?: number;
  readonly seed?: number;
  readonly noActor?: boolean;
  readonly includeComposite?: boolean;
  readonly provenancePath?: string;
  readonly layer?: 'both' | 'back' | 'front';
}

export interface ExportPixelfxResult {
  readonly manifest: DualPlaneSheetManifest;
  readonly files: {
    readonly colorPath: string;
    readonly lightPath: string | null;
    readonly compositePath: string | null;
    readonly manifestJsonPath: string;
    readonly manifestTsPath: string;
    readonly provenancePath: string | null;
  };
}

export function extractBibleRamp(
  bible: VisualBibleLike,
  tokenOrRole?: string,
  steps?: number,
  includeHotCore?: boolean,
): string[] | null;

export function exportPixelfxDualPlane(config: ExportPixelfxConfig): Promise<ExportPixelfxResult>;
