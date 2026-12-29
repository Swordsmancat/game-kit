import type { Scalar } from './model';

/** Only plain data is advertised to an AI client. A pattern has named slots, never executable syntax. */
export type SemanticParameter =
  | { readonly type: 'number'; readonly min?: number; readonly max?: number; readonly integer?: boolean;
      /** Current numeric target fact used by relative adjustments. */
      readonly relativeTo?: string }
  | { readonly type: 'enum'; readonly values: Readonly<Record<string, readonly string[]>> }
  | { readonly type: 'boolean' };

export interface SemanticBinding {
  readonly aliases: readonly string[];
  /** Example: 把{target}拉近. An omitted pattern list uses an alias followed by the target, if any. */
  readonly patterns?: readonly string[];
  readonly target?: {
    readonly domain: string;
    readonly kind: string;
    readonly parameter: string;
    /** One action per selected stable key, in selector order. Defaults to one. */
    readonly maxTargets?: number;
  };
  readonly parameters?: Readonly<Record<string, SemanticParameter>>;
}

export interface SemanticActionSpec {
  readonly kind: string;
  readonly semantic?: SemanticBinding;
}
export interface SemanticStep {
  readonly intent: string;
  readonly id?: string;
  readonly after?: readonly string[];
  readonly when?: { readonly exists: string; readonly domain?: string; readonly not?: boolean };
}
export interface SemanticProgram {
  readonly version: 1;
  readonly name?: string;
  readonly parameters?: Readonly<Record<string, SemanticParameter>>;
  readonly steps: readonly SemanticStep[];
}
export type SemanticValues = Readonly<Record<string, Scalar>>;
