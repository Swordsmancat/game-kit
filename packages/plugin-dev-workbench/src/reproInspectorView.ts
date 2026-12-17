import {
  parseRepro,
  replayRepro,
  type ReproRecord,
  type ReproReducer,
  type ReproReplayResult,
} from '@game-kit/plugin-runtime/pure';
import type { WorkbenchSurface } from './router';

export interface ReproInspectorSurfaceOptions<TState, TInput, TCheckpoint = TState, TExternal = unknown> {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly defaultRecord: ReproRecord<TState, TInput, TCheckpoint, TExternal>;
  readonly reducer: ReproReducer<TState, TInput, TExternal>;
  readonly extractCheckpoint: (state: TState) => TCheckpoint;
  /** Optional scene mount hook so a failure record can jump straight into the target scene. */
  readonly mountTargetScene?: (
    container: HTMLElement,
    replay: ReproReplayResult<TState, TCheckpoint>,
    record: ReproRecord<TState, TInput, TCheckpoint, TExternal>,
  ) => (() => void) | void;
}

/**
 * Dev-only workbench surface (`?repro=<id>`) linking a versioned repro record,
 * headless replay verification, first state divergence diff, and direct jump into the target scene.
 */
export function createReproInspectorSurface<TState, TInput, TCheckpoint = TState, TExternal = unknown>(
  options: ReproInspectorSurfaceOptions<TState, TInput, TCheckpoint, TExternal>,
): WorkbenchSurface {
  return {
    group: 'repro',
    id: options.id,
    title: options.title,
    description: options.description,
    mount(root, params) {
      const rawParam = params.get('record');
      const hasExplicitRecord = rawParam !== null && rawParam.trim().length > 0;
      const parsed = hasExplicitRecord ? parseRepro<TState, TInput, TCheckpoint, TExternal>(rawParam) : null;

      const wrap = document.createElement('div');
      wrap.dataset.testid = 'repro-inspector';
      wrap.dataset.sceneReady = 'false';
      wrap.style.cssText = 'padding:20px;font-family:monospace;color:#e6ecf5;background:#0e131d;min-height:100vh;';

      if (hasExplicitRecord && !parsed) {
        const heading = document.createElement('h1');
        heading.textContent = `${options.title} (Invalid Record)`;
        const errEl = document.createElement('pre');
        errEl.dataset.testid = 'repro-error';
        errEl.textContent = JSON.stringify(
          { ok: false, error: 'Invalid repro record payload in ?record= parameter' },
          null,
          2,
        );
        wrap.append(heading, errEl);
        root.replaceChildren(wrap);
        wrap.dataset.sceneReady = 'true';
        return () => {
          root.replaceChildren();
        };
      }

      const record = parsed ?? options.defaultRecord;
      const replay = replayRepro(record, options.reducer, options.extractCheckpoint);

      const heading = document.createElement('h1');
      heading.textContent = `${options.title} (${record.sceneId})`;

      const meta = document.createElement('pre');
      meta.dataset.testid = 'repro-summary';
      meta.textContent = JSON.stringify(
        {
          gameVersion: record.gameVersion,
          contentVersion: record.contentVersion,
          sceneId: record.sceneId,
          seed: record.seed,
          ok: replay.ok,
          executedSteps: replay.executedSteps,
          firstDivergence: replay.firstDivergence,
        },
        null,
        2,
      );

      const sceneHost = document.createElement('div');
      sceneHost.dataset.testid = 'repro-scene-host';
      wrap.append(heading, meta, sceneHost);
      root.replaceChildren(wrap);

      const cleanupScene = options.mountTargetScene?.(sceneHost, replay, record);
      wrap.dataset.sceneReady = 'true';

      return () => {
        cleanupScene?.();
        root.replaceChildren();
      };
    },
  };
}
