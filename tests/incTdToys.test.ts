import { describe, expect, it } from 'vitest';
import { createSessionManager } from '@game-kit/plugin-dev-console/pure';
import { runAuditCommand } from '@game-kit/game-cli/audit';
import {
  createIncTdDevAdapter,
  simulateArcCampaign,
  simulateRecoilCampaign,
} from '../games/inc-td/src/dev/adapter';
import { applyArcRelayAction, createArcRelayState, isArcUpgradeUnlocked } from '../games/inc-td/src/core/arcRelay';
import {
  applyRecoilBastionAction,
  createRecoilBastionState,
  isRecoilUpgradeUnlocked,
} from '../games/inc-td/src/core/recoilBastion';

describe('games/inc-td Phase 1 dual toys experiential hard-gates & incremental pacing curve', () => {
  it('passes full game-kit audit experienceDiagnostics across BOTH Toy A (Arc Relay) and Toy B (Recoil Bastion)', () => {
    const manager = createSessionManager();
    manager.registerAdapter(createIncTdDevAdapter());

    const res = runAuditCommand(manager, { game: 'inc-td' }, 'req-inc-td-p1');
    const data = res.data as {
      gateStatuses: { experience: string };
      experienceDiagnostics: {
        status: string;
        mechanicBypass: Array<{
          mechanicId: string;
          status: string;
          meanContributionShare: number | null;
          findings: Array<{ code: string; severity: string; message: string }>;
        }>;
        signatureMoments?: { status: string; findings: Array<{ code: string; severity: string; message: string }> };
        feedbackPacing?: { status: string; findings: Array<{ code: string; severity: string; message: string }> };
      };
    };

    const allFindings = [
      ...data.experienceDiagnostics.mechanicBypass.flatMap((m) => m.findings),
      ...(data.experienceDiagnostics.signatureMoments?.findings ?? []),
      ...(data.experienceDiagnostics.feedbackPacing?.findings ?? []),
    ];
    expect(allFindings.filter((f) => f.severity === 'fail')).toEqual([]);
    expect(data.gateStatuses.experience).toBe('pass');
    expect(res.ok).toBe(true);
  });

  it('enforces Run 1 pressure & progressive multi-run unlocking (never 1-run full shop buyout)', () => {
    const arcCurve = simulateArcCampaign(101, 7);
    const recCurve = simulateRecoilCampaign(202, 7);
    console.log('[Arc Relay 7-Run Curve]', JSON.stringify(arcCurve));
    console.log('[Recoil Bastion 7-Run Curve]', JSON.stringify(recCurve));

    // User-locked invariant: Run 1 MUST end under real wave pressure (not effortless full clear)
    // and ONLY afford 1-2 starter upgrades (never buying out all abilities in 1 run!)
    expect(arcCurve[0]!.won).toBe(false);
    expect(arcCurve[0]!.bought.length).toBeGreaterThanOrEqual(1);
    expect(arcCurve[0]!.bought.length).toBeLessThanOrEqual(2);
    expect(arcCurve[0]!.unlockedTotal).toBeLessThan(8);

    expect(recCurve[0]!.won).toBe(false);
    expect(recCurve[0]!.bought.length).toBeGreaterThanOrEqual(1);
    expect(recCurve[0]!.bought.length).toBeLessThanOrEqual(2);
    expect(recCurve[0]!.unlockedTotal).toBeLessThan(8);

    // Progressive curve: players survive longer, unlock deeper branches, and break through by Run 3..7!
    expect(arcCurve.some((r) => r.run >= 3 && r.won)).toBe(true);
    expect(arcCurve[arcCurve.length - 1]!.unlockedTotal).toBeGreaterThan(arcCurve[0]!.unlockedTotal);

    expect(recCurve.some((r) => r.run >= 3 && r.won)).toBe(true);
    expect(recCurve[recCurve.length - 1]!.unlockedTotal).toBeGreaterThan(recCurve[0]!.unlockedTotal);
  });

  it('strictly enforces branch prerequisite locks on both 3-tier progressive tech trees', () => {
    let arc = createArcRelayState(101);
    arc.meta.crystals = 500;
    expect(isArcUpgradeUnlocked(arc.meta, 'unlock_capacitor')).toBe(false);
    expect(isArcUpgradeUnlocked(arc.meta, 'nova_cascade')).toBe(false);
    // Buying locked Tier 2 node is rejected
    arc = applyArcRelayAction(arc, { kind: 'buy_upgrade', upgradeId: 'unlock_capacitor' });
    expect(arc.meta.upgrades.unlock_capacitor).toBe(0);
    // Buy Tier 1 parent -> unlocks Tier 2!
    arc = applyArcRelayAction(arc, { kind: 'buy_upgrade', upgradeId: 'node_cap' });
    expect(isArcUpgradeUnlocked(arc.meta, 'unlock_capacitor')).toBe(true);

    let rec = createRecoilBastionState(202);
    rec.meta.alloy = 500;
    expect(isRecoilUpgradeUnlocked(rec.meta, 'pierce_rail')).toBe(false);
    rec = applyRecoilBastionAction(rec, { kind: 'buy_upgrade', upgradeId: 'pierce_rail' });
    expect(rec.meta.upgrades.pierce_rail).toBe(0);
    rec = applyRecoilBastionAction(rec, { kind: 'buy_upgrade', upgradeId: 'heavy_slug' });
    expect(isRecoilUpgradeUnlocked(rec.meta, 'pierce_rail')).toBe(true);
  });
});
