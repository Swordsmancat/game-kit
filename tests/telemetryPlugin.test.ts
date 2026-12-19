import { describe, expect, it } from 'vitest';
import { createGameHost } from '@game-kit/core';
import {
  buildBlindTestExportFilename,
  createBlindTestRecorder,
  createTelemetryPlugin,
  mountBlindTestExportWidget,
  resolveBlindTestEnabled,
  TELEMETRY_SERVICE,
} from '@game-kit/plugin-telemetry';

describe('@game-kit/plugin-telemetry (blind-test timeline recorder)', () => {
  it('records first-60s timeline, idle gaps >= 10s, milestones, and exports valid JSON', () => {
    let now = 1000;
    const rec = createBlindTestRecorder({
      gameId: 'outpost-test',
      idleThresholdMs: 10_000,
      coreActions: ['buy_relic'],
      nowMs: () => now,
    });

    now = 3500;
    rec.record('open_shop', 'strategy');
    now = 16_000; // 12.5s stall before core action
    rec.record('buy_relic', 'strategy');
    now = 22_000;
    rec.record('hull_depleted', 'strategy', 'failure');
    now = 35_000; // 13s stall before exit
    rec.markExit({ turn: 3, gold: 5 });

    const snap = rec.snapshot();
    expect(snap.formatVersion).toBe(1);
    expect(snap.gameId).toBe('outpost-test');
    expect(snap.firstCoreActionMs).toBe(15_000);
    expect(snap.firstFailureMs).toBe(21_000);
    expect(snap.exitMs).toBe(34_000);
    expect(snap.idleGaps).toHaveLength(2);
    expect(snap.idleGaps[0]!.durationMs).toBe(12_500);
    expect(snap.idleGaps[1]!.durationMs).toBe(13_000);
    expect(snap.timeline).toHaveLength(3);
    expect(snap.exitState).toEqual({ turn: 3, gold: 5 });

    const parsed: unknown = JSON.parse(rec.exportJson());
    expect(parsed).toEqual(snap);
  });

  it('is a zero-footprint no-op when disabled and cleans up via GameHost', async () => {
    const disabled = createBlindTestRecorder({ enabled: false });
    disabled.record('click', 'title', 'core');
    disabled.markExit({ done: true });
    expect(disabled.snapshot().eventCount).toBe(0);
    expect(disabled.snapshot().firstCoreActionMs).toBeNull();

    const host = createGameHost({ appId: 'test.telemetry' }).use(
      createTelemetryPlugin({ gameId: 'demo', coreActions: ['act'] }),
    );
    await host.start();
    const telemetry = host.require(TELEMETRY_SERVICE);
    telemetry.record('act', 'play');
    expect(telemetry.snapshot().eventCount).toBe(1);
    await host.dispose();
    expect(telemetry.snapshot().eventCount).toBe(0);
  });

  it('resolves blind-test toggle from URL/build flags and formats safe export filenames', () => {
    expect(resolveBlindTestEnabled('')).toBe(false);
    expect(resolveBlindTestEnabled('?sample=1')).toBe(false);
    expect(resolveBlindTestEnabled('?blindtest=1')).toBe(true);
    expect(resolveBlindTestEnabled('?telemetry=true')).toBe(true);
    expect(resolveBlindTestEnabled('?blindtest=0', true)).toBe(false);
    expect(resolveBlindTestEnabled('', '1')).toBe(true);
    expect(resolveBlindTestEnabled('', 'false')).toBe(false);

    expect(buildBlindTestExportFilename('mag-storm', 1700000000)).toBe('blindtest-mag-storm-1700000000.json');
    expect(buildBlindTestExportFilename('my game/v2', 42)).toBe('blindtest-my-game-v2-42.json');
  });

  it('returns a zero-DOM no-op handle when recorder is disabled or document is absent', () => {
    const disabled = createBlindTestRecorder({ enabled: false });
    const h1 = mountBlindTestExportWidget(disabled);
    expect(h1.element).toBeNull();
    h1.refresh();
    h1.dispose();

    const enabled = createBlindTestRecorder({ enabled: true, gameId: 'mag-storm' });
    const h2 = mountBlindTestExportWidget(enabled);
    expect(h2.element).toBeNull();
    h2.dispose();
  });
});
