export type Ending = {
  won: boolean;
  title: string;
  detail: string;
  score?: number;
  chain?: { label: string; value: number; unit: string };
};

/** Every gesture is recorded as a discrete choice. Only these choices advance the rules. */
export interface Rules<S> {
  /** After the fixed first visit (seed 0), cycle through layouts 1 to openingPeriod. */
  readonly openingPeriod?: number;
  start(seed: number): S;
  moves(state: S): readonly string[];
  apply(state: S, move: string): S;
  end(state: S): Ending | null;
}

/** Offline signals are never sent to the player page. */
export interface Analysis<S> {
  progress(state: S): number;
  strategy(state: S): string | null;
  redraw(state: S, seed: number): S;
  pacing(state: S): { pressure: number; output: number; synergyTriggered: boolean };
  anomaly(state: S): string | null;
}
