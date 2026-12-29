export type FactType = 'number' | 'string' | 'boolean';
export type Scalar = number | string | boolean;
export type Comparison = 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte';
export type Comparisons = Readonly<Record<FactType, readonly Comparison[]>>;

export interface FactTerms {
  readonly names?: readonly string[];
  readonly unit?: string;
  /** How the view computes this fact. Never executable code. */
  readonly derived?: string;
  /** Closed vocabulary of canonical string values and their spoken forms. */
  readonly values?: Readonly<Record<string, readonly string[]>>;
  readonly asc?: readonly string[];
  readonly desc?: readonly string[];
}
export interface SelectorTerms {
  readonly names?: readonly string[];
  /** A noun that also imposes a boolean constraint, e.g. 敌人 → hostile. */
  readonly subjects?: Readonly<Record<string, string>>;
  readonly facts?: Readonly<Record<string, FactTerms>>;
  readonly relations?: Readonly<Record<string, readonly string[]>>;
}

export interface SelectorKind {
  readonly facts: Readonly<Record<string, FactType>>;
  readonly relations?: Readonly<Record<string, string>>;
  readonly terms?: SelectorTerms;
  /** A unique string or number fact, required to break ties for ordered queries. */
  readonly key?: string;
}
export type SelectorDomain = Readonly<Record<string, SelectorKind>>;
export interface SelectorOptions {
  readonly domains?: Readonly<Record<string, SelectorDomain>>;
  /** Restrict the vocabulary to the operators an existing backend implements. */
  readonly types?: Comparisons;
}

export type Expression =
  | { readonly constant: true }
  | { readonly test: readonly [string, Comparison, Scalar] }
  | { readonly some: readonly [string, Expression] }
  | { readonly not: Expression }
  | { readonly all: readonly Expression[] }
  | { readonly any: readonly Expression[] };

export interface SelectorRule {
  readonly version: 1;
  readonly domain: string;
  readonly kind: string;
  readonly where: Expression;
  readonly orderBy?: readonly [string, 'asc' | 'desc'];
  readonly limit?: number;
}

/** An immutable revision. A missing fact or unknown relation returns undefined, an empty relation returns []. */
export interface SelectorView<Row> {
  readonly domain: string;
  readonly id: string | number;
  readonly rows: Readonly<Record<string, readonly Row[]>>;
  fact(row: Row, name: string, kind: string): unknown;
  /** Charge the query's shared budget for work not reflected in yielded rows, such as geometry tests. */
  readonly links?: Readonly<Record<string, (row: Row, kind: string, charge?: () => void) => Iterable<Row> | undefined>>;
}

export interface Selection {
  readonly domain: string;
  readonly view: string | number;
  readonly kind: string;
  readonly status: 'complete' | 'incomplete';
  /** Indices into the original root rows, including when sorted. */
  readonly yes: readonly number[];
  readonly unknown: readonly number[];
}
export interface CompiledSelector {
  readonly rule: SelectorRule;
  select<Row>(view: SelectorView<Row>, scope?: readonly number[]): Selection;
}

export interface SelectorLanguage {
  register(domain: string, kinds: SelectorDomain): void;
  domains(): string[];
  describe(domain: string): SelectorDomain;
  readonly types: Comparisons;
  /** Accepts either a text query or a deserialized rule. */
  analyze(domain: string, input: unknown, maxNodes?: number): SelectorRule;
  compile(domain: string, input: unknown, maxNodes?: number): CompiledSelector;
}
