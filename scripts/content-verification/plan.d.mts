type Target = { table: string; id: string | number };
type Change = Target & {
  before?: Readonly<Record<string, unknown>>;
  after?: Readonly<Record<string, unknown>>;
};

export interface DirectChanges {
  files: readonly string[];
  reordered: readonly string[];
}
export function netChanges(changes: readonly Change[]): Iterable<Change>;
export function verificationPlan(game: string, changes: readonly Change[], affected?: readonly Target[], direct?: DirectChanges, domain?: string): readonly string[];
