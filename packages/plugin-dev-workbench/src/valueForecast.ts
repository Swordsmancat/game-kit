export interface ValueForecast {
  readonly field: string;
  /** The delta actually shown to the player, not a second copy of the prediction. */
  readonly shown: number | null;
  readonly before: number;
  readonly expected: number;
  readonly after?: number;
}

/** Compare the promise, rule prediction and observed settlement in that order. */
export function compareValueForecast({ shown, before, expected, after }: ValueForecast) {
  if (shown === null) return 'unknown';
  if (before + shown !== expected) return 'display-mismatch';
  if (after === undefined) return 'pending';
  return after === expected ? 'matched' : 'settlement-mismatch';
}
