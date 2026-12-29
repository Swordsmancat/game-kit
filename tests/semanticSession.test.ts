import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters, runCli, startLocalDaemon } from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import { createSessionManager, inspectGameAdapter, type GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { createSelectorLanguage } from '@game-kit/plugin-selector/pure';

const game = 'rail-breach';
const session = 'rail';
const pull = '预览把距离玩家最近的一个敌人拉近';
const first = { kind: 'pull', enemyId: 1 };
const adapters = loadBuiltinGameAdapters([], game);

function start(scenario = 'climax') {
  const cli = createGameCliDispatcher({ adapters });
  const result = cli.manager.startSession({ game, session, scenario });
  if (!result.ok) throw new Error(result.error!.message);
  return cli.manager;
}

describe('live semantic actions', () => {
  it('discovers only declared actions and lets MCP commit the exact scoped CLI preview once', async () => {
    const cli = createGameCliDispatcher({ adapters });
    const manager = cli.manager;
    const actions = inspectGameAdapter(manager, game).data!.actions;
    expect(actions.find(a => a.kind === 'pull')?.semantic?.target).toEqual({ domain: 'rail-breach/v1', kind: 'enemy', parameter: 'enemyId' });
    expect(actions.find(a => a.kind === 'restart')).not.toHaveProperty('semantic');
    const mcp = createGameMcpServer(cli);
    const call = (name: string, args: object) => mcp.handleRequest({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { session, ...args } } });
    call('game_session', { op: 'start', game, scenario: 'climax' });
    const before = manager.recordRepro(session);
    const scope = manager.selectInSession({ session, intent: '距离玩家最近的一个敌人' }).data!.context;
    const result = await runCli(['semantic', 'preview', '--session', session, '--intent', '把其中拉近', '--context', JSON.stringify(scope)], cli);
    expect(result.response).toMatchObject({ ok: true, revision: 0, data: { preview: {
      plan: { steps: [{ action: first }] }, steps: [{ targetIds: [1], effects: [{ legal: true, deltas: expect.arrayContaining([
        { targetId: 'player', field: 'magnetCharge', before: 2, after: 0 }, { targetId: '1', field: 'x', before: 2, after: 1 },
      ]) }] }],
    } } });
    expect(manager.recordRepro(session).data).toEqual(before.data);
    expect(manager.queryEvents({ session }).data).toEqual([]);
    const approve = JSON.parse(result.stdout).data.preview;
    expect(call('game_semantic_preview', { intent: pull, approve }).error?.code).toBe(-32602);
    const write = { approve, expectedRevision: 0, requestId: 'commit', includeRepro: true };
    const committed = call('game_semantic_apply', write);
    expect(committed.result).toMatchObject({ isError: false, structuredContent: { revision: 1,
      data: { actionsExecuted: 1, repro: { steps: [{ input: first }] } } } });
    expect(call('game_semantic_apply', write)).toEqual(committed);
    expect(manager.applySemantic({ session, ...write, includeRepro: false }).error?.code).toBe('REQUEST_CONFLICT');
    expect(manager.applySemantic({ session, approve }).error?.code).toBe('STALE_REVISION');
    expect(manager.previewSemantic({ session, intent: pull, context: scope }).error?.code).toBe('STALE_REVISION');
    expect(manager.queryState({ session, full: true })).toMatchObject({ revision: 1, data: { magnetCharge: 0, turn: 3 } });
  });

  it('keeps blocked targets and reselects on the projected board only when requested', () => {
    const manager = start();
    const previous = manager.recordRepro(session).data;
    expect(manager.previewSemantic({ session, intent: '先结束回合，然后把距离玩家最近的敌人拉过来' })).toMatchObject({
      ok: false, revision: 0, error: { code: 'INVALID_ACTION', planStep: 2, message: expect.stringContaining('占用'), details: { action: first, targetIds: [1] } },
    });
    expect(manager.recordRepro(session).data).toEqual(previous);
    const preview = manager.previewSemantic({ session, intent: '先结束回合，然后拉近可拉取的敌人中最近的一个' });
    expect(preview.data?.preview.plan.steps).toEqual([{ action: { kind: 'end_turn' } }, { action: { kind: 'pull', enemyId: 3 } }]);
    expect(manager.applySemantic({ session, approve: preview.data!.preview })).toMatchObject({ ok: true, revision: 2 });
    expect(manager.selectInSession({ session, intent: '可拉取的敌人' })).toMatchObject({ revision: 2, data: { selection: { yes: [] } } });
    expect(manager.selectInSession({ session, intent: '敌人', expectedRevision: 1 }).error?.code).toBe('STALE_REVISION');
    expect(manager.selectInSession({ session, game: 'another', intent: '敌人' }).error?.code).toBe('INVALID_PLAN');
  });

  it('refuses edited approvals, cross-session copies and a reopened session with the same name and revision', () => {
    const manager = start();
    const approve = manager.previewSemantic({ session, intent: pull }).data!.preview;
    manager.startSession({ session: 'other', game, scenario: 'climax' });
    expect(manager.applySemantic({ session: 'other', approve }).ok).toBe(false);
    expect(manager.applySemantic({ session: 'other', approve: { ...approve, session: 'other' } }).ok).toBe(false);
    expect(manager.applySemantic({ session, approve: { ...approve, steps: [] } }).ok).toBe(false);
    expect(manager.applySemantic({ session, approve: { ...approve, plan: { steps: [{ action: { kind: 'restart' } }] } } }).ok).toBe(false);
    expect(manager.recordRepro(session).data?.steps).toEqual([]);
    const context = manager.selectInSession({ session, intent: '敌人' }).data!.context;
    manager.stopSession(session);
    manager.startSession({ session, game, scenario: 'climax' });
    expect(manager.applySemantic({ session, approve }).ok).toBe(false);
    expect(manager.selectInSession({ session, intent: '其中最近的一个', context }).error?.code).toBe('STALE_REVISION');
  });

  it('requires a fresh preview if project legality or effects change at the same revision', () => {
    const rail = adapters[0]!;
    let cost = 2;
    const manager = createSessionManager();
    manager.registerAdapter({ ...rail, previewAction(state, action, params) {
      const effect = rail.previewAction!(state, action, params)!;
      return { ...effect, legal: cost <= 2, deltas: effect.deltas.map(delta => delta.field === 'magnetCharge'
        ? { ...delta, after: delta.before - cost } : delta) };
    } });
    manager.startSession({ game, session, scenario: 'climax' });
    const approve = manager.previewSemantic({ session, intent: pull }).data!.preview;
    cost = 1;
    expect(manager.applySemantic({ session, approve }).error?.code).toBe('STALE_REVISION');
    cost = 3;
    expect(manager.applySemantic({ session, approve }).error?.code).toBe('INVALID_ACTION');
    expect(manager.recordRepro(session).data?.steps).toEqual([]);
  });

  it('skips false conditions and dependent steps, never issuing a writable empty plan', () => {
    const manager = start('standard');
    const steps = [
      { id: 'pull', when: { exists: '可拉取的敌人' }, intent: pull },
      { id: 'wait', after: ['pull'], intent: '结束回合' },
    ];
    const empty = manager.previewSemantic({ session, program: { version: 1, steps } });
    expect(empty.data?.preview).toMatchObject({ steps: [{ reason: 'condition', conditionMatches: 0 }, { reason: 'dependency' }], plan: { steps: [] } });
    expect(manager.applySemantic({ session, approve: empty.data!.preview }).ok).toBe(false);
    const conditional = manager.previewSemantic({ session, program: { version: 1, steps: [
      ...steps, { when: { exists: '可拉取的敌人', not: true }, intent: '移动到(1,4)' },
    ] } });
    expect(conditional.data?.preview.plan.steps).toEqual([{ action: { kind: 'reposition', x: 1, y: 4 } }]);
    expect(manager.previewSemantic({ session, intent: '重开局' }).ok).toBe(false);
    expect(manager.previewSemantic({ session, intent: pull }).error?.message).toContain('磁能不足');
  });

  it('executes a saved, parameterized sequence over the local daemon and replays its ordinary inputs', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'semantic-'));
    const cli = createGameCliDispatcher({ adapters, defaultArtifactDir: directory });
    const daemon = await startLocalDaemon(cli);
    onTestFinished(async () => { await daemon.close(); rmSync(directory, { recursive: true, force: true }); });
    const file = join(directory, 'combo.json');
    const run = async (...args: string[]) => (await runCli([...args, '--port', String(daemon.port), '--session', session])).response;
    await run('session', 'start', '--game', game, '--scenario', 'standard');
    const args = ['--args', '{"direction":"right"}'];
    const preview = await run('semantic', 'preview', '--program', 'packages/plugin-selector/examples/rail-combo.json', ...args, '--output', file);
    const inputs = [{ kind: 'ram', dir: 'right' }, { kind: 'pull', enemyId: 3 }];
    expect(preview).toMatchObject({ ok: true, revision: 0, data: {
      program: { steps: [{ intent: '向${direction}撞击' }, { after: ['ram'] }] }, preview: { plan: { steps: inputs.map(action => ({ action })) } },
    } });
    const committed = await run('semantic', 'apply', '--approve', file, '--include-repro');
    expect(committed).toMatchObject({ ok: true, revision: 2, data: { actionsExecuted: 2 } });
    const record = cli.manager.recordRepro(session).data!;
    expect(JSON.parse(readFileSync(committed!.artifacts!.repro!, 'utf8'))).toEqual(record);
    expect(record.steps.map(step => step.input)).toEqual(inputs);
    expect(cli.manager.replayRecord({ game, record })).toMatchObject({ ok: true, data: { verifiedCheckpoints: true,
      finalState: cli.manager.queryState({ session, full: true }).data } });
    await run('session', 'reset');
    expect(await run('semantic', 'preview', '--program', file, ...args)).toMatchObject({ ok: true, revision: 3 });
    expect(await run('semantic', 'apply', '--approve', file)).toMatchObject({ ok: false, error: { code: 'STALE_REVISION' } });
    expect(await run('semantic', 'preview', '--program', file, '--args', '{"direction":"restart"}')).toMatchObject({ ok: false });
    expect(await run('selector', '--intent', '可拉取的敌人')).toMatchObject({ revision: 3, data: { selection: { yes: [] } } });
  });
});

type Weapon = { id: string; rare: boolean; attack: number };
type Adjust = { kind: 'adjust'; weaponId: string; value: number };

function equipment() {
  const selectors = createSelectorLanguage({ domains: { gear: { weapon: {
    key: 'id', facts: { id: 'string', rare: 'boolean', attack: 'number' }, terms: { names: ['武器'], facts: { rare: { names: ['稀有'] } } },
  } } } });
  const adapter: GameAdapter<Weapon[], Adjust> = {
    id: 'gear', title: '装备', gameVersion: '1', contentVersion: '1', modes: ['headless'], defaultScenario: 'shop',
    scenarios: [{ id: 'shop', description: '库存', defaultSeed: 1, origin: 'synthetic', createInitialState: () => [
      { id: 'axe', attack: 100, rare: true }, { id: 'bow', attack: 60, rare: false }, { id: 'sword', attack: 80, rare: true },
    ] }],
    selectors, selectorView: (state, domain, id) => ({ domain, id, rows: { weapon: state }, fact: (row, name) => (row as Weapon)[name as keyof Weapon] }),
    parameters: { version: '1', parameters: [] }, policies: [], metrics: [],
    actions: [{ kind: 'adjust', description: '调整攻击力', example: { kind: 'adjust', weaponId: 'axe', value: 110 },
      semantic: { aliases: ['调整攻击力'], patterns: ['把{target}的攻击力{value}', '将{target}的攻击力{value}'],
        target: { kind: 'weapon', domain: 'gear', parameter: 'weaponId', maxTargets: 8 },
        parameters: { value: { type: 'number', relativeTo: 'attack', integer: true, min: 0 } } },
      validate: a => Number(a.value) > 150 ? '装备上限 150' : null }],
    isLegalAction: (state, action) => state.some(w => w.id === action.weaponId && w.rare),
    applyAction: (state, action) => ({ state: state.map(w => w.id === action.weaponId ? { ...w, attack: action.value } : w),
      events: [{ weaponId: action.weaponId, value: action.value }] }),
    summarizeState: weapons => ({ weapons }), extractCheckpoint: weapons => weapons.map(w => w.attack),
  };
  const manager = createSessionManager();
  manager.registerAdapter(adapter);
  manager.startSession({ session, game: 'gear' });
  return manager;
}

describe('parameterized batch targeting', () => {
  it('recomputes each adjustment from the previous step and rebinds a saved instruction after commit', () => {
    const manager = equipment();
    const program = { version: 1, parameters: { rate: { type: 'number', min: 1, max: 100 } }, steps: [
      { intent: '把所有稀有武器的攻击力提高 ${rate}%' }, { intent: '将所有稀有武器的攻击力减少一半' },
      { intent: '把所有稀有武器的攻击力设置上限50' }, { intent: '把所有稀有武器的攻击力+2' },
    ] };
    const data = manager.previewSemantic({ session, program, args: { rate: 10 } }).data!;
    expect(data.preview.plan.steps).toEqual([110, 88, 55, 44, 50, 44, 52, 46].map((value, i) => ({ action: {
      kind: 'adjust', weaponId: i % 2 ? 'sword' : 'axe', value,
    } })));
    expect(manager.applySemantic({ session, approve: data.preview })).toMatchObject({ ok: true, revision: 8 });
    expect(manager.queryState({ session, full: true }).data).toEqual([
      { id: 'axe', attack: 52, rare: true }, { id: 'bow', attack: 60, rare: false }, { id: 'sword', attack: 46, rare: true },
    ]);
    expect(manager.previewSemantic({ session, program: data.program, args: { rate: 100 } }).data?.preview.plan.steps.slice(0, 2)).toEqual([
      { action: { kind: 'adjust', weaponId: 'axe', value: 104 } }, { action: { kind: 'adjust', weaponId: 'sword', value: 92 } },
    ]);
  });

  it('discards a partially projected batch when game permissions or schema exclude a target', () => {
    const manager = equipment();
    expect(manager.previewSemantic({ session, intent: '把所有武器的攻击力减半' })).toMatchObject({ ok: false, revision: 0,
      error: { code: 'INVALID_ACTION', actionIndex: 1, details: { action: { weaponId: 'bow' } } } });
    expect(manager.previewSemantic({ session, intent: '把所有稀有武器的攻击力提高100%' })).toMatchObject({ ok: false, revision: 0,
      error: { code: 'INVALID_ACTION', message: '装备上限 150' } });
    expect(manager.recordRepro(session).data?.steps).toEqual([]);
    expect(manager.queryState({ session, full: true }).data).toMatchObject([{ attack: 100 }, { attack: 60 }, { attack: 80 }]);
  });
});
