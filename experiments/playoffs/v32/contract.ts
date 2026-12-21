import type { Rules } from '../game';

export type Policy<S> = {
  /** One visible relation that this policy actually uses. */
  knowledge: string;
  choose(state: S): string | null;
};

export type Lesson<S> = {
  basic: Policy<S>;
  local: Policy<S>;
  plan: Policy<S>;
  /** Higher is better. Keep this measure comparable on retries of the same layout. */
  progress(state: S): number;
  metric: string;
  /** Return a proof from a sound bound or exhaustive search. null means unknown. */
  impossible(state: S): string | null;
};

export type Stage<S> = {
  title: string;
  goal: string;
  change: string;
  rules: Rules<S>;
  lesson: Lesson<S>;
  solution: readonly string[];
  /** Physical choice when the action ID also encodes consequences or the current actor. */
  gesture?(move: string): string;
  render(state: S): string;
};
