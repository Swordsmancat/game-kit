import { describe, expect, it } from 'vitest';
import { createSessionManager } from '@game-kit/plugin-dev-console/pure';
import { runAuditCommand } from '@game-kit/game-cli/audit';
import { analyzeLazyWinProbe } from '@game-kit/sim-tools';
import { createSlapbladeDevAdapter, runSlapbladeLazyWinBattery } from '../games/slapblade/src/dev/adapter';
import { applySlapbladeAction, createSlapbladeState } from '../games/slapblade/src/core/slapbladeCore';

describe('games/slapblade novel kinetic arena exam — full 7-gate experiential verification', () => {
  it('passes ALL 7 experiential hard-gates including 3 kinetic archetypes, hostile parries, and tight Forge economyTension', () => {
    const manager = createSessionManager();
    manager.registerAdapter(createSlapbladeDevAdapter());

    const res = runAuditCommand(manager, { game: 'slapblade' }, 'req-slapblade');
    const data = res.data as {
      gateStatuses: { experience: string };
      experienceDiagnostics: {
        status: string;
        buildDivergence?: { viableBuildCount: number; sloppyToBestMetricRatio: number | null };
        climaxBurst?: { medianBurstRatio: number | null; medianCascadeDepth: number | null };
        economyTension?: { status: string; meanEndUnspentRatio: number | null; underbuiltWinRate: number | null };
      };
    };

    console.log('[Slapblade 7-Gate Audit]', JSON.stringify(data.experienceDiagnostics, null, 2));
    expect(data.experienceDiagnostics.buildDivergence?.viableBuildCount).toBeGreaterThanOrEqual(3);
    expect(data.experienceDiagnostics.climaxBurst?.medianBurstRatio ?? 0).toBeGreaterThanOrEqual(2.5);
    expect(data.experienceDiagnostics.economyTension?.status).toBe('pass');
    expect(data.experienceDiagnostics.economyTension?.underbuiltWinRate ?? 1).toBeLessThanOrEqual(0.34);
    expect(data.gateStatuses.experience).toBe('pass');
    expect(res.ok).toBe(true);
  });

  it('throws the single blade, Slap-Boosts Tier 1 -> 2 in Strike Ring, and Mag-Recalls back to hand', () => {
    let s = createSlapbladeState(101);
    expect(s.blade.mode).toBe('held');

    // Throw blade right
    s = applySlapbladeAction(s, {
      kind: 'tick',
      input: { moveX: 0, moveY: 0, aimX: 600, aimY: 290, primaryPressed: true, recallPressed: false },
    });
    expect(s.blade.mode).toBe('flying');
    expect(s.blade.tier).toBe(1);

    // Move blade right back inside Strike Ring after launchGrace and Slap-Boost!
    for (let i = 0; i < 12; i++) {
      s = applySlapbladeAction(s, {
        kind: 'tick',
        input: { moveX: 0, moveY: 0, aimX: 600, aimY: 290, primaryPressed: false, recallPressed: false },
      });
    }
    s.blade.x = s.player.x + 40;
    s.blade.y = s.player.y;
    s = applySlapbladeAction(s, {
      kind: 'tick',
      input: { moveX: 0, moveY: 0, aimX: 600, aimY: 120, primaryPressed: true, recallPressed: false },
    });
    expect(s.blade.tier).toBe(2);
    expect(s.telemetry.slapBoosts).toBe(1);

    // Right-click Mag-Recall starts returning to player (advance past 32ms slap hitstop)
    s.hitstopTimer = 0;
    s.blade.x = 750;
    s.blade.y = 290;
    s = applySlapbladeAction(s, {
      kind: 'tick',
      input: { moveX: 0, moveY: 0, aimX: 600, aimY: 290, primaryPressed: false, recallPressed: true },
    });
    expect(s.blade.mode).toBe('recalling');
  });

  it('blocks ALL 5 adversarial minimal-effort / lazy strategies via analyzeLazyWinProbe', () => {
    const runs = runSlapbladeLazyWinBattery([101, 202, 303]);
    const report = analyzeLazyWinProbe({ runs, minDistinctStrategies: 5 });
    expect(report.strategyCount).toBe(5);
    expect(report.exploitingStrategies).toEqual([]);
    expect(report.worstLazyWinRate).toBe(0);
    expect(report.status).toBe('pass');
  });
});
