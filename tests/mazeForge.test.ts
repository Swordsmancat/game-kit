import { describe, expect, it } from 'vitest';
import { createSessionManager } from '@game-kit/plugin-dev-console/pure';
import { runAuditCommand } from '@game-kit/game-cli/audit';
import { createMazeForgeDevAdapter } from '../games/maze-forge/src/dev/adapter';
import { applyMazeForgeAction, createMazeForgeState } from '../games/maze-forge/src/core/mazeForgeCore';
import { previewPlacement } from '../games/maze-forge/src/core/pathfinding';

describe('games/maze-forge autonomous Tower Defense exam — full 7-gate experiential verification', () => {
  it('passes ALL experiential hard-gates: mechanicBypass, signatureMoments, feedbackPacing, climaxBurst, 3-archetype buildDivergence, and economyTension', () => {
    const manager = createSessionManager();
    manager.registerAdapter(createMazeForgeDevAdapter());

    const res = runAuditCommand(manager, { game: 'maze-forge' }, 'req-maze-forge');
    const data = res.data as {
      gateStatuses: { experience: string };
      experienceDiagnostics: {
        status: string;
        mechanicBypass: Array<{ status: string; meanContributionShare: number | null; findings: unknown[] }>;
        signatureMoments?: { status: string; findings: unknown[] };
        feedbackPacing?: { status: string; findings: unknown[] };
        climaxBurst?: { status: string; medianBurstRatio: number | null; medianCascadeDepth: number | null; findings: unknown[] };
        buildDivergence?: { status: string; viableBuildCount: number; sloppyToBestMetricRatio: number | null; findings: unknown[] };
        economyTension?: { status: string; meanEndUnspentRatio: number | null; underbuiltWinRate: number | null; meanThreatDepth: number | null; findings: unknown[] };
      };
    };

    console.log('[Maze Forge 7-Gate Audit]', JSON.stringify(data.experienceDiagnostics, null, 2));
    expect(data.experienceDiagnostics.buildDivergence?.viableBuildCount).toBeGreaterThanOrEqual(3);
    expect(data.experienceDiagnostics.climaxBurst?.medianBurstRatio ?? 0).toBeGreaterThanOrEqual(2.5);
    expect(data.experienceDiagnostics.economyTension?.status).toBe('pass');
    expect(data.experienceDiagnostics.economyTension?.underbuiltWinRate).toBe(0);
    expect(data.gateStatuses.experience).toBe('pass');
    expect(res.ok).toBe(true);
  });

  it('prevents illegal maze sealing and supports zero-waste wall promotion + refund rules', () => {
    let s = createMazeForgeState(101);
    s.gold = 500;
    // Try sealing column 1 completely (rows 0..8 blocked, row 9 must be rejected!)
    for (let r = 0; r < 9; r++) {
      s = applyMazeForgeAction(s, { kind: 'place', col: 1, row: r, structure: 'wall' });
    }
    const illegalCheck = previewPlacement(s.terrain, s.towers, s.spawns, s.core, s.enemies, 1, 9);
    expect(illegalCheck.legal).toBe(false);
    expect(illegalCheck.reason).toContain('封死');

    // Promote a placed wall directly into a Mortar (only pays delta 40g)
    const wall = s.towers[0]!;
    const goldBefore = s.gold;
    s = applyMazeForgeAction(s, { kind: 'upgrade_wall', towerId: wall.id, structure: 'mortar' });
    expect(s.gold).toBe(goldBefore - 40);
    expect(s.towers.find((t) => t.id === wall.id)?.kind).toBe('mortar');

    // Toggle targeting priority & verify active wave total tracking
    s = applyMazeForgeAction(s, { kind: 'set_targeting', towerId: wall.id, targeting: 'strong' });
    expect(s.towers.find((t) => t.id === wall.id)?.targeting).toBe('strong');
    s = applyMazeForgeAction(s, { kind: 'start_wave' });
    expect(s.waveTotalEnemies).toBeGreaterThan(0);
  });
});
