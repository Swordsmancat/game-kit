import type { ContextSelection, SelectorTurn } from '@game-kit/plugin-selector/generate';
import type { ConsoleResponse } from './protocol';
import { deepEqual } from './query';
import { compileSemanticPlan, selectCurrent, semanticError, type SemanticInput, type SemanticPreview, type SemanticPreviewData } from './semanticPlan';
import type { ManagedSession, SessionManager } from './sessionTypes';
import { cacheWrite, checkWriteGuards, errorResponse, makeResponse } from './writeGuards';

export type { SemanticPreview, SemanticPreviewData, SemanticStepPreview } from './semanticPlan';

interface SessionRequest {
  readonly session: string;
  readonly expectedRevision?: number;
  readonly requestId?: string;
}

export interface SessionSemantics {
  selectInSession(options: SessionRequest & SelectorTurn & { readonly game?: string; readonly domain?: string; readonly context?: unknown }):
    ConsoleResponse<ContextSelection & { readonly game: string; readonly scenario: string; readonly intent: string }>;
  previewSemantic(options: SessionRequest & SemanticInput): ConsoleResponse<SemanticPreviewData>;
  applySemantic(options: SessionRequest & { readonly approve: unknown; readonly includeRepro?: boolean }): ReturnType<SessionManager['executeInSession']>;
}

interface Pending {
  readonly source: SemanticInput;
  readonly preview: SemanticPreview;
}
interface View {
  readonly id: string;
  readonly revision: number;
  readonly pending: Map<string, Pending>;
}

let serial = 0;
const MAX_PENDING = 8;

/** The transport round-trips JSON. Keep the issued copy separate from any caller-owned objects. */
function wireCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createSessionSemantics(sessions: ReadonlyMap<string, ManagedSession>, nextRequestId: (value?: string) => string,
  execute: SessionManager['executeInSession']): SessionSemantics {
  // A stopped session and its approvals can be collected even when its public name is reused.
  const views = new WeakMap<ManagedSession, View>();
  function viewFor(s: ManagedSession): View {
    const cached = views.get(s);
    if (cached?.revision === s.revision) return cached;
    const view = { id: `session/${Date.now()}/${++serial}/${s.revision}`, revision: s.revision, pending: new Map<string, Pending>() };
    views.set(s, view);
    return view;
  }
  function readSession<T>(options: SessionRequest, read: (s: ManagedSession, view: View, requestId: string) => ConsoleResponse<T>): ConsoleResponse<T> {
    const requestId = nextRequestId(options.requestId);
    const s = sessions.get(options.session);
    if (!s) return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${options.session}"` });
    if (options.expectedRevision !== undefined && options.expectedRevision !== s.revision) {
      return errorResponse(requestId, { code: 'STALE_REVISION', message: `Session ${s.id} is at revision ${s.revision}`,
        expected: options.expectedRevision, actual: s.revision }, s.id, s.revision);
    }
    return read(s, viewFor(s), requestId);
  }
  return {
    selectInSession(options) {
      return readSession(options, (s, view, requestId) => {
        const game = s.adapter.id;
        if (options.game !== undefined && options.game !== game) {
          return errorResponse(requestId, { code: 'INVALID_PLAN', message: `Session ${s.id} belongs to ${game}` }, s.id, s.revision);
        }
        if (!s.adapter.selectors || !s.adapter.selectorView) {
          return errorResponse(requestId, { code: 'UNSUPPORTED_CAPABILITY', message: `${game} has no selector preview` }, s.id, s.revision);
        }
        try {
          const result = selectCurrent(s.adapter, s.state, view.id, options);
          return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision,
            data: { game, scenario: s.scenarioId, intent: options.intent, ...result } });
        } catch (error) {
          return errorResponse(requestId, semanticError(error), s.id, s.revision);
        }
      });
    },
    previewSemantic(options) {
      return readSession(options, (s, view, requestId) => {
        const { intent, program, args, choices, context } = options;
        const source = { intent, program, args, choices, context };
        const id = `${view.id}/${++serial}`;
        const data = compileSemanticPlan(s, view.id, id, source);
        if ('code' in data) return errorResponse(requestId, data, s.id, s.revision);
        if (data.preview.plan.steps.length) {
          if (view.pending.size >= MAX_PENDING) view.pending.delete(view.pending.keys().next().value!);
          view.pending.set(id, wireCopy({ source, preview: data.preview }));
        }
        return makeResponse({ requestId, ok: true, session: s.id, revision: s.revision, data });
      });
    },
    applySemantic(options) {
      const { session, approve, includeRepro, expectedRevision } = options;
      const requestId = nextRequestId(options.requestId);
      const s = sessions.get(session);
      if (!s) return errorResponse(requestId, { code: 'SESSION_NOT_FOUND', message: `Unknown session "${session}"` });
      const fp = JSON.stringify({ op: 'semantic.apply', approve, includeRepro: !!includeRepro });
      const guard = checkWriteGuards(s, requestId, fp, expectedRevision);
      if (guard) return guard as ReturnType<typeof execute>;
      if (!approve || typeof approve !== 'object' || !('id' in approve) || typeof approve.id !== 'string' ||
          !('session' in approve) || approve.session !== session || !('revision' in approve)) {
        return errorResponse(requestId, { code: 'INVALID_PLAN', message: 'Supply the complete preview for this session' }, session, s.revision);
      }
      if (approve.revision !== s.revision) return errorResponse(requestId, { code: 'STALE_REVISION',
        message: 'Session changed since preview', expected: approve.revision, actual: s.revision }, session, s.revision);
      const view = viewFor(s);
      const issued = view.pending.get(approve.id);
      if (!issued || !deepEqual(issued.preview, wireCopy(approve))) {
        return errorResponse(requestId, { code: 'INVALID_PLAN', message: 'Missing, empty, expired or modified semantic preview' }, session, s.revision);
      }
      const current = compileSemanticPlan(s, view.id, approve.id, issued.source);
      if ('code' in current) return errorResponse(requestId, current, session, s.revision);
      if (!deepEqual(issued.preview, wireCopy(current.preview))) {
        return errorResponse(requestId, { code: 'STALE_REVISION', message: 'Targets, actions or effects changed. Preview again.' }, session, s.revision);
      }
      // Execute only the freshly compiled plan. Retain this operation's fingerprint for idempotent retries.
      const response = execute({ session, plan: current.preview.plan, expectedRevision: issued.preview.revision, requestId, includeRepro });
      cacheWrite(s, requestId, fp, response);
      return response;
    },
  };
}
