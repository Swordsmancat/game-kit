import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createGameCliDispatcher, runCli } from '@game-kit/game-cli';
import { runAuditCommand } from '@game-kit/game-cli/audit';
import { createGameMcpServer } from '@game-kit/game-mcp';
import type { AuditProfile, GameAdapter } from '@game-kit/plugin-dev-console/pure';

const game = 'tap';
const request = { command: 'audit', requestId: 'audit-tap', game, searchBudget: 0 } as const;
const tap = { kind: 'tap' };
const adapter: GameAdapter<number> = {
  id: game, title: 'Tap', gameVersion: '1', contentVersion: '1', modes: ['headless'], defaultScenario: 'start',
  scenarios: [{ id: 'start', description: 'Tap once', origin: 'gameplay', defaultSeed: 1, createInitialState: () => 0 }],
  actions: [{ ...tap, description: 'Tap', example: tap }], parameters: { version: '1', parameters: [] },
  policies: [{ id: 'always', description: 'Always tap', decideAction: () => tap }],
  metrics: [{ id: 'score', description: 'Taps', extract: state => state }],
  summarizeState: score => ({ score }), extractCheckpoint: state => state,
  applyAction: state => ({ state: state + 1, events: [] }), isTerminal: state => state === 1,
  listAvailableActions: () => ({ availableActions: [{ ...tap, action: tap }], blockedActions: [] }),
  resampleHidden: state => state, isWin: state => state === 1,
  detectAnomaly: state => state > 1 ? 'too many taps' : null,
  validateContent: () => ({ id: 'setup', status: 'pass', summary: 'Tap enabled' }),
};
const experiment = { game, seeds: [1, 2], metrics: ['score'], policies: ['always'] };

function dispatchFor(overrides: Partial<GameAdapter<number>> = {}) {
  const cli = createGameCliDispatcher({ adapters: [] });
  cli.manager.registerAdapter({ ...adapter, ...overrides });
  return cli;
}

const gap = (id: string) => expect.objectContaining({ id, next: expect.stringMatching(/\S/) });

function mcpAudit(args: unknown) {
  return { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'game_validate', arguments: args } } as const;
}

describe('Audit profiles', () => {
  it.each([false, true])('keeps every raw result and verdict with strict=%s for a single action', strict => {
    const cli = dispatchFor();
    const plain = cli.dispatch({ ...request, strict });
    const scoped = cli.dispatch({ ...request, strict, profiles: ['single-button'] });
    const { diagnosis, ...raw } = scoped.data as Record<string, unknown>;
    expect({ ...scoped, data: raw }).toEqual(plain);
    expect(scoped.ok).toBe(!strict);
    expect(raw.gateStatuses).toMatchObject({ actionEntropy: 'warn' });
    if (strict) expect(raw.strict).toMatchObject({ failingGates: expect.arrayContaining(['actionEntropy']) });
    expect(diagnosis).toMatchObject({
      risks: [], notApplicable: expect.arrayContaining(['actionEntropy', 'dominantOption', 'synergyLift']),
      uncovered: [gap('inputTiming')], measured: [],
    });
  });

  it.each([
    ['action', 'inputTiming'], ['physics', 'collisionControl'], ['rhythm', 'beatSync'], ['management', 'cashFlow'],
    ['puzzle', 'solvability'], ['deckbuilding', 'buildImpact'], ['auto-battler', 'battleReadability'],
    ['narrative', 'choiceConsequences'], ['sandbox', 'expression'],
  ] as const)('asks for independent %s evidence despite a completed simulation', (profile, id) => {
    const res = dispatchFor().dispatch({ ...request, profiles: [profile] });
    expect(res.data).toMatchObject({ diagnosis: { uncovered: expect.arrayContaining([gap(id)]) } });
  });

  it('selects the union before running, writes it to the report and keeps MCP consistent', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'scoped-audit-'));
    try {
      const cli = dispatchFor();
      const result = await runCli(['audit', '--game', game, '--profiles', 'single-button, rhythm', '--goals=challenge,actionEntropy',
        '--artifact-dir', dir, '--request-id', 'scope', '--search-budget', '0'], cli);
      expect(result.exitCode).toBe(0);
      const report = JSON.parse(readFileSync(result.response!.artifacts!.auditReport!, 'utf8'));
      expect(report.diagnosis).toMatchObject({
        profiles: ['single-button', 'rhythm'], goals: ['inputTiming', 'beatSync', 'challenge', 'actionEntropy'],
        risks: expect.arrayContaining([{ id: 'challenge', status: 'warn' }, { id: 'actionEntropy', status: 'warn' }]),
        uncovered: [gap('inputTiming'), gap('beatSync')],
      });
      const rpc = createGameMcpServer(cli).handleRequest(mcpAudit({
        kind: 'audit', experiment, profiles: ['single-button', 'rhythm'], goals: ['challenge', 'actionEntropy'], searchBudget: 0,
      }));
      expect(rpc.result).toMatchObject({ isError: false, structuredContent: { data: { diagnosis: report.diagnosis } } });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('freezes the selection before diagnostics and keeps interrupted runs out of terminal comparisons', () => {
    const profiles: AuditProfile[] = ['puzzle'];
    const cli = dispatchFor({ validateContent: () => {
      profiles[0] = 'narrative';
      return { id: 'content', status: 'pass', summary: 'Ready' };
    } });
    const selected = cli.dispatch({ command: 'audit', game, profiles });
    expect(selected.data).toMatchObject({ diagnosis: { profiles: ['puzzle'], measured: ['expertPlay'], uncovered: [gap('solvability')] } });

    const interrupted = dispatchFor({ isTerminal: () => false, classifyArchetype: () => 'tap' }).dispatch({
      ...request, profiles: ['sandbox'], experiment: { ...experiment, maxStepsPerRun: 1, archetypeEnvelopes: {
        tap: { tier: 'baseline', targetFormedWinRate: [0, 1], maxGlobalExpectedWinRate: 1 },
      } },
    });
    expect(interrupted.data).toMatchObject({ diagnosis: {
      measured: [], uncovered: expect.arrayContaining([gap('simulation.always'), gap('archetypeEnvelopes')]),
    } });
  });

  it('never promotes a fallback score, absent pacing fields or a random player to evidence', () => {
    const res = dispatchFor({ isWin: undefined, extractPacing: () => ({ pressure: null, output: 1 }) })
      .dispatch({ command: 'audit', game, goals: ['challenge', 'agency', 'expertPlay', 'synergy', 'droughtTail', 'pacingCurve'] });
    expect(res.data).toMatchObject({
      gateStatuses: { expertPlay: 'pass', synergy: 'warn' },
      diagnosis: { measured: [], risks: [], uncovered: ['challenge', 'agency', 'expertPlay', 'synergy', 'droughtTail', 'pacingCurve'].map(gap) },
    });
    const auto = dispatchFor({ policies: [] }).dispatch({ command: 'audit', game, goals: ['challenge', 'expertPlay'] });
    expect(auto.data).toMatchObject({ gateStatuses: { expertPlay: 'pass' }, diagnosis: {
      measured: [], risks: [], uncovered: [gap('simulation'), gap('challenge'), gap('expertPlay')],
    } });
  });

  it.each([true, false])('runs an explicitly requested visual check with or without scope (simulation=%s)', simulation => {
    const cli = dispatchFor(simulation ? {} : { policies: [], metrics: [] });
    for (const profiles of [undefined, ['action'] as const]) {
      expect(cli.dispatch({ ...request, profiles, frame: 'missing-frame.png' })).toMatchObject({
        ok: false, data: { gateStatuses: { visual: 'fail' } },
      });
      const result = cli.dispatch({ ...request, profiles, contactFrames: ['missing-a.png', 'missing-b.png'] });
      expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' }, data: { gateStatuses: { visual: 'fail' } } });
    }
  });

  it('distinguishes an unmeasured adapter probe from a disabled check', () => {
    const result = dispatchFor({ policies: [], metrics: [], runExperienceProbe: () => ({ feedbackPacing: { runs: [] } }) }).dispatch(request);
    expect(result.data).toMatchObject({ experienceDiagnostics: { coverage: {
      executed: ['feedbackPacing'], uncovered: ['feedbackPacing'], disabled: expect.arrayContaining(['signatureMoments']),
    } } });
  });

  it('keeps requested checks and missing validation visible without simulation', () => {
    const cli = dispatchFor({ policies: [], metrics: [], isWin: undefined,
      validateContent: () => ({ id: 'assets', status: 'uncovered', summary: 'Supply final assets' }),
    });
    const res = cli.dispatch({ ...request, profiles: ['sandbox'], strict: true, visual: true, field: 'energy' });
    expect(res.ok).toBe(false);
    expect(res.data).toMatchObject({ gates: null, diagnosis: {
      measured: [], risks: [], uncovered: expect.arrayContaining(['simulation', 'visual', 'validation.assets', 'expression', 'closure', 'tension'].map(gap)),
    } });
    const failed = cli.dispatch({ ...request, profiles: ['narrative'], contactFrames: ['missing-a.png', 'missing-b.png'] });
    expect(failed).toMatchObject({ ok: false, data: { diagnosis: { risks: [{ id: 'visual', status: 'fail' }] } } });
  });

  it('preserves hard failures for a non-competitive profile and keeps unmeasured constraints open', () => {
    const cli = dispatchFor({
      validateContent: () => ({ id: 'assets', status: 'fail', summary: 'Missing assets' }),
      detectAnomaly: state => state > 0 ? 'broken' : null,
    });
    const res = cli.dispatch({ ...request, profiles: ['narrative'], experiment: {
      ...experiment, constraints: [{ metric: 'score', op: 'gte', value: 3 }],
    } });
    expect(res).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' }, data: {
      gateStatuses: { validation: 'fail', invalidStates: 'fail', constraints: 'fail' },
      diagnosis: {
        risks: expect.arrayContaining(['validation', 'invalidStates', 'constraints'].map(id => ({ id, status: 'fail' }))),
        uncovered: expect.arrayContaining([gap('constraints.score')]),
      },
    } });
    const constraint = dispatchFor().dispatch({ ...request, profiles: ['sandbox'], experiment: {
      ...experiment, constraints: [{ metric: 'score', op: 'gte', value: 3 }],
    } });
    expect(constraint).toMatchObject({ ok: false, data: { diagnosis: { risks: [{ id: 'constraints', status: 'fail' }] } } });
  });

  it('rejects invalid scopes at every entry before calling the game', async () => {
    const cli = dispatchFor({ validateContent: () => { throw new Error('unexpected validation'); } });
    const mcp = createGameMcpServer(cli);
    for (const selection of [{ profiles: [] }, { profiles: Array(1) }, { profiles: ['action', 'unknown'] }, { profiles: 'action' },
      { goals: [false] }, { goals: ['challenge', 'challenge'] }, { goals: ['__proto__'] }]) {
      expect(cli.dispatch({ ...request, ...selection } as never).error?.code).toBe('INVALID_PLAN');
      expect(mcp.handleRequest(mcpAudit({ kind: 'audit', game, ...selection })).error?.code).toBe(-32602);
    }
    expect(runAuditCommand(cli.manager, { game, profiles: ['bad' as AuditProfile] }, 'bad').error?.code).toBe('INVALID_PLAN');
    for (const args of [['audit', '--profiles', 'action,'], ['audit', '--goals'], ['audit', '--profiles=bad', '--profiles=action'],
      ['validate', '--profiles', 'action']]) {
      expect((await runCli([...args, '--game', game], cli)).exitCode).toBe(2);
    }
  });

  it('propagates execution errors even for a purely expressive goal', async () => {
    const cli = dispatchFor({ applyAction: () => { throw new Error('bad transition'); } });
    const res = await runCli(['audit', '--game', game, '--goals', 'expression'], cli);
    expect(res).toMatchObject({ exitCode: 3, response: { ok: false, error: { code: 'INTERNAL_ERROR', message: 'bad transition' } } });
  });
});
