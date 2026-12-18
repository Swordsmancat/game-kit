import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createGameCliDispatcher, loadBuiltinGameAdapters } from '@game-kit/game-cli';
import { createGameMcpServer } from '@game-kit/game-mcp';
import { runAdaptiveSearch } from '@game-kit/sim-tools';

const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('P1 adaptive search, unified audit, whitebox variant filtering & VLM rubric pack', () => {
  it('converges toward the optimum in a multi-dimensional search space via runAdaptiveSearch', () => {
    const values = Array.from({ length: 11 }, (_, i) => i);
    const report = runAdaptiveSearch<number, number>({
      gameVersion: '1',
      contentVersion: '1',
      seeds: [1, 2],
      maxStepsPerRun: 1,
      policies: [{ id: 'p', decideAction: () => 0 }],
      createInitialState: (_seed, overrides) => {
        const x = Number(overrides.x ?? 0);
        const y = Number(overrides.y ?? 0);
        const z = Number(overrides.z ?? 0);
        // Peak at (7, 3, 8) -> score 100
        return 100 - (Math.abs(x - 7) + Math.abs(y - 3) + Math.abs(z - 8)) * 5;
      },
      applyAction: (s) => s,
      isTerminal: () => true,
      metrics: [{ id: 'score', higherIsBetter: true, extract: (s) => s }],
      constraints: [{ metric: 'score', op: 'gte', value: 75 }],
      space: [
        { param: 'x', values },
        { param: 'y', values },
        { param: 'z', values },
      ],
      objectives: [{ metric: 'score', direction: 'max' }],
      budget: 20,
      searchSeed: 99,
    });
    expect(report.evaluatedCount).toBe(20);
    expect(report.feasibleCount).toBeGreaterThan(0);
    expect(report.paretoFront.length).toBeGreaterThan(0);
    expect(report.infeasibilityDiagnosis).toBeNull();
    const bestMean = report.paretoFront[0]!.overallMetrics.score!.stats.mean!;
    expect(bestMean).toBeGreaterThanOrEqual(75);
  });

  it('runs sim.search --strategy adaptive and unified audit with whitebox variant filtering via CLI and MCP', () => {
    const cli = createGameCliDispatcher({ adapters: loadBuiltinGameAdapters() });
    const mcp = createGameMcpServer(cli);

    const searchRes = cli.dispatch({
      command: 'sim.search',
      strategy: 'adaptive',
      budget: 6,
      experiment: {
        game: 'p1-2d-outpost',
        policies: ['merchant-first', 'engineer-first'],
        seeds: [101, 202],
        metrics: ['finalScore', 'finalGold'],
        space: [
          { param: 'shop.relic-compass.cost', values: [10, 12, 15, 18] },
          { param: 'opening.merchant.bonusGold', values: [10, 15, 20, 25] },
        ],
        objectives: [{ metric: 'finalScore', direction: 'max' }],
      },
    });
    expect(searchRes.ok).toBe(true);
    expect(searchRes.data).toMatchObject({ evaluatedCount: 6 });

    const auditRes = cli.dispatch({
      command: 'audit',
      game: 'p1-2d-outpost',
      metric: 'finalScore',
      baselinePolicy: 'naive-bot',
      targetPolicy: 'merchant-first',
      experiment: {
        game: 'p1-2d-outpost',
        policies: ['naive-bot', 'humanized-merchant', 'merchant-first'],
        seeds: [101, 202, 303],
        metrics: ['finalScore', 'finalGold'],
        constraints: [{ metric: 'invalidStateCount', op: 'equals', value: 0 }],
        candidates: [
          { id: 'balanced-variant', overrides: { 'shop.relic-compass.cost': 12 } },
          { id: 'invalid-constraint-variant', overrides: { 'shop.relic-compass.cost': 30, 'shop.ember-flask.cost': 10 } },
        ],
      },
    });
    expect(auditRes.ok).toBe(true);
    expect(auditRes.data).toMatchObject({
      game: 'p1-2d-outpost',
      gateStatuses: { validation: 'pass', invalidStates: 'pass', constraints: 'pass' },
      variants: { total: 2, survivedCount: 1, prunedCount: 1 },
    });

    const mcpAudit = mcp.handleRequest({
      jsonrpc: '2.0',
      id: 'p1-audit',
      method: 'tools/call',
      params: { name: 'game_validate', arguments: { kind: 'audit', game: 'p1-2d-outpost' } },
    });
    expect(mcpAudit.result).toMatchObject({ isError: false });
  });

  it('packages VLM rubric packets and validates structured VLM review responses', () => {
    const dir = mkdtempSync(join(tmpdir(), 'game-kit-vlm-'));
    tempDirs.push(dir);
    const framePath = join(dir, 'frame.png');
    const sheetPath = join(dir, 'sheet.png');
    writeFileSync(framePath, 'stub');
    writeFileSync(sheetPath, 'stub');
    const outPacket = join(dir, 'vlm-packet.json');

    const packOut = execFileSync(
      pythonBin,
      [
        'tools/asset-pipelines/build_vlm_rubric_pack.py',
        '--mode', 'pack',
        '--game', 'p1-2d-outpost',
        '--frames', framePath,
        '--contact-sheets', sheetPath,
        '--out', outPacket,
      ],
      { encoding: 'utf8' },
    );
    const packet = JSON.parse(packOut) as { ok: boolean; autoRedrawAllowed: boolean; rubric: unknown[] };
    expect(packet.ok).toBe(true);
    expect(packet.autoRedrawAllowed).toBe(false);
    expect(packet.rubric.length).toBe(4);

    const goodReview = join(dir, 'good_review.json');
    writeFileSync(
      goodReview,
      JSON.stringify({
        scores: { style_consistency: 4, readability_0_5s: 5, perspective_scale: 4, ui_occlusion_truncation: 'pass' },
        defects: [],
      }),
    );
    const goodOut = execFileSync(
      pythonBin,
      ['tools/asset-pipelines/build_vlm_rubric_pack.py', '--mode', 'validate', '--review', goodReview],
      { encoding: 'utf8' },
    );
    expect(JSON.parse(goodOut)).toMatchObject({ ok: true, failedDimensions: [] });

    const badReview = join(dir, 'bad_review.json');
    writeFileSync(
      badReview,
      JSON.stringify({
        scores: { style_consistency: 2, readability_0_5s: 4, perspective_scale: 4, ui_occlusion_truncation: 'pass' },
        defects: [],
      }),
    );
    let badStatus = 0;
    try {
      execFileSync(
        pythonBin,
        ['tools/asset-pipelines/build_vlm_rubric_pack.py', '--mode', 'validate', '--review', badReview],
        { encoding: 'utf8', stdio: 'pipe' },
      );
    } catch (err) {
      badStatus = (err as { status?: number }).status ?? 1;
    }
    expect(badStatus).toBe(1);
  });
});
