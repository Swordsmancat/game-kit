/**
 * CLI argument parser and runner for `game-kit`.
 * Writes strictly machine-readable JSON to stdout (unless `--human` is passed);
 * operational logs go to stderr. Returns standard exit codes 0 / 1 / 2 / 3.
 */
import { closeSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BUILTIN_COMMANDS,
  CONSOLE_PROTOCOL_VERSION,
  exitCodeForResponse,
  type ConsoleMode,
  type ConsoleResponse,
  type ExecutionPlan,
} from '@game-kit/plugin-dev-console/pure';
import type { ParameterBoundary, ParameterValue } from '@game-kit/plugin-tuning/pure';
import type { BalanceParamValue, ReproRecord } from '@game-kit/sim-tools';
import { loadBuiltinGameAdapters } from './adapters';
import { commandHelp } from './commandHelp';
import { dispatchVisual } from './visual';
import { createUniqueRequestId } from './artifactStore';
import { sendDaemonRequest, startLocalDaemon } from './daemon';
import {
  runPlaytestCommand,
  type PlaytestCommandRequest,
  type PlaytestComprehension,
  type PlaytestInputAction,
} from './playtestCommand';
import {
  createGameCliDispatcher,
  type DispatchRequest,
  type ExperimentSpec,
  type GameCliDispatcher,
} from './dispatcher';

export interface ParsedCliCommand {
  readonly request: DispatchRequest | null;
  readonly playtestRequest?: PlaytestCommandRequest;
  readonly daemonPort?: number;
  readonly startDaemon?: boolean;
  readonly human: boolean;
  readonly outputPath?: string;
  readonly evidenceDir?: string;
  readonly parseError?: string;
  readonly help?: { readonly topic: string; readonly game?: string };
}

function parsePrimitive(raw: string): BalanceParamValue {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  const num = Number(raw);
  if (raw.trim().length > 0 && Number.isFinite(num)) return num;
  return raw;
}

function readJsonInput(pathOrDash: string): unknown {
  const text = pathOrDash === '-' ? readFileSync(0, 'utf8') : readFileSync(pathOrDash, 'utf8');
  return JSON.parse(text);
}

const booleanOptions = ['help', 'human', 'json', 'trace', 'matched-expectation'];
const valueOptions = [
  'output', 'port', 'value', 'artifact-dir', 'evidence-dir',
  'session-dir', 'persona', 'action', 'expectation', 'observation', 'comprehension',
];
for (const command of BUILTIN_COMMANDS) {
  for (const [key, spec] of Object.entries(command.inputSchema.properties)) {
    const option = key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
    const group = spec.type === 'boolean' ? booleanOptions : valueOptions;
    if (!group.includes(option)) group.push(option);
  }
}

export function parseCliArgs(argv: readonly string[]): ParsedCliCommand {
  const positionals: string[] = [];
  const flags = new Map<string, string>();
  const boolFlags = new Set<string>();

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      const key = arg.slice(2, eq === -1 ? undefined : eq);
      if (key === 'evidence-dir' && flags.has(key)) {
        return { request: null, human: boolFlags.has('human'), parseError: 'Use --evidence-dir only once' };
      }
      if ((key === 'profiles' || key === 'goals' || key === 'fields') && flags.has(key)) {
        return { request: null, human: boolFlags.has('human'), parseError: `Use one comma-separated --${key} list` };
      }
      if (eq !== -1) {
        flags.set(key, arg.slice(eq + 1));
      } else if (booleanOptions.includes(key)) {
        boolFlags.add(key);
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags.set(key, next);
          i += 1;
        } else {
          boolFlags.add(key);
        }
      }
    } else {
      positionals.push(arg);
    }
  }

  const human = boolFlags.has('human');
  for (const key of boolFlags) {
    if (!booleanOptions.includes(key)) return { request: null, human, parseError: `Missing value or unknown flag --${key}` };
  }
  for (const [key, value] of flags) {
    if (!valueOptions.includes(key) || !value.trim()) return { request: null, human, parseError: `Invalid option --${key}` };
  }
  if (boolFlags.has('help')) {
    const game = flags.get('game');
    if (positionals.length === 1 && positionals[0] === 'content' && game && flags.has('group')) {
      // Help never resolves file arguments, forwards writes or reserves an output path.
      return { request: { command: 'content', game, group: flags.get('group'), id: flags.get('id'), view: 'guide' }, human };
    }
    return { request: null, human, help: { topic: positionals.join(' '), game } };
  }
  const shortTune = positionals[0] === 'tune' && positionals[1] === 'set';
  if ((flags.has('value') && !shortTune) || (positionals[0] === 'tune' && (flags.has('value') || flags.has('param')) &&
      (!shortTune || !flags.has('value') || !flags.has('param') || flags.has('overrides')))) {
    return { request: null, human, parseError: 'Use --param and --value together for tune set, or supply --overrides' };
  }
  const outputPath = flags.get('output');
  const portRaw = flags.get('port');
  const daemonPort = portRaw !== undefined ? Number(portRaw) : undefined;

  if (daemonPort !== undefined && (!Number.isInteger(daemonPort) || daemonPort < 0 || daemonPort > 65535 ||
    (daemonPort === 0 && positionals[0] !== 'daemon') || flags.has('artifact-dir') || flags.has('cdp'))) {
    return { request: null, human, parseError: 'Use a valid daemon port without --artifact-dir or --cdp' };
  }
  const cmd0 = positionals[0];
  const cmd1 = positionals[1];
  const evidenceDir = flags.get('evidence-dir');
  if (evidenceDir && (cmd0 !== 'content' || cmd1 !== 'verify' || !flags.has('game') || daemonPort !== undefined ||
      flags.has('cdp') || flags.get('view') === 'snapshot')) {
    return { request: null, human, parseError: '--evidence-dir requires local content verify for one game' };
  }
  if (evidenceDir && outputPath && resolve(outputPath) === resolve(evidenceDir)) {
    return { request: null, human, parseError: 'Use a separate --output file and --evidence-dir directory' };
  }
  if (cmd0 === 'content') {
    if (outputPath && flags.has('port')) return { request: null, human, parseError: 'Save receipts on the direct CLI only.' };
    const preview = cmd1 === 'preview' && positionals.length === 2 && ['edit', 'intent', 'program'].some(key => flags.has(key)) &&
      !['apply', 'approve', 'undo'].some(key => flags.has(key));
    if (cmd1 === 'find' && positionals.length === 3 && !flags.has('query')) {
      flags.set('query', positionals[2]!);
    } else if (cmd1 === 'verify' && positionals.length === 2) {
      if (['apply', 'approve', 'undo', 'edit', 'intent', 'program'].some(key => flags.has(key))) {
        return { request: null, human, parseError: 'content verify is read-only. Use content apply PREVIEW --verify to commit.' };
      }
      boolFlags.add('verify');
    } else if (cmd1 === 'snapshot' && positionals.length === 2 && !flags.has('view')) {
      flags.set('view', 'snapshot');
    } else if (cmd1 === 'guide' && positionals.length <= 4 && !flags.has('view') &&
        !(positionals[2] && flags.has('group')) && !(positionals[3] && flags.has('id'))) {
      flags.set('view', 'guide');
      if (positionals[2]) flags.set('group', positionals[2]);
      if (positionals[3]) flags.set('id', positionals[3]);
    } else if ((cmd1 === 'apply' || cmd1 === 'undo') && positionals.length === 3 && !flags.has(cmd1)) {
      flags.set(cmd1, positionals[2]!);
    } else if (positionals.length !== 1 && !preview) {
      return { request: null, human, parseError: 'Use content find TEXT | guide [TABLE [ID]] | snapshot | verify [--previous FILE] | preview --edit JSON | apply PREVIEW | undo RECEIPT.' };
    }
  }
  if (cmd0 === 'selector-map' && outputPath && flags.has('map') && resolve(flags.get('map')!) === resolve(outputPath)) {
    return { request: null, human, parseError: 'Use a separate --output path to keep the source map intact' };
  }
  if (!cmd0) {
    return { request: null, human, parseError: 'Missing command. Try: inspect --game p1-2d-outpost --json' };
  }

  if (cmd0 !== 'audit' && (flags.has('profiles') || flags.has('goals'))) {
    return { request: null, human, parseError: '--profiles and --goals require audit' };
  }
  if (cmd0 === 'daemon') {
    return { request: null, human, startDaemon: true, daemonPort: daemonPort ?? 0 };
  }
  if (cmd0 === 'playtest') {
    if (cmd1 !== 'start' && cmd1 !== 'input' && cmd1 !== 'capture' && cmd1 !== 'finish') {
      return { request: null, human, parseError: 'playtest requires subcommand: start | input | capture | finish' };
    }
    try {
      const actionFlag = flags.get('action');
      const action = actionFlag
        ? (actionFlag.trim().startsWith('{') ? JSON.parse(actionFlag) : readJsonInput(actionFlag)) as PlaytestInputAction
        : undefined;
      const compFlag = flags.get('comprehension');
      const comprehension = compFlag
        ? (compFlag.trim().startsWith('{') ? JSON.parse(compFlag) : readJsonInput(compFlag)) as PlaytestComprehension
        : undefined;
      const playtestRequest: PlaytestCommandRequest = {
        op: cmd1,
        requestId: flags.get('request-id'),
        cdp: flags.get('cdp'),
        sessionDir: flags.get('session-dir'),
        artifactDir: flags.get('artifact-dir'),
        personaId: flags.get('persona'),
        budget: flags.has('budget') ? Number(flags.get('budget')) : undefined,
        action,
        expectation: flags.get('expectation'),
        observation: flags.get('observation'),
        matchedExpectation: boolFlags.has('matched-expectation') ? true : undefined,
        comprehension,
      };
      return { request: null, playtestRequest, human, outputPath };
    } catch (err) {
      return { request: null, human, parseError: err instanceof Error ? err.message : String(err) };
    }
  }

  let command = cmd0;
  if (
    cmd0 === 'session' ||
    cmd0 === 'semantic' ||
    cmd0 === 'snapshot' ||
    cmd0 === 'replay' ||
    cmd0 === 'sim' ||
    cmd0 === 'verify'
  ) {
    if (!cmd1) {
      return { request: null, human, parseError: `Missing subcommand for "${cmd0}"` };
    }
    command = `${cmd0}.${cmd1}`;
  } else if (cmd0 === 'state' || cmd0 === 'actions' || cmd0 === 'diff' || cmd0 === 'events' || cmd0 === 'logs') {
    command = `query.${cmd0}`;
  }

  try {
    const tableInput = (field: string) => flags.has(field) ? readJsonInput(flags.get(field)!) : undefined;
    function selectorInput(field: string, resultField = field) {
      const arg = flags.get(field);
      if (!arg) return;
      const input: unknown = /^[{\[]/.test(arg.trimStart()) ? JSON.parse(arg) : readJsonInput(arg);
      if (input && typeof input === 'object' && 'ok' in input && 'data' in input && input.data && typeof input.data === 'object') {
        if (field === 'apply' && input.ok === true) return input.data;
        const committed = field === 'undo' && 'applied' in input.data && input.data.applied === true;
        if ((input.ok === true || committed) && Object.hasOwn(input.data, resultField)) return Reflect.get(input.data, resultField);
      }
      return input;
    }
    const planFlag = flags.get('plan');
    const plan = planFlag ? (readJsonInput(planFlag) as ExecutionPlan<Record<string, unknown>>) : undefined;
    const expFlag = flags.get('experiment');
    const experiment = expFlag ? (readJsonInput(expFlag) as ExperimentSpec) : undefined;
    const recordFlag = flags.get('record');
    const record = recordFlag
      ? (readJsonInput(recordFlag) as ReproRecord<unknown, { readonly kind: string }, unknown>)
      : undefined;

    let overrides: Record<string, ParameterValue> | undefined;
    const overridesFlag = flags.get('overrides');
    if (overridesFlag) {
      overrides = JSON.parse(overridesFlag) as Record<string, ParameterValue>;
    } else if (flags.has('param') && flags.has('value') && cmd0 === 'tune') {
      overrides = { [flags.get('param')!]: parsePrimitive(flags.get('value')!) };
    }

    const valuesFlag = flags.get('values');
    const values = valuesFlag ? valuesFlag.split(',').map((s) => parsePrimitive(s.trim())) : undefined;
    const fieldsFlag = flags.get('fields');
    const fields = fieldsFlag ? fieldsFlag.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
    const idsFlag = flags.get('ids');
    const ids = idsFlag ? idsFlag.split(',').map((s) => s.trim()).filter(Boolean) : undefined;

    const request: DispatchRequest = {
      command,
      requestId: flags.get('request-id'),
      game: flags.get('game'),
      domain: flags.get('domain'),
      intent: flags.get('intent'),
      candidate: flags.get('candidate'),
      choices: selectorInput('choices'),
      context: selectorInput('context'),
      from: flags.get('from'),
      saveAs: flags.get('save-as'),
      map: selectorInput('map'),
      edit: selectorInput('edit'),
      approve: selectorInput('approve', command === 'content' ? 'approval' : 'preview'),
      apply: selectorInput('apply'),
      verify: boolFlags.has('verify') || undefined,
      view: flags.get('view') as DispatchRequest['view'],
      undo: selectorInput('undo'),
      program: selectorInput('program'),
      args: selectorInput('args'),
      session: flags.get('session'),
      scenario: flags.get('scenario'),
      seed: flags.has('seed') ? Number(flags.get('seed')) : undefined,
      mode: flags.get('mode') as ConsoleMode | undefined,
      cdp: flags.get('cdp'),
      expectedRevision: flags.has('expected-revision') ? Number(flags.get('expected-revision')) : undefined,
      plan,
      includeRepro: boolFlags.has('include-repro') || boolFlags.has('trace') || undefined,
      fields,
      full: boolFlags.has('full') || undefined,
      fromSnapshot: flags.get('from-snapshot'),
      name: flags.get('name') ?? (cmd0 === 'snapshot' ? positionals[2] : undefined),
      newSession: flags.get('new-session'),
      cursor: flags.has('cursor') ? Number(flags.get('cursor')) : undefined,
      limit: flags.has('limit') ? Number(flags.get('limit')) : undefined,
      op: (cmd0 === 'tune' ? cmd1 : flags.get('op')) as DispatchRequest['op'],
      id: flags.get('id') ?? (cmd0 === 'tune' && cmd1 === 'describe' ? positionals[2] : undefined),
      group: flags.get('group'),
      query: flags.get('query'),
      tag: flags.get('tag'),
      overrides,
      ids,
      boundary: flags.get('boundary') as ParameterBoundary | undefined,
      record,
      level: flags.get('level'),
      searchTimeoutMs: flags.has('search-timeout-ms') ? Number(flags.get('search-timeout-ms')) : undefined,
      allowVersionMismatch: boolFlags.has('allow-version-mismatch') || undefined,
      experiment,
      table: tableInput('table'),
      previous: tableInput('previous'),
      production: tableInput('production'),
      split: flags.get('split'),
      param: cmd0 === 'tune' ? undefined : flags.get('param'),
      values,
      budget: flags.has('budget') ? Number(flags.get('budget')) : undefined,
      strategy: flags.get('strategy') as DispatchRequest['strategy'],
      analyzer: flags.get('analyzer') as DispatchRequest['analyzer'],
      field: flags.get('field'),
      metric: flags.get('metric'),
      baselinePolicy: flags.get('baseline-policy'),
      targetPolicy: flags.get('target-policy'),
      lowThreshold: flags.has('low-threshold') ? Number(flags.get('low-threshold')) : undefined,
      visual: boolFlags.has('visual') || undefined,
      frame: flags.get('frame'),
      frameMeta: flags.get('frame-meta'),
      bible: flags.get('bible'),
      contactFrames: flags.has('contact-frames')
        ? flags.get('contact-frames')!.split(',').map((s) => s.trim()).filter(Boolean)
        : undefined,
      artifactDir: flags.get('artifact-dir') ?? 'test-results/game-kit',
      strict: boolFlags.has('strict') || undefined,
      profiles: flags.get('profiles')?.split(',').map((s) => s.trim()) as DispatchRequest['profiles'],
      goals: flags.get('goals')?.split(',').map((s) => s.trim()) as DispatchRequest['goals'],
      searchBudget: flags.has('search-budget') ? Number(flags.get('search-budget')) : undefined,
    };

    return { request, daemonPort, human, outputPath, evidenceDir };
  } catch (err) {
    return {
      request: null,
      human,
      parseError: err instanceof Error ? err.message : String(err),
    };
  }
}

export function formatHumanResponse(res: ConsoleResponse): string {
  const status = res.ok ? 'OK' : `ERROR (${res.error?.code ?? 'UNKNOWN'})`;
  const lines = [`[${status}] request=${res.requestId}${res.session ? ` session=${res.session}@rev${res.revision ?? 0}` : ''}`];
  if (!res.ok && res.error) {
    lines.push(`  message: ${res.error.message}`);
    if (res.error.planStep !== undefined) lines.push(`  planStep: ${res.error.planStep}`);
    if (res.error.path) lines.push(`  path: ${res.error.path}`);
  }
  if (res.artifacts && Object.keys(res.artifacts).length > 0) {
    lines.push(`  artifacts: ${JSON.stringify(res.artifacts)}`);
  }
  if (res.data !== undefined) {
    lines.push(JSON.stringify(res.data, null, 2));
  }
  return lines.join('\n');
}

export async function runCli(
  argv: readonly string[],
  dispatcher?: GameCliDispatcher,
): Promise<{ readonly exitCode: 0 | 1 | 2 | 3; readonly stdout: string; readonly response?: ConsoleResponse }> {
  const parsed = parseCliArgs(argv);
  const localDispatcher = () => dispatcher ?? createGameCliDispatcher({
    adapters: parsed.request?.command === 'sim.table' || parsed.request?.command === 'selector-map' ? []
      : loadBuiltinGameAdapters([], parsed.help?.game ?? parsed.request?.game ?? parsed.request?.experiment?.game),
    defaultArtifactDir: 'test-results/game-kit',
    allowContentWrites: !parsed.startDaemon,
  });

  if (parsed.help) {
    const response = commandHelp(parsed.help.topic, parsed.help.game, localDispatcher);
    return { exitCode: exitCodeForResponse(response), response,
      stdout: parsed.human ? formatHumanResponse(response) : JSON.stringify(response, null, 2) };
  }
  if (parsed.startDaemon) {
    const handle = await startLocalDaemon(localDispatcher(), parsed.daemonPort ?? 0);
    const out = JSON.stringify({ protocolVersion: CONSOLE_PROTOCOL_VERSION, ok: true, daemon: { host: handle.host, port: handle.port } });
    process.stdout.write(`${out}\n`);
    await new Promise<void>(() => {
      // Keep daemon alive until process receives SIGINT/SIGTERM.
    });
    return { exitCode: 0, stdout: out };
  }

  if (parsed.playtestRequest) {
    const response = await runPlaytestCommand(parsed.playtestRequest);
    const stdout = parsed.human ? formatHumanResponse(response) : JSON.stringify(response, null, 2);
    if (parsed.outputPath) {
      writeFileSync(parsed.outputPath, `${stdout}\n`, 'utf8');
    }
    return { exitCode: exitCodeForResponse(response), stdout, response };
  }

  if (parsed.parseError || !parsed.request) {
    const errRes: ConsoleResponse = {
      protocolVersion: CONSOLE_PROTOCOL_VERSION,
      requestId: 'cli-parse',
      ok: false,
      error: { code: 'INVALID_PLAN', message: parsed.parseError ?? 'Invalid CLI arguments' },
    };
    const stdout = parsed.human ? formatHumanResponse(errRes) : JSON.stringify(errRes, null, 2);
    return { exitCode: exitCodeForResponse(errRes), stdout, response: errRes };
  }

  const req = { ...parsed.request, requestId: parsed.request.requestId ?? createUniqueRequestId() };
  let response: ConsoleResponse;
  let receipt: number | undefined;
  try {
    // Reserve a new file before committing. An existing source, preview or undo receipt must survive a typo.
    const output = req.command === 'content' && parsed.outputPath;
    const writing = req.apply !== undefined || req.approve !== undefined || req.undo !== undefined;
    if (output && writing) receipt = openSync(output, 'wx');
    response = parsed.daemonPort ? await sendDaemonRequest(parsed.daemonPort, req)
      : req.mode === 'visual' && req.cdp ? await dispatchVisual(req) : localDispatcher().dispatch(req, parsed.evidenceDir);
    // Syntax errors have no preview to save. Let the caller correct and retry with the same path.
    if (output && !writing && response.error?.code !== 'INVALID_PLAN') receipt = openSync(output, 'wx');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    response = { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId: req.requestId, ok: false,
      error: code === 'EEXIST' && req.command === 'content' && parsed.outputPath && receipt === undefined
        ? { code: 'REQUEST_CONFLICT', message: 'Output already exists. Choose a new --output path.' }
        : { code: code === 'ETIMEDOUT' ? 'TIME_LIMIT_EXCEEDED' : 'INTERNAL_ERROR', message: err instanceof Error ? err.message : String(err) } };
  }

  const compact = req.view === 'summary' || req.view === 'focus' || req.view === 'guide' || req.query !== undefined ||
    (req.command === 'content' && req.verify && !req.game && !req.view);
  const json = parsed.human && receipt === undefined ? '' : JSON.stringify(response, null, compact ? 0 : 2);
  const stdout = parsed.human ? formatHumanResponse(response) : json;
  if (receipt !== undefined) {
    try { writeFileSync(receipt, `${json}\n`, 'utf8'); } finally { closeSync(receipt); }
  } else if (parsed.outputPath && req.command !== 'content') {
    writeFileSync(parsed.outputPath, `${stdout}\n`, 'utf8');
  }
  return { exitCode: exitCodeForResponse(response), stdout, response };
}
