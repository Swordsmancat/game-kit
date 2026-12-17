export interface BoundaryViolation {
  readonly pkg: string;
  readonly rule: string;
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly chain: readonly string[];
  readonly message: string;
}

export interface BoundaryCheckResult {
  readonly checkedEntries: readonly { readonly pkg: string; readonly entry: string }[];
  readonly violations: readonly BoundaryViolation[];
}

export function checkWorkspaceBoundaries(repoRoot: string): BoundaryCheckResult;
