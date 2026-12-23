/// <reference lib="es2024.promise" />
import {
  CONSOLE_PROTOCOL_VERSION, commandsForModes, createSessionManager, inspectGameAdapter,
  type ConsoleResponse, type ExecutionPlan, type GameAdapter, type SessionManager,
} from '@game-kit/plugin-dev-console/pure';

interface LiveRequest {
  readonly command: string;
  readonly game?: string;
  readonly requestId?: string;
  readonly expectedRevision?: number;
  readonly fields?: readonly string[];
  readonly full?: boolean;
  readonly plan?: ExecutionPlan;
  readonly includeRepro?: boolean;
  readonly record?: Parameters<SessionManager['restoreRecord']>[1];
}

export interface FrameBBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface FrameEntityRoi {
  readonly id: string;
  readonly role: 'player' | 'enemy' | 'projectile' | 'pickup' | 'hud' | 'stage' | string;
  readonly bbox: FrameBBox;
  readonly label?: string;
}

export interface FrameMeta {
  readonly formatVersion: 1;
  readonly game: string;
  readonly viewport: { readonly width: number; readonly height: number };
  readonly stepIndex: number;
  readonly entities: readonly FrameEntityRoi[];
  readonly hud: readonly FrameEntityRoi[];
}

interface LivePort {
  readonly game: string;
  dispatch(request: LiveRequest): Promise<ConsoleResponse>;
  collectFrameMeta(): FrameMeta;
  replayProgress(): { generation: number; steps: number };
}

declare global {
  interface Window { __GAME_KIT_DEV__?: LivePort }
}

export interface LiveBridge<State, Action> {
  readonly state: State;
  readonly paused: boolean;
  dispatch(action: Action): void;
  reset(): void;
  dispose(): void;
}

/** Mount only in an opted-in dev client. All manual and automated actions share this session. */
function collectDefaultDomFrameMeta(game: string, stepIndex: number): FrameMeta {
  const hud: FrameEntityRoi[] = [];
  const entities: FrameEntityRoi[] = [];
  if (typeof document !== 'undefined') {
    document.querySelectorAll<HTMLElement>('[data-testid]').forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const id = el.dataset.testid ?? 'hud-node';
      hud.push({
        id,
        role: 'hud',
        bbox: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) },
      });
    });
    document.querySelectorAll<HTMLCanvasElement>('canvas').forEach((canvas, idx) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      entities.push({
        id: canvas.id || `canvas-${idx}`,
        role: 'stage',
        bbox: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) },
      });
    });
  }
  return {
    formatVersion: 1,
    game,
    viewport: {
      width: typeof window !== 'undefined' ? window.innerWidth : 0,
      height: typeof window !== 'undefined' ? window.innerHeight : 0,
    },
    stepIndex,
    entities,
    hud,
  };
}

export function createLiveBridge<State, Action extends { readonly kind: string }, Event, Checkpoint>(options: {
  adapter: GameAdapter<State, Action, Event, Checkpoint>;
  present(state: State, events: readonly Event[], restored: boolean): void | Promise<void>;
  setPaused(value: boolean): void;
  collectFrameMeta?: (state: State) => FrameMeta;
}): LiveBridge<State, Action> {
  const { adapter } = options;
  const session = `${adapter.id}-live`;
  const manager = createSessionManager();
  manager.registerAdapter(adapter);
  const started = manager.startSession({ game: adapter.id, session });
  if (!started.ok) throw new Error(started.error?.message);
  let paused = true;
  manager.setPaused(session, true);
  options.setPaused(true);
  let cursor = 0;
  let generation = 0;
  let disposed = false;
  let state = manager.queryState({ session, full: true }).data as State;
  let ready = Promise.resolve(options.present(state, [], true));
  let presentationError: unknown;

  const present = (restored: boolean): void => {
    if (restored) {
      cursor = 0;
      generation++;
    }
    const next = manager.queryState({ session, full: true }).data as State;
    const events = manager.queryEvents({ session, cursor, limit: Number.MAX_SAFE_INTEGER }).data as readonly Event[];
    cursor += events.length;
    if (!restored && next === state && events.length === 0) return;
    state = next;
    // Apply input immediately, even when the previous render is still loading resources.
    const rendered = options.present(state, restored ? [] : events, restored);
    if (rendered) ready = Promise.all([ready, rendered]).then(() => {}, (err) => { presentationError = err; });
  };
  const settled = async () => {
    await ready;
    if (presentationError) throw presentationError;
    await document.fonts.ready;
    const { promise, resolve } = Promise.withResolvers<void>();
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    await promise;
  };
  let seq = 0;
  const run = async (req: LiveRequest): Promise<ConsoleResponse> => {
    const requestId = req.requestId ?? `visual-${++seq}`;
    const fail = (message: string): ConsoleResponse => ({ protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId, ok: false,
      error: { code: 'INVALID_PLAN', message } });
    if (disposed || (req.game && req.game !== adapter.id)) return fail('No matching live game');
    const guard = { session, requestId, expectedRevision: req.expectedRevision };
    switch (req.command) {
      case 'inspect': {
        const info = inspectGameAdapter(manager, adapter.id, requestId);
        if (!info.ok) return info;
        return { ...info, session, revision: manager.queryState({ session }).revision,
          data: { ...info.data, modes: ['visual'], paused, commands: commandsForModes(['visual']) } };
      }
      case 'pause':
      case 'resume': {
        const res = manager.setPaused(session, req.command === 'pause', requestId, req.expectedRevision);
        if (res.ok && res.data) {
          paused = manager.listSessions().data![0]!.paused;
          options.setPaused(paused);
          if (paused) await settled();
        }
        return res;
      }
      case 'query.state':
      case 'capture':
        await settled();
        return manager.queryState({ session, requestId, fields: req.fields, full: req.full });
      case 'replay.record': return manager.recordRepro(session, requestId);
      case 'replay.run': {
        if (!paused || !req.record) return fail('Pause the game and supply a record to restore');
        const res = manager.restoreRecord(session, req.record, requestId, req.expectedRevision);
        if (res.ok) {
          present(true);
          await settled();
        }
        return res;
      }
      case 'execute': {
        if (!paused || !req.plan) return fail('Pause the game and supply a plan before executing');
        const res = manager.executeInSession({ ...guard, plan: req.plan, includeRepro: req.includeRepro });
        if (res.data) {
          present(req.plan.seed !== undefined || req.plan.scenario !== undefined);
          await settled();
        }
        return res;
      }
      default: return fail(`Unsupported live command ${req.command}`);
    }
  };

  let tail = Promise.resolve();
  const port: LivePort = {
    game: adapter.id,
    dispatch(req) {
      const result = tail.then(() => run(req));
      tail = result.then(() => {}, () => {});
      return result;
    },
    replayProgress() {
      return { generation, steps: manager.listSessions().data![0]!.actionIndex };
    },
    collectFrameMeta() {
      if (options.collectFrameMeta) return options.collectFrameMeta(state);
      const summary = manager.listSessions().data?.[0];
      return collectDefaultDomFrameMeta(adapter.id, summary?.actionIndex ?? 0);
    },
  };
  window.__GAME_KIT_DEV__ = port;
  function onPageHide(event: PageTransitionEvent) {
    if (!event.persisted) dispose();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (window.__GAME_KIT_DEV__ === port) delete window.__GAME_KIT_DEV__;
    window.removeEventListener('pagehide', onPageHide);
    manager.stopSession(session);
  }
  window.addEventListener('pagehide', onPageHide);
  return {
    get state() { return state; },
    get paused() { return paused; },
    dispatch(action) {
      if (disposed || paused) return;
      const res = manager.executeInSession({ session, plan: { steps: [{ action: { ...action } }] } });
      if (!res.ok) throw new Error(res.error?.message);
      present(false);
    },
    reset() {
      if (disposed || paused) return;
      manager.resetSession({ session });
      present(true);
    },
    dispose,
  };
}
