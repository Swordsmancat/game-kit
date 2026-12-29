import type { ProjectContent, ContentVerification } from '@game-kit/plugin-selector/pure';
import type { DirectChanges } from './plan.mjs';

export type ProjectRoutes = ContentVerification & { keys: Readonly<Record<string, string>> };
export function projectRoutes(spec: ProjectContent): ProjectRoutes | undefined;
export function planProjectRoutes(routes: ProjectRoutes, changes: readonly {
  table: string; id: string | number;
  before?: Readonly<Record<string, unknown>>; after?: Readonly<Record<string, unknown>>;
}[], direct?: DirectChanges): { plan: string[]; reasons: readonly object[] };
