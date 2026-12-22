export interface CompiledPxlPalette {
  readonly palMap: Record<string, string>;
  readonly ramps: string[];
  readonly source: string;
}

export interface BuildPxlProjectOptions {
  readonly file: string;
  readonly outDir?: string;
  readonly previewDir?: string;
  readonly only?: string[];
  readonly scale?: number;
  readonly noPreview?: boolean;
  readonly provenancePath?: string;
}

export interface BuildPxlProjectResult {
  readonly outDir: string;
  readonly previewDir: string | null;
  readonly previewFiles: string[];
  readonly lines: string[];
  readonly errors: readonly { readonly message: string }[];
  readonly provenancePath: string | null;
}

export function compileVisualBibleToPxlPalette(
  bible: Record<string, unknown>,
  sourceLabel?: string,
): CompiledPxlPalette;

export function buildPxlProject(options: BuildPxlProjectOptions): Promise<BuildPxlProjectResult>;
