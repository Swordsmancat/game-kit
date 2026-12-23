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

    // Move blade right back inside outer Strike Ring (outside 46px sweet-spot) after launchGrace and Slap-Boost!
    for (let i = 0; i < 12; i++) {
      s = applySlapbladeAction(s, {
        kind: 'tick',
        input: { moveX: 0, moveY: 0, aimX: 600, aimY: 290, primaryPressed: false, recallPressed: false },
      });
    }
    s.blade.x = s.player.x + 76;
    s.blade.y = s.player.y;
    s = applySlapbladeAction(s, {
      kind: 'tick',
      input: { moveX: 0, moveY: 0, aimX: 600, aimY: 120, primaryPressed: true, recallPressed: false },
    });
    expect(s.blade.tier).toBe(2);
    expect(s.telemetry.slapBoosts).toBe(1);

    // Inner Sweet-Spot Slap (<= 46px) jumps +2 Tiers (2 -> 4), resets Recall CD, and triggers 55ms freeze!
    s.hitstopTimer = 0;
    s.blade.launchGrace = 0;
    s.player.recallCooldown = 2.0;
    s.blade.x = s.player.x + 26;
    s.blade.y = s.player.y;
    s = applySlapbladeAction(s, {
      kind: 'tick',
      input: { moveX: 0, moveY: 0, aimX: 600, aimY: 290, primaryPressed: true, recallPressed: false },
    });
    expect(s.blade.tier).toBe(4);
    expect(s.player.recallCooldown).toBe(0);
    expect(s.telemetry.sweetSpotSlaps).toBe(1);
    expect(s.arcade.score).toBeGreaterThan(0);

    // Right-click Mag-Recall starts returning to player (advance past slap hitstop)
    s.hitstopTimer = 0;
    s.blade.x = 750;
    s.blade.y = 290;
    s = applySlapbladeAction(s, {
      kind: 'tick',
      input: { moveX: 0, moveY: 0, aimX: 600, aimY: 290, primaryPressed: false, recallPressed: true },
    });
    expect(s.blade.mode).toBe('recalling');
  });

  it('executes tactical Unarmed Kick (low damage, knocks stolen blade loose from Magnet Thief) and Tyrant P2/P3 phases', () => {
    let s = createSlapbladeState(101);
    // Throw blade far away so player is unarmed
    s = applySlapbladeAction(s, {
      kind: 'tick',
      input: { moveX: 0, moveY: 0, aimX: 800, aimY: 290, primaryPressed: true, recallPressed: false },
    });
    s.blade.x = 760;
    s.blade.y = 290;

    // Place a Magnet Thief right in front holding the stolen blade
    s.enemies.push({
      id: 999,
      kind: 'magnet_thief',
      x: s.player.x + 48,
      y: s.player.y,
      vx: 0,
      vy: 0,
      hp: 72,
      maxHp: 72,
      radius: 20,
      speed: 120,
      facing: Math.PI,
      hitFlash: 0,
      stunTimer: 0,
      kickedTimer: 0,
      bossPhase: 1,
      catchCooldown: 5,
      pillarSmashCooldown: 5,
      pillarSmashTargetId: null,
      pillarSmashTelegraph: 0,
      dashCooldown: 4,
      dashTelegraph: 0,
      dashTargetX: 0,
      dashTargetY: 0,
    });
    s.blade.mode = 'stolen';
    s.blade.holderEnemyId = 999;
    s.blade.x = s.player.x + 220; // keep blade outside slap ring so primary triggers kick!

    s = applySlapbladeAction(s, {
      kind: 'tick',
      input: { moveX: 0, moveY: 0, aimX: s.player.x + 100, aimY: s.player.y, primaryPressed: true, recallPressed: false },
    });
    expect(s.telemetry.unarmedKicks).toBe(1);
    expect(s.telemetry.tacticalKickHits).toBe(1);
    expect(s.blade.mode).toBe('flying');
    expect(s.enemies.find((e) => e.id === 999)!.hp).toBe(66); // strictly 6 dmg!

    // Boss Blade Tyrant P2 Pillar Smash + P3 3-Hit Ping-Pong Rally into Tier 5!
    const boss = {
      id: 1000,
      kind: 'blade_tyrant' as const,
      x: 640,
      y: 290,
      vx: 0,
      vy: 0,
      hp: 500, // <= 68% -> triggers P2 on next hit!
      maxHp: 820,
      radius: 38,
      speed: 98,
      facing: Math.PI,
      hitFlash: 0,
      stunTimer: 0,
      kickedTimer: 0,
      bossPhase: 1 as 1 | 2 | 3,
      catchCooldown: 9,
      pillarSmashCooldown: 0.05,
      pillarSmashTargetId: null as number | null,
      pillarSmashTelegraph: 0,
      dashCooldown: 4,
      dashTelegraph: 0,
      dashTargetX: 0,
      dashTargetY: 0,
    };
    s.enemies = [boss];
    s.spawnQueue = [];
    s.hitstopTimer = 0;
    s.blade.mode = 'flying';
    s.blade.tier = 3;
    s.blade.x = boss.x - 20;
    s.blade.y = boss.y;
    s.blade.vx = 600;
    s.blade.vy = 0;
    s.blade.hitCooldowns = {};

    // Hit transitions Tyrant to P2
    s = applySlapbladeAction(s, {
      kind: 'tick',
      input: { moveX: 0, moveY: 0, aimX: 640, aimY: 290, primaryPressed: false, recallPressed: false },
    });
    expect(s.enemies[0]!.bossPhase).toBe(2);
    expect(s.telemetry.bossMaxPhaseReached).toBe(2);

    // Advance P2 until Tyrant smashes a bumper permanently (4 -> 3 bumpers)
    const beforeBumpers = s.bumpers.length;
    s.enemies[0]!.pillarSmashCooldown = 0.01;
    s.hitstopTimer = 0;
    for (let i = 0; i < 80; i++) {
      s = applySlapbladeAction(s, {
        kind: 'tick',
        input: { moveX: 0, moveY: 0, aimX: 640, aimY: 290, primaryPressed: false, recallPressed: false },
      });
      if (s.telemetry.bossPillarsSmashed > 0) break;
    }
    expect(s.telemetry.bossPillarsSmashed).toBeGreaterThanOrEqual(1);
    expect(s.bumpers.length).toBeLessThan(beforeBumpers);

    // Enter P3 & verify 3rd Ping-Pong Parry erupts into Tier 5 Incandescent Overdrive!
    s.enemies[0]!.hp = 220;
    s.enemies[0]!.bossPhase = 3;
    s.hitstopTimer = 0;
    s.blade.mode = 'hostile';
    s.blade.rallyCount = 2;
    s.blade.hostileWindupTimer = 0;
    s.blade.launchGrace = 0;
    s.blade.x = s.player.x + 30;
    s.blade.y = s.player.y;
    s = applySlapbladeAction(s, {
      kind: 'tick',
      input: { moveX: 0, moveY: 0, aimX: 640, aimY: 290, primaryPressed: true, recallPressed: false },
    });
    expect(s.blade.tier).toBe(5);
    expect(s.telemetry.maxTierReached).toBe(5);
  });

  it('blocks ALL adversarial minimal-effort / lazy strategies via analyzeLazyWinProbe', () => {
    const runs = runSlapbladeLazyWinBattery([101, 202, 303]);
    const report = analyzeLazyWinProbe({ runs, minDistinctStrategies: 5 });
    expect(report.strategyCount).toBeGreaterThanOrEqual(5);
    expect(report.exploitingStrategies).toEqual([]);
    expect(report.worstLazyWinRate).toBe(0);
    expect(report.status).toBe('pass');
  });
});
