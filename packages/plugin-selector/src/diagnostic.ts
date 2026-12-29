export const SELECTOR_LIMITS = Object.freeze({ nodes: 128, depth: 16, characters: 16384, probes: 1_000_000, turns: 32 });

export interface Span {
  readonly start: number;
  readonly end: number;
}

export interface Clarification {
  readonly question: string;
  readonly term: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
}

/** Offsets are zero-based UTF-16, end exclusive. Line and column are one-based. */
export class SelectorDiagnostic extends Error {
  readonly code: string;
  readonly path: string;
  readonly expected: string;
  readonly span?: Span & { line: number; column: number };

  constructor(code: string, path: string, expected: string, source?: string, span?: Span, readonly clarification?: Clarification) {
    const lines = span && source !== undefined ? source.slice(0, span.start).split(/\r\n?|\n/u) : undefined;
    const position = lines && span ? { start: span.start, end: span.end, line: lines.length, column: lines.at(-1)!.length + 1 } : undefined;
    super(`${code} ${path}${position ? ` (${position.line}:${position.column})` : ''} — ${expected}`);
    this.name = 'SelectorDiagnostic';
    this.code = code;
    this.path = path;
    this.expected = expected;
    this.span = position;
  }
}
