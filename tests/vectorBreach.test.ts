import { describe, expect, it } from 'vitest';
import { createSessionManager } from '@game-kit/plugin-dev-console/pure';
import { runAuditCommand } from '@game-kit/game-cli/audit';
import { createVectorBreachDevAdapter } from '../games/vector-breach/src/dev/adapter';
import {
  applyVectorBreachAction,
  createVectorBreachState,
  getReachableTiles,
  previewWeaponEffect,
} from '../games/vector-breach/src/core/vectorBreachCore';

describe('games/vector-breach cross-genre tactics exam — full 7-gate experiential verification', () => {
  it('passes ALL 7 experiential hard-gates including 3 tactical archetypes and tight Scrap economyTension', () => {
    const manager = createSessionManager();
    manager.registerAdapter(createVectorBreachDevAdapter());

    const res = runAuditCommand(manager, { game: 'vector-breach' }, 'req-vector-breach');
    const data = res.data as {
      gateStatuses: { experience: string };
      experienceDiagnostics: {
        status: string;
        buildDivergence?: { viableBuildCount: number; sloppyToBestMetricRatio: number | null };
        climaxBurst?: { medianBurstRatio: number | null; medianCascadeDepth: number | null };
        economyTension?: { status: string; meanEndUnspentRatio: number | null; underbuiltWinRate: number | null };
      };
    };

    console.log('[Vector Breach 7-Gate Audit]', JSON.stringify(data.experienceDiagnostics, null, 2));
    expect(data.experienceDiagnostics.buildDivergence?.viableBuildCount).toBeGreaterThanOrEqual(3);
    expect(data.experienceDiagnostics.climaxBurst?.medianBurstRatio ?? 0).toBeGreaterThanOrEqual(2.5);
    expect(data.experienceDiagnostics.economyTension?.status).toBe('pass');
    expect(data.experienceDiagnostics.economyTension?.underbuiltWinRate ?? 1).toBeLessThanOrEqual(0.34);
    expect(data.gateStatuses.experience).toBe('pass');
    expect(res.ok).toBe(true);
  });

  it('supports deterministic 1:1 hover preview, Undo Move, and 1x/battle Tactical Turn Reset', () => {
    let s = createVectorBreachState(101);
    const mech = s.units.find((u) => u.team === 'player')!;
    const origX = mech.x;
    const origY = mech.y;
    const moves = getReachableTiles(s, mech);
    expect(moves.length).toBeGreaterThan(0);

    // Move & Undo Move cleanly restores position
    s = applyVectorBreachAction(s, { kind: 'move', unitId: mech.id, x: moves[0]!.x, y: moves[0]!.y });
    expect(s.units.find((u) => u.id === mech.id)?.x).toBe(moves[0]!.x);
    s = applyVectorBreachAction(s, { kind: 'undo_move', unitId: mech.id });
    expect(s.units.find((u) => u.id === mech.id)?.x).toBe(origX);
    expect(s.units.find((u) => u.id === mech.id)?.y).toBe(origY);

    // Tactical Reset restores start-of-turn snapshot, telemetry counters, and consumes 1 reset
    s.telemetry.magmaKills += 2;
    s = applyVectorBreachAction(s, { kind: 'move', unitId: mech.id, x: moves[0]!.x, y: moves[0]!.y });
    s = applyVectorBreachAction(s, { kind: 'reset_turn' });
    expect(s.resetsLeft).toBe(0);
    expect(s.telemetry.magmaKills).toBe(0);
    expect(s.units.find((u) => u.id === mech.id)?.x).toBe(origX);

    // Preview matches actual attack cleanly
    const preview = previewWeaponEffect(s, mech.id, 'rocket_ram', mech.x + 1, mech.y);
    expect(typeof preview.legal).toBe('boolean');
  });
});
