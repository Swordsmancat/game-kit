import { isDeepStrictEqual } from 'node:util';
import { CONSOLE_PROTOCOL_VERSION, validateCommandRequest, type ConsoleErrorCode, type ConsoleResponse, type GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { SelectorDiagnostic } from '@game-kit/plugin-selector/pure';
import { checkContent, isSelectorDiagnostic, projectContent } from '@game-kit/plugin-selector/generate';
import { projectRoutes } from '../../../scripts/content-verification/project-routes.mjs';
import { projectRoot } from './adapters';
import { captureContent, contentBaseline } from './contentBaseline';
import { changedRecords, checkChangeScope, contentDiff } from './contentDiff';
import { contentImpact } from './contentImpact';
import { suggestRepair } from './contentRepair';
import { digest, openContent } from './contentStore';
import { describeContent } from './contentView';
import { verifyBatch, verifyContent, type VerificationJob, type VerificationReport } from './contentVerify';
import type { DispatchRequest } from './dispatcher';

const inputs = ['edit', 'intent', 'program', 'args', 'choices'] as const;
interface SavedPreview {
  game: string;
  request: Pick<DispatchRequest, typeof inputs[number]>;
  approval: object;
  source: string;
  revision: string;
  valid: boolean;
  changes: unknown;
  impact: unknown;
  issues: unknown;
  steps?: unknown;
  program?: unknown;
}

/** Never replay dispatch options, project paths, or writes embedded in a saved preview. */
function resume(req: DispatchRequest, preview: SavedPreview): DispatchRequest {
  const { request, approval } = preview;
  if (preview.game !== req.game || preview.valid !== true ||
      Object.keys(request).some(key => !(inputs as readonly string[]).includes(key))) {
    throw new SelectorDiagnostic('INVALID', 'apply', 'successful preview for this game');
  }
  const edit = { command: 'content', game: req.game, ...request, approve: approval };
  const issue = validateCommandRequest(edit);
  if (issue) throw new SelectorDiagnostic('INVALID', 'apply.request', issue);
  return { ...edit, view: req.view, verify: req.verify };
}

interface PendingVerification extends VerificationJob {
  finish(result: VerificationReport | Error): ConsoleResponse;
}

export function verifyWorkspaceContent(adapters: readonly GameAdapter[], view: DispatchRequest['view'] = 'summary',
  requestId: string): ConsoleResponse {
  const projects = [];
  const skipped: string[] = [];
  const unchanged: string[] = [];
  const envelope = { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId } as const;
  const pending: PendingVerification[] = [];
  const prepared = [];
  for (const adapter of adapters) {
    const game = adapter.id;
    if (!adapter.content) { skipped.push(game); continue; }
    const response = prepareCommand(adapter, { command: 'content', game, verify: true, view }, requestId, false);
    if ('finish' in response) pending.push(response);
    prepared.push({ game, response });
  }
  const reports = verifyBatch(pending);
  let index = 0;
  for (const { game, response } of prepared) {
    const { ok, data, error } = 'finish' in response ? response.finish(reports[index++]!) : response;
    if (ok && (data as { unchanged?: boolean }).unchanged) unchanged.push(game);
    else projects.push({ game, ok, data, error });
  }
  const data = { applied: false, projects, unchanged, skipped };
  if (!projects.length && !unchanged.length) return { ...envelope, ok: false, data,
    error: { code: 'UNSUPPORTED_CAPABILITY', message: 'No project exposes a content source.' } };
  const failed = projects.filter(project => !project.ok).map(project => project.game);
  if (failed.length) return { ...envelope, ok: false, data,
    error: { code: 'ASSERTION_FAILED', message: `Content verification incomplete: ${failed.join(', ')}` } };
  return { ...envelope, ok: true, data };
}

export function runContentCommand(adapter: GameAdapter | null, req: DispatchRequest, requestId: string, writable: boolean,
  evidenceDir?: string): ConsoleResponse {
  const response = prepareCommand(adapter, req, requestId, writable);
  return 'finish' in response ? response.finish(verifyBatch([response], evidenceDir)[0]!) : response;
}

function prepareCommand(adapter: GameAdapter | null, req: DispatchRequest, requestId: string, writable: boolean): ConsoleResponse | PendingVerification {
  const envelope = { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId } as const;
  const timings: Record<string, number> | undefined = req.view === 'trace' ? {} : undefined;
  const launch = Number(process.env.GAME_KIT_LAUNCH_MS);
  if (timings && Number.isFinite(launch)) timings.startup = Date.now() - launch;
  function measure<T>(key: string, work: () => T): T {
    if (!timings) return work();
    const start = performance.now();
    try { return work(); } finally { timings[key] = Number((performance.now() - start).toFixed(3)); }
  }
  const trace = timings && { timingsMs: timings };
  const ok = (data: object): ConsoleResponse => ({ ...envelope, ok: true, data: trace ? { ...data, trace } : data });
  const fail = (code: ConsoleErrorCode, message: string, details?: unknown, data?: object): ConsoleResponse =>
    ({ ...envelope, ok: false, error: { code, message, details }, data: trace ? { ...data, trace } : data });
  if (!adapter) return fail('GAME_NOT_FOUND', `Unknown game ${req.game}`);
  const root = projectRoot(adapter);
  const { content: spec, id: game } = adapter;
  if (!root || !spec) return fail('UNSUPPORTED_CAPABILITY', `${game} does not expose a project content source`);
  if (!writable && (req.apply !== undefined || req.approve !== undefined || req.undo !== undefined)) {
    return fail('UNSUPPORTED_CAPABILITY', 'Read-only authoring host. Use the local CLI or opt into writes when launching MCP.');
  }
  try {
    // The dispatcher checks the saved envelope against the shared command schema before routing here.
    const preview = req.apply as SavedPreview | undefined;
    if (preview) req = resume(req, preview);
    const direct = req.verify && req.approve === undefined;
    if (direct && inputs.some(key => req[key] !== undefined)) return fail('INVALID_PLAN', 'Verify an existing change, or apply an approved preview with verify.');
    if (req.previous !== undefined && !direct) return fail('INVALID_PLAN', 'Use previous only with direct verification.');
    if (req.verify === false && req.group !== undefined) return fail('INVALID_PLAN', 'A change scope requires verify:true.');
    if (direct && req.group !== undefined) {
      if (!Object.hasOwn(spec.tables, req.group)) return fail('INVALID_PLAN', 'Use a declared table as the change scope.');
      const { schema } = spec.tables[req.group]!;
      if (req.fields && (!req.fields.length || new Set(req.fields).size !== req.fields.length ||
          req.fields.some(field => field === schema.key || !Object.hasOwn(schema.facts, field)))) {
        return fail('INVALID_PLAN', 'Use distinct non-key fields declared on the scoped table.');
      }
    }
    if (req.view === 'snapshot' && req.group !== undefined) return fail('INVALID_PLAN', 'A snapshot covers the whole content document.');
    const store = measure('read', () => openContent(root, game, spec));
    const { document, revision, project } = store;
    const header = { game, source: spec.source, revision, writable };
    if (req.undo !== undefined) return ok({ ...header, revision: measure('undo', () => store.undo(req.undo)), restored: true, restartRequired: true });
    const approved = req.approve as { project?: string; revision?: string } | undefined;
    if (approved && (approved.project !== project || approved.revision !== revision)) {
      return fail('STALE_REVISION', 'Project or source has changed. Preview against the current project.');
    }
    const current = measure('current', () => checkContent(spec, document));
    if (direct || req.view === 'snapshot') {
      const entries = ['index.html', ...Object.keys(spec.verification?.files ?? {})
        .filter(name => name !== 'index.html' && !name.startsWith('src/') && name !== spec.source)];
      const scope = { root, project, game, source: spec.source, entries };
      const info = { ...header, applied: false, valid: !current.issues.length, issues: current.issues };
      if (current.issues.length) return fail('VALIDATION_FAILED', 'Fix the current content before verification.', current.issues[0], info);
      if (req.view === 'snapshot') return ok({ ...info, ...captureContent(scope, document) });
      const { before, baseline, files, checkSources } = measure('baseline', () => contentBaseline(scope, req.previous));
      const sameContent = isDeepStrictEqual(before, document);
      const prior = sameContent ? current : measure('previous', () => checkContent(spec, before));
      if (prior.issues.length) return fail('VALIDATION_FAILED', 'Invalid baseline for the current schema.', prior.issues[0],
        { ...info, baseline, baselineIssues: prior.issues });
      const { changes, reordered } = sameContent ? { changes: [], reordered: [] } : measure('diff', () => contentDiff(spec, before, document));
      const delta = { files, reordered };
      const brief = req.view === 'summary';
      const rows = brief || req.group ? changedRecords(changes) : undefined;
      const scopeCheck = req.group ? checkChangeScope(req, rows!, delta) : undefined;
      const report = { ...info, baseline, ...delta, changes: brief ? rows : changes, ...(scopeCheck && { scope: scopeCheck }) };
      if (scopeCheck && !scopeCheck.ok) return fail('ASSERTION_FAILED',
        'Expected change scope not met. Review scope and changes before verification.', undefined, report);
      const impact = measure('impact', () => changes.length
        ? contentImpact(game, spec, changes, prior.links, current.links, delta)
        : contentImpact(game, spec, changes, [], [], delta));
      const result = { ...report, ...(brief ? { affectedCount: impact.affected.length } : { impact }) };
      if (!changes.length && !files.length && !reordered.length) return ok({ ...result, unchanged: true });
      return {
        input: { root, game, domain: spec.domain, source: spec.source, revision,
          before, after: document, changes, affected: impact.affected, direct: delta, routes: projectRoutes(spec) },
        required: impact.verification,
        checkSources,
        finish(verification) {
          try {
            if (verification instanceof Error) throw verification;
            if (timings) timings.verify = verification.durationMs;
            const data = { ...result, verification: brief ? {
              status: verification.status, environment: verification.environment, evidence: verification.evidence,
              checks: verification.checks.map(check => {
                const { id, status, scope, targets, checkpoints, diagnosis, comparison } = check;
                return status === 'passed' ? { id, status, scope, targets, checkpoints, diagnosis, comparison } : check;
              }),
            } : verification };
            return verification.status === 'passed' ? ok(data) : fail('ASSERTION_FAILED',
              `Direct verification ${verification.status}. Review the checks and evidence.`, undefined, data);
          } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            const evidence = error instanceof Error && 'evidence' in error ? error.evidence : undefined;
            const conflict = error instanceof Error && 'code' in error && error.code === 'EEXIST';
            return fail(conflict ? 'REQUEST_CONFLICT' : isSelectorDiagnostic(error) && error.code === 'STALE' ? 'STALE_REVISION' : 'INTERNAL_ERROR',
              conflict ? 'Choose a new --evidence-dir.' : 'Direct verification interrupted. No edits were applied.',
              reason, { ...result, verification: { status: 'unverified', reason, evidence } });
          }
        },
      };
    }
    if (req.edit === undefined && req.intent === undefined && req.program === undefined) {
      return ok({ ...header, valid: !current.issues.length, issues: current.issues,
        ...measure('discovery', () => describeContent(spec, document, current.links, req)) });
    }
    const plan = measure(req.approve ? 'recompute' : 'candidate', () => projectContent(spec, document, revision, req));
    const { changes, steps, issues, candidate, program } = plan;
    const impact = measure('impact', () => contentImpact(game, spec, changes, current.links, plan.links));
    const compact = req.view === 'summary' || req.view === 'focus';
    const result = { ...header, valid: !issues.length, changes, issues, impact, ...(!compact && { steps, program }) };
    if (issues.length) {
      const repair = measure('repair', () => suggestRepair(spec, document, revision, plan));
      return fail('VALIDATION_FAILED', 'Candidate rejected. No project files changed.', issues[0], { ...result, repair });
    }
    if (!changes.length || isDeepStrictEqual(candidate, document)) {
      return req.approve !== undefined ? fail('STALE_REVISION', 'No pending changes') : ok({ ...result, unchanged: true });
    }
    const next = JSON.stringify(candidate, null, 2) + '\n';
    const request = Object.fromEntries(inputs.filter(key => req[key] !== undefined).map(key => [key, req[key]]));
    const approval = { project, revision, candidate: digest(next),
      scope: digest(JSON.stringify([game, spec, request, steps, changes, impact])) };
    if (req.approve === undefined) return ok({ ...result, request, approval });
    if (!isDeepStrictEqual(req.approve, approval) || (preview && (preview.source !== header.source ||
        preview.revision !== revision || !isDeepStrictEqual(preview.changes, changes) || !isDeepStrictEqual(preview.impact, impact) ||
        !isDeepStrictEqual(preview.issues, issues) || ('steps' in preview && !isDeepStrictEqual(preview.steps, steps)) ||
        ('program' in preview && JSON.stringify(preview.program) !== JSON.stringify(program))))) {
      return fail('STALE_REVISION', 'Preview this exact change again against the current project');
    }
    const undo = measure('commit', () => store.commit(next));
    const receipt = { ...(compact ? { ...header, changed: changes.length } : result), applied: true, revision: undo.after, undo, restartRequired: true };
    if (!req.verify) return ok(receipt);
    try {
      const verification = measure('verify', () => verifyContent({ root, game, domain: spec.domain, source: spec.source, revision: undo.after,
        before: document, after: candidate, changes, affected: impact.affected, routes: projectRoutes(spec) }, impact.verification));
      const data = { ...receipt, verification };
      return verification.status === 'passed' ? ok(data) : fail('ASSERTION_FAILED',
        `Committed, verification ${verification.status}. Review evidence or undo.`, undefined, data);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail('INTERNAL_ERROR', 'Committed, verification interrupted. Use the receipt to undo.', message,
        { ...receipt, verification: { status: 'unverified', reason: message } });
    }
  } catch (error) {
    if (isSelectorDiagnostic(error)) {
      const { code, path, expected, clarification, span } = error;
      return fail(code === 'STALE' ? 'STALE_REVISION' : code === 'BUSY' ? 'REQUEST_CONFLICT' : 'INVALID_PLAN', error.message,
        { code, path, expected, clarification, span });
    }
    if (error instanceof SyntaxError) return fail('VALIDATION_FAILED', `Invalid content JSON: ${error.message}`);
    return fail('INTERNAL_ERROR', error instanceof Error ? error.message : String(error));
  }
}
