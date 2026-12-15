export interface BuildElectronEntriesOptions {
  readonly mainEntry: string;
  readonly preloadEntry: string;
  readonly outDir?: string;
  readonly channel: string;
  /** Extra native/CJS externals besides `'electron'` (e.g. `['steamworks-ffi-node', 'koffi']`). */
  readonly external?: readonly string[];
  readonly target?: string;
  readonly define?: Readonly<Record<string, string>>;
}

export function buildElectronEntries(options: BuildElectronEntriesOptions): Promise<void>;
