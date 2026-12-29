import { hash } from 'node:crypto';
import { CONSOLE_PROTOCOL_VERSION, type ConsoleResponse, type SessionManager } from '@game-kit/plugin-dev-console/pure';
import { describeSelectors, generateSelector, isSelectorDiagnostic, selectInContext } from '@game-kit/plugin-selector/generate';
import type { DispatchRequest } from './dispatcher';
import { runMapSelector } from './selectorMap';

export function runSelectorCommand(manager: SessionManager, req: DispatchRequest, requestId: string): ConsoleResponse {
  const envelope = { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId } as const;
  try {
    if (req.command === 'selector-map') return { ...envelope, ok: true, data: runMapSelector(req) };
    if (req.session) return manager.selectInSession({ ...req, session: req.session, intent: req.intent!, requestId });
    const adapter = manager.getAdapter(req.game!);
    if (!adapter) return { ...envelope, ok: false, error: { code: 'GAME_NOT_FOUND', message: `Unknown game ${req.game}` } };
    const language = adapter.selectors;
    if (!language || !language.domains().length) {
      return { ...envelope, ok: false, error: { code: 'UNSUPPORTED_CAPABILITY', message: `${adapter.id} has no selector vocabulary` } };
    }
    const { intent, domain, candidate, choices, scenario, saveAs, from } = req;
    const game = adapter.id;
    if (intent === undefined) return { ...envelope, ok: true, data: {
      game, preview: !!adapter.selectorView, ...describeSelectors(language, domain),
    } };
    if (!scenario) return { ...envelope, ok: true, data: {
      game, intent, ...generateSelector(language, { intent, domain, candidate, choices }),
    } };
    if (!adapter.selectorView) {
      return { ...envelope, ok: false, error: { code: 'UNSUPPORTED_CAPABILITY', message: `${game} has no selector preview` } };
    }
    const domains = language.domains();
    const prior = req.context && typeof req.context === 'object' && 'domain' in req.context && typeof req.context.domain === 'string'
      ? req.context.domain : undefined;
    const selected = domain ?? prior ?? (domains.length === 1 ? domains[0]! : generateSelector(language, { intent, candidate, choices }).rule.domain);
    language.describe(selected);
    const started = manager.startSession({ game, scenario, seed: req.seed, requestId });
    if (!started.ok) return started;
    const session = started.session!;
    try {
      const snapshot = manager.queryState({ session, full: true, requestId });
      if (!snapshot.ok) return snapshot;
      // Session ids are local and ephemeral. Identical openings must have the same id across CLI processes.
      const revision = hash('sha256', JSON.stringify([game, adapter.gameVersion, adapter.contentVersion, scenario, req.seed, snapshot.data]));
      const view = adapter.selectorView(snapshot.data, selected, revision);
      const result = selectInContext(language, view, { intent, choices, candidate, from, saveAs }, req.context);
      return { ...envelope, ok: true, data: { game, scenario, intent, ...result } };
    } finally { manager.stopSession(session, `${requestId}:cleanup`); }
  } catch (error) {
    if (!isSelectorDiagnostic(error)) throw error;
    const { code, path, expected, span, clarification } = error;
    return { ...envelope, ok: false, error: {
      code: code === 'INCOMPLETE' ? 'VALIDATION_FAILED' : 'INVALID_PLAN', message: error.message,
      details: { code, path, expected, span, clarification },
    } };
  }
}
