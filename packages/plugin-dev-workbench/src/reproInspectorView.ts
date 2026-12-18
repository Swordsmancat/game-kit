import {
  parseRepro,
  type ReproRecord,
  type ReproReplayResult,
} from '@game-kit/sim-tools';
import { createSessionManager, type GameAdapter } from '@game-kit/plugin-dev-console/pure';
import type { WorkbenchSurface } from './router';

export interface ReproInspectorSurfaceOptions<TState, TInput extends { readonly kind: string }, TCheckpoint, TEvent> {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly defaultRecord: ReproRecord<TState, TInput, TCheckpoint>;
  readonly adapter: GameAdapter<TState, TInput, TEvent, TCheckpoint>;
  /** Optional scene mount hook so a failure record can jump straight into the target scene. */
  readonly mountTargetScene?: (
    container: HTMLElement,
    replay: ReproReplayResult<TState, TCheckpoint>,
    record: ReproRecord<TState, TInput, TCheckpoint>,
  ) => (() => void) | void;
}

/**
 * Dev-only workbench surface (`?repro=<id>`) linking a versioned repro record,
 * headless replay verification, first state divergence diff, and direct jump into the target scene.
 */
export function createReproInspectorSurface<TState, TInput extends { readonly kind: string }, TCheckpoint, TEvent>(
  options: ReproInspectorSurfaceOptions<TState, TInput, TCheckpoint, TEvent>,
): WorkbenchSurface {
  return {
    group: 'repro',
    id: options.id,
    title: options.title,
    description: options.description,
    mount(root, params) {
      const rawParam = params.get('record');
      const hasExplicitRecord = rawParam !== null && rawParam.trim().length > 0;
      const parsed = hasExplicitRecord ? parseRepro<TState, TInput, TCheckpoint>(rawParam) : null;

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
      const manager = createSessionManager();
      manager.registerAdapter(options.adapter);
      const result = manager.replayRecord({ game: options.adapter.id, record });
      if (!result.data) {
        const error = document.createElement('pre');
        error.dataset.testid = 'repro-error';
        error.textContent = JSON.stringify(result.error, null, 2);
        wrap.append(error);
        wrap.dataset.sceneReady = 'true';
        root.replaceChildren(wrap);
        return;
      }
      const replay = result.data as ReproReplayResult<TState, TCheckpoint>;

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
