import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createGameCliDispatcher, runCli } from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import { studyGrowthTable, type GrowthTableSpec, type ProductionPlan } from '@game-kit/sim-tools';

const path = (name: string) => `.agents/skills/game-design/examples/harbor-${name}.json`;
const spec = (name: string) => JSON.parse(readFileSync(path(name), 'utf8'));
const table: GrowthTableSpec = spec('v2');
const previous: GrowthTableSpec = spec('v1');
const production: ProductionPlan = spec('plan');

describe('same prices, different reinvestment paths', () => {
  it('propagates a single capacity change through reset and backlog drainage to the last tier', async () => {
    const dispatcher = createGameCliDispatcher({ adapters: [] });
    const cli = await runCli(['sim', 'table', '--table', path('v2'), '--previous', path('v1'), '--production', path('plan')], dispatcher);
    const rpc = createGameMcpServer(dispatcher).handleRequest({ jsonrpc: '2.0', method: 'tools/call', id: 1,
      params: { name: 'game_table', arguments: { table, previous, production } } });
    expect(cli.response).toMatchObject({ ok: true, data: {
      diff: { changedCells: [{ column: 'haulPerSec', level: 1, before: 1, after: 2 }] },
      previousForecast: { firstClearSec: 102, firstThroughputChangeSec: 18, remainingLevels: 0 },
      forecast: { firstClearSec: 92, firstThroughputChangeSec: 6, remainingLevels: 0 },
      impact: { firstClearDeltaSec: -10, spentDelta: 0, timing: expect.arrayContaining([
        { resets: 0, level: 2, beforeSec: 18, afterSec: 12 }, { resets: 1, level: 6, beforeSec: 102, afterSec: 92 },
      ]) },
    } });
    expect(rpc.result).toMatchObject({ structuredContent: { ok: true, data: cli.response!.data } });
  });

  it('separates no reset from a reset and does not count replayed upgrades as new content', () => {
    const noReset = studyGrowthTable(table, previous, { ...production, prestige: undefined });
    expect(noReset.impact).toMatchObject({ firstClearDeltaSec: -6, spentDelta: 0 });
    // At tier 3 the extra 12 units already waiting allow 4/s for 12 seconds despite a 3/s haul limit.
    expect(noReset.forecast?.events[2]?.after).toMatchObject({ timeSec: 24, processQueue: 12, throughputPerSec: 3, nextOutput: 4 });
    expect(noReset.forecast?.firstClearSec).toBe(84);
    const compareReset = (atLevel: number) => studyGrowthTable(table, undefined, {
      ...production, prestige: { ...production.prestige!, atLevel },
    }).forecast!;
    expect(compareReset(3).firstClearSec).toBe(80);
    expect(compareReset(5)).toMatchObject({ firstClearSec: null, remainingLevels: 1 });
    const replay = studyGrowthTable(table, undefined, { ...production, horizonSec: 36 });
    expect(replay.forecast).toMatchObject({ terminal: { level: 0, resets: 1 }, remainingLevels: 2 });
  });

  it('keeps a tier reached in only one version distinct from an instantaneous purchase', () => {
    const cutoff = { ...production, horizonSec: 92 };
    const result = studyGrowthTable(table, previous, cutoff);
    expect(result.previousForecast).toMatchObject({ firstClearSec: null, remainingLevels: 1 });
    expect(result.impact).toMatchObject({ firstClearDeltaSec: null, spentDelta: 384 });
    expect(result.impact!.timing).toContainEqual({ resets: 1, level: 6, beforeSec: null, afterSec: 92 });
    const reversed = studyGrowthTable(previous, table, cutoff);
    expect(reversed.impact!.timing).toContainEqual({ resets: 1, level: 6, beforeSec: 92, afterSec: null });
  });

  it('keeps units explicit and refuses to forecast a changed currency or a typo', () => {
    const altered = { ...table, columns: { ...table.columns, cost: { ...table.columns.cost!, unit: 'diamonds' } } };
    expect(studyGrowthTable(altered, table).diff?.unitChanges).toEqual([{ column: 'cost', before: 'coin', after: 'diamonds' }]);
    const dispatcher = createGameCliDispatcher({ adapters: [] });
    for (const request of [{ table, previous: altered, production }, { table, production: { ...production, prise: 3 } },
      { table: { ...table, levles: 5 } }]) {
      expect(dispatcher.dispatch({ command: 'sim.table', ...request })).toMatchObject({ ok: false, error: { code: 'INVALID_PLAN' } });
    }
  });
});
