import {
  DEFAULT_WORKBENCH_GROUPS,
  buildWorkbenchHref,
  parseWorkbenchQuery,
  type WorkbenchRouteMatch,
} from './query';

export type WorkbenchCleanup = () => void;

export interface WorkbenchSurface {
  readonly group: string;
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  mount(root: HTMLElement, params: URLSearchParams): WorkbenchCleanup | void | Promise<WorkbenchCleanup | void>;
}

export interface DevWorkbenchOptions {
  /** Master switch; set to `import.meta.env.DEV` so production builds never expose dev surfaces. */
  readonly enabled: boolean;
  readonly groups?: readonly string[];
  readonly surfaces?: readonly WorkbenchSurface[];
  readonly indexQueryValue?: string;
}

export interface DevWorkbench {
  readonly enabled: boolean;
  register(surface: WorkbenchSurface): DevWorkbench;
  list(): readonly WorkbenchSurface[];
  match(search: string): { readonly route: WorkbenchRouteMatch; readonly surface: WorkbenchSurface | 'index' } | null;
  /**
   * Attempts to mount a matching dev surface into `root`.
   * Returns `{ matched: false }` when normal game boot should proceed.
   */
  tryMount(root: HTMLElement, search?: string): Promise<{ readonly matched: boolean; dispose(): void }>;
}

function renderIndexSurface(root: HTMLElement, surfaces: readonly WorkbenchSurface[]): void {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'padding:24px;font-family:monospace;max-width:920px;color:#e6ecf5;';
  const h1 = document.createElement('h1');
  h1.textContent = 'Dev Workbench';
  const sub = document.createElement('p');
  sub.style.opacity = '0.75';
  sub.textContent = 'Registered inspection surfaces (dev-only):';
  wrap.append(h1, sub);

  const list = document.createElement('ul');
  list.style.cssText = 'list-style:none;padding:0;display:grid;gap:10px;';
  for (const s of surfaces) {
    const li = document.createElement('li');
    li.style.cssText = 'padding:12px 14px;border:1px solid #2b3a52;border-radius:8px;background:#121926;';
    const a = document.createElement('a');
    a.href = buildWorkbenchHref(s.group, s.id);
    a.style.cssText = 'color:#6dd5fa;font-weight:bold;text-decoration:none;';
    a.textContent = `[?${s.group}=${s.id}] ${s.title}`;
    li.append(a);
    if (s.description) {
      const desc = document.createElement('div');
      desc.style.cssText = 'margin-top:4px;font-size:12px;opacity:0.8;';
      desc.textContent = s.description;
      li.append(desc);
    }
    list.append(li);
  }
  wrap.append(list);
  root.replaceChildren(wrap);
}

export function createDevWorkbench(options: DevWorkbenchOptions): DevWorkbench {
  const groups = options.groups ?? DEFAULT_WORKBENCH_GROUPS;
  const indexValue = options.indexQueryValue ?? 'index';
  const surfaces = new Map<string, WorkbenchSurface>();

  const keyOf = (group: string, id: string): string => `${group}:${id}`;

  const workbench: DevWorkbench = {
    enabled: options.enabled,

    register(surface) {
      const k = keyOf(surface.group, surface.id);
      if (surfaces.has(k)) {
        throw new Error(`Duplicate workbench surface "${k}"`);
      }
      surfaces.set(k, surface);
      return workbench;
    },

    list() {
      return [...surfaces.values()];
    },

    match(search) {
      if (!options.enabled) return null;
      const route = parseWorkbenchQuery(search, groups);
      if (!route) return null;
      if (route.group === 'workbench' && route.id === indexValue) {
        return { route, surface: 'index' };
      }
      const found = surfaces.get(keyOf(route.group, route.id));
      return found ? { route, surface: found } : null;
    },

    async tryMount(root, search = typeof window !== 'undefined' ? window.location.search : '') {
      const hit = workbench.match(search);
      if (!hit) return { matched: false, dispose() {} };
      if (hit.surface === 'index') {
        renderIndexSurface(root, workbench.list());
        return {
          matched: true,
          dispose() {
            root.replaceChildren();
          },
        };
      }
      const cleanup = await hit.surface.mount(root, hit.route.params);
      return {
        matched: true,
        dispose() {
          cleanup?.();
        },
      };
    },
  };

  for (const s of options.surfaces ?? []) workbench.register(s);
  return workbench;
}
