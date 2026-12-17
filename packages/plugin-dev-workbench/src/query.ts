export interface WorkbenchRouteMatch {
  readonly group: string;
  readonly id: string;
  readonly params: URLSearchParams;
}

export const DEFAULT_WORKBENCH_GROUPS = ['stage', 'sheet', 'repro', 'console', 'workbench'] as const;

/**
 * Pure query-string matcher for embedded dev surfaces (`?stage=lookdev`, `?sheet=audio`, `?workbench=index`).
 */
export function parseWorkbenchQuery(
  search: string,
  groups: readonly string[] = DEFAULT_WORKBENCH_GROUPS,
): WorkbenchRouteMatch | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  for (const group of groups) {
    const id = params.get(group)?.trim();
    if (id) return { group, id, params };
  }
  return null;
}

export function buildWorkbenchHref(group: string, id: string, extraParams?: Readonly<Record<string, string>>): string {
  const params = new URLSearchParams();
  params.set(group, id);
  for (const [k, v] of Object.entries(extraParams ?? {})) {
    params.set(k, v);
  }
  return `?${params.toString()}`;
}
