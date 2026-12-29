import { describe, expect, it } from 'vitest';
import { createSelectorLanguage } from '@game-kit/plugin-selector/pure';
import { generateSelector, generateWithModel } from '@game-kit/plugin-selector/generate';
import { createGameCliDispatcher, loadBuiltinGameAdapters, runCli } from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';

const domain = 'world/v1';
const field = { key: 'id', facts: { id: 'number', slope: 'number', road: 'boolean', wet: 'boolean' }, terms: {
  names: ['地块'], facts: { slope: { names: ['坡度'], unit: '度' }, road: { names: ['道路'] }, wet: { names: ['潮湿'] } },
} } as const;
const language = createSelectorLanguage({ domains: { [domain]: { tile: field } } });

describe('semantic generation', () => {
  it('honors negative terms and reports unsupported conditions instead of returning a broader selection', () => {
    const result = generateSelector(language, { intent: '找出坡度小于15度且没有道路的地块' });
    expect(result.rule.where).toEqual({ all: [{ test: ['slope', 'lt', 15] }, { not: { test: ['road', 'eq', true] } }] });
    expect(() => generateSelector(language, { intent: '找出坡度小于15度且没有建筑的地块' })).toThrow(/UNRESOLVED.*建筑/);
    expect(() => generateSelector(language, { intent: '坡度小于15米的地块' })).toThrow(/UNRESOLVED/);
    const collision = createSelectorLanguage({ domains: { a: { tile: field }, b: { terrain: field } } });
    expect(() => generateSelector(collision, { intent: '潮湿的地块' })).toThrow(/AMBIGUOUS/);
    expect(generateSelector(collision, { intent: '潮湿的地块', domain: 'b' }).rule.kind).toBe('terrain');
  });

  it('prevents a model from silently choosing between matching domains', async () => {
    const project = createSelectorLanguage({ domains: { a: { tile: field }, b: { terrain: field } } });
    await expect(generateWithModel(project, { intent: '潮湿的地块' }, async () => ({ domain: 'a', expression: 'select tile where wet' })))
      .rejects.toThrow(/AMBIGUOUS.*a.*b/);
  });

  it('rebuilds a mistyped scoped fact using the goal and preserves the precise analyzer diagnostic', () => {
    const candidate = 'select tile where slop < 15';
    const result = generateSelector(language, { intent: '坡度低于15度的地块', candidate });
    expect(result).toMatchObject({ expression: 'select tile where slope < 15', verification: 'vocabulary',
      revisions: [{ candidate, diagnostic: { code: 'UNSUPPORTED', path: '$.where.test[0]', span: { column: 19 } } }] });
  });

  it('feeds a type diagnostic back to a model and distinguishes open prose from vocabulary matches', async () => {
    const result = await generateWithModel(language, { intent: 'Avoid roads, stay below 15 degrees.' }, async prompt => {
      const previous = prompt.revisions.at(-1);
      if (!previous) return { domain, expression: 'select tile where road == 0 and slope < 15' };
      expect(previous.diagnostic).toMatchObject({ code: 'INVALID', expected: 'tile.road expects boolean' });
      return { domain, expression: 'select tile where not road and slope < 15' };
    });
    expect(result).toMatchObject({ verification: 'schema-only', rule: { where: { all: [
      { not: { test: ['road', 'eq', true] } }, { test: ['slope', 'lt', 15] },
    ] } } });
  });

  it('limits retries and refuses to lose a number, invent an enum, or choose an unauthorized domain', async () => {
    let calls = 0;
    await expect(generateWithModel(language, { intent: 'below 8 degrees' }, async () => {
      calls++;
      return { domain, expression: 'select tile where slope < 80' };
    })).rejects.toThrow(/INTENT_MISMATCH/);
    expect(calls).toBe(3);
    await expect(generateWithModel(language, { intent: 'below 8 degrees' }, async () => ({ unsupported: 'No elevation' }))).rejects.toThrow(/No elevation/);
    const project = createSelectorLanguage({ domains: { a: { tile: field }, b: { tile: field } } });
    await expect(generateWithModel(project, { intent: 'wet areas', domain: 'b' }, async () => ({ domain: 'a', expression: 'select tile where wet' })))
      .rejects.toThrow(/UNSUPPORTED.*domain/);
    const catalog = createSelectorLanguage({ domains: { bag: { item: { facts: { kind: 'string' }, terms: { facts: { kind: { values: { key: ['钥匙'] } } } } } } } });
    expect(() => generateSelector(catalog, { intent: 'find swords', candidate: 'select item where kind == "sword"' })).toThrow(/UNSUPPORTED.*key/);
    const query = catalog.compile('bag', 'select item where kind != "key"');
    expect(() => query.select({ domain: 'bag', id: 1, rows: { item: ['typo'] }, fact: row => row })).toThrow(/DATA.*key/);
  });

  it('discovers the active project through MCP and previews the identical CLI rule without persisting a session', async () => {
    const game = 'rail-breach';
    const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters([], game) });
    const mcp = createGameMcpServer(cli);
    const call = (args: object) => mcp.handleRequest({ jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: { name: 'game_selector', arguments: { game, ...args } } }).result;
    expect(call({})).toMatchObject({ structuredContent: { data: { domains: { 'rail-breach/v1': {
      enemy: { relations: { targets: 'cell' }, terms: { facts: { distance: { unit: '格', derived: '与玩家的曼哈顿距离' } } } },
    } } } } });
    const intent = '找出距离玩家3格内最近的两个敌人';
    const result = await runCli(['selector', '--game', game, '--intent', intent, '--scenario', 'standard', '--request-id', 'goal'], cli);
    expect(result.response).toMatchObject({ ok: true, data: {
      expression: 'select enemy where distance <= 3 order by distance asc limit 2', selection: { yes: [0, 1] },
    } });
    const direct = await runCli(['selector', '--game', game, '--intent', intent, '--request-id', 'goal'], cli);
    expect(call({ intent, requestId: 'goal' })).toMatchObject({ structuredContent: direct.response });
    expect(call({ intent: '瞄准玩家所在格的敌人', scenario: 'standard' })).toMatchObject({ structuredContent: {
      ok: true, data: { expression: 'select enemy where some targets(player)', selection: { yes: [0] } },
    } });
    expect(call({ intent: '有翅膀的敌人' })).toMatchObject({ isError: true, structuredContent: { error: { details: { code: 'UNRESOLVED' } } } });
    expect(cli.manager.listSessions().data).toEqual([]);
  });
});
