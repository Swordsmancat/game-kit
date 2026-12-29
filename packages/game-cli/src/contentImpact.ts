import type { ProjectContent } from '@game-kit/plugin-selector/pure';
import type { ContentLink, projectContent } from '@game-kit/plugin-selector/generate';
import { verificationPlan, type DirectChanges } from '../../../scripts/content-verification/plan.mjs';
import { planProjectRoutes, projectRoutes } from '../../../scripts/content-verification/project-routes.mjs';

export type ContentChanges = ReturnType<typeof projectContent>['changes'];
type Target = Pick<ContentLink, 'table' | 'id'>;

/** Follow reverse references in both versions, including removed and newly bound edges. */
export function contentImpact(game: string, spec: ProjectContent, changes: ContentChanges,
  before: readonly ContentLink[], after: readonly ContentLink[], direct?: DirectChanges) {
  const graph = new Map<string, Map<Target['id'], ContentLink[]>>();
  for (const links of [before, after]) for (const link of links) {
    let table = graph.get(link.target);
    if (!table) graph.set(link.target, table = new Map());
    let edges = table.get(link.key);
    if (!edges) table.set(link.key, edges = []);
    edges.push(link);
  }
  const affected: Target[] = [];
  const visited = new Map<string, Set<Target['id']>>();
  function add({ table, id }: Target) {
    let ids = visited.get(table);
    if (!ids) visited.set(table, ids = new Set());
    if (ids.has(id)) return;
    ids.add(id);
    affected.push({ table, id });
  }
  for (const change of changes) add(change);
  const incoming: ContentLink[] = [];
  const edges = new Set<string>();
  for (const { table, id } of affected) {
    for (const link of graph.get(table)?.get(id) ?? []) {
      const key = JSON.stringify(link);
      if (edges.has(key)) continue;
      edges.add(key);
      incoming.push(link);
      add(link);
    }
  }
  const tables = Array.from(visited.keys(), key => spec.tables[key]!);
  const registration = projectRoutes(spec);
  const routes = registration && planProjectRoutes(registration, changes, direct);
  return { affected, incoming, consumers: [...new Set(tables.flatMap(t => t.consumers))],
    checks: [...new Set(tables.flatMap(t => t.checks))], ...(routes && { reasons: routes.reasons }),
    verification: routes?.plan ?? verificationPlan(game, changes, affected, direct, spec.domain) };
}
