import { describe, expect, it, vi } from 'vitest';
import { createGameHost, createMemoryStorage } from '@game-kit/core';
import {
  RUNTIME_SERVICE,
  createEventPlaybackQueue,
  createFixedStepClock,
  createInputFocusStack,
  createResourceRegistry,
  createRuntimePlugin,
  createSceneManager,
  createTransitionClock,
  createVersionedSaveStore,
  type RuntimeService,
} from '@game-kit/plugin-runtime';
import {
  parseRepro,
  replayRepro,
  serializeRepro,
  type ReproRecord,
} from '@game-kit/sim-tools';

describe('@game-kit/plugin-runtime shared P1 capabilities', () => {
  it('keeps a loading scene covered through loops, suspension and repeated ready signals', () => {
    const clock = createTransitionClock({ departMs: 100, loopMs: 60, arriveMs: 80 });
    clock.advance(235);
    expect([clock.phase, clock.progress]).toEqual(['wait', .25]);
    clock.pause();
    clock.advance(400);
    clock.ready();
    expect([clock.phase, clock.progress]).toEqual(['wait', .25]);
    clock.resume();
    clock.advance(20);
    clock.ready();
    expect([clock.phase, clock.progress]).toEqual(['arrive', .25]);
    clock.advance(60);
    clock.ready();
    expect([clock.phase, clock.progress]).toEqual(['done', 1]);
  });

  it('handles early loading, long frames and skipping before the destination is safe to show', () => {
    const durations = { departMs: 80, loopMs: 100, arriveMs: 120 };
    const early = createTransitionClock(durations);
    early.ready();
    early.advance(110);
    expect([early.phase, early.progress]).toEqual(['arrive', .25]);
    early.skip();
    expect(early.phase).toBe('done');
    const late = createTransitionClock(durations);
    late.pause();
    late.skip();
    late.advance(1000);
    expect(late.phase).toBe('wait');
    late.ready();
    late.skip();
    expect(late.phase).toBe('done');
    expect(() => createTransitionClock({ ...durations, loopMs: 0 })).toThrow(RangeError);
    expect(() => late.advance(NaN)).toThrow(RangeError);
  });
  it('routes device input to semantic intents with modal exclusivity, press-once, and blur cleanup', () => {
    const stack = createInputFocusStack<'move_up' | 'confirm' | 'cancel'>({
      KeyW: 'move_up',
      Enter: 'confirm',
      Escape: 'cancel',
    });
    const gameEvents: string[] = [];
    const modalEvents: string[] = [];

    stack.pushLayer({
      id: 'gameplay',
      onIntent: (intent) => gameEvents.push(intent),
    });

    // Press-once: repeated keyDown while held only fires once.
    expect(stack.pressDevice('KeyW')).toBe(true);
    expect(stack.pressDevice('KeyW', true)).toBe(false);
    expect(stack.pressDevice('KeyW', false)).toBe(false);
    expect(stack.isIntentHeld('move_up', 'gameplay')).toBe(true);
    expect(gameEvents).toEqual(['move_up']);

    // Opening an exclusive modal clears held keys and captures intents.
    const closeModal = stack.pushLayer({
      id: 'pause-modal',
      exclusive: true,
      onIntent: (intent) => modalEvents.push(intent),
    });
    expect(stack.activeLayerId()).toBe('pause-modal');
    expect(stack.isIntentHeld('move_up', 'gameplay')).toBe(false);

    stack.pressDevice('Enter');
    expect(modalEvents).toEqual(['confirm']);
    expect(gameEvents).toEqual(['move_up']);

    // Closing modal restores focus to gameplay cleanly.
    closeModal();
    stack.releaseDevice('Enter');
    expect(stack.activeLayerId()).toBe('gameplay');
    stack.pressDevice('Enter');
    expect(gameEvents).toEqual(['move_up', 'confirm']);

    // Window blur clears held movement so character never keeps drifting.
    stack.pressDevice('KeyW');
    expect(stack.isIntentHeld('move_up', 'gameplay')).toBe(true);
    stack.blur();
    expect(stack.isIntentHeld('move_up', 'gameplay')).toBe(false);
  });

  it('releases resources exactly once even when the last scene fails to exit', async () => {
    const host = createGameHost({ appId: 'exit-failure' }).use(createRuntimePlugin());
    await host.start();
    const rt = host.require(RUNTIME_SERVICE);
    const dispose = vi.fn();
    await rt.resources.createScope('level').acquire({ key: 'texture', load: () => 'atlas', dispose });
    await rt.scenes.enter({ id: 'battle', enter(ctx) { ctx.onExit(() => { throw new Error('exit failed'); }); } });
    await expect(host.dispose()).rejects.toThrow();
    await host.dispose().catch(() => undefined);
    expect(dispose).toHaveBeenCalledExactlyOnceWith('atlas');
  });

  it('cleans up scene resources in reverse order on scene transition and host dispose', async () => {
    const log: string[] = [];
    const scenes = createSceneManager();

    await scenes.enter({
      id: 'title',
      enter(ctx) {
        log.push(`enter:${ctx.sceneId}`);
        ctx.onExit(() => { log.push('exit:title:1'); });
        ctx.onExit(() => { log.push('exit:title:2'); });
      },
    });
    await scenes.enter({
      id: 'battle',
      enter(ctx) {
        log.push(`enter:${ctx.sceneId}`);
        ctx.onExit(() => { log.push('exit:battle'); });
      },
    });
    expect(scenes.currentSceneId()).toBe('battle');
    await scenes.exitCurrent();
    expect(scenes.currentSceneId()).toBeNull();
    expect(log).toEqual(['enter:title', 'exit:title:2', 'exit:title:1', 'enter:battle', 'exit:battle']);
  });

  it('produces identical fixed-step results across different render frame rates and supports pause/speed/skip playback', () => {
    const runAtFrameRate = (frameMs: number, totalMs: number): { steps: number; x: number } => {
      const clock = createFixedStepClock({ stepMs: 20 });
      let x = 0;
      let elapsed = 0;
      while (elapsed < totalMs) {
        const dt = Math.min(frameMs, totalMs - elapsed);
        clock.advance(dt, (_step, stepSec) => {
          x += 100 * stepSec;
        });
        elapsed += dt;
      }
      return { steps: clock.totalSteps, x: Math.round(x * 1000) / 1000 };
    };

    // 50Hz, 60Hz, and 25Hz (40ms) all yield identical 50 logic steps over 1000ms.
    const r50 = runAtFrameRate(20, 1000);
    const r25 = runAtFrameRate(40, 1000);
    const r100 = runAtFrameRate(10, 1000);
    expect(r50).toEqual({ steps: 50, x: 100 });
    expect(r25).toEqual(r50);
    expect(r100).toEqual(r50);

    // Blur clears accumulated fractional time; pause blocks stepping.
    const clock = createFixedStepClock({ stepMs: 20 });
    clock.advance(15, () => {});
    clock.onBlur();
    expect(clock.advance(10, () => {}).stepsExecuted).toBe(0);
    clock.pause();
    expect(clock.advance(40, () => {}).stepsExecuted).toBe(0);
    clock.resume();
    expect(clock.advance(20, () => {}).stepsExecuted).toBe(1);

    // Presentation playback supports pause, speed-up, and skipAll.
    const playback = createEventPlaybackQueue<string>();
    playback.enqueue('bag-item', 300);
    playback.enqueue('show-toast', 200);
    playback.pause();
    expect(playback.tick(400)).toEqual([]);
    playback.resume();
    // Partial tick (16ms < 300ms) must advance elapsed time without looping or completing early.
    expect(playback.tick(16)).toEqual([]);
    expect(playback.active?.elapsedMs).toBe(16);
    playback.setSpeed(2);
    expect(playback.tick(150)).toEqual(['bag-item']);
    expect(playback.skipAll()).toEqual(['show-toast']);
    expect(playback.pendingCount).toBe(0);
  });

  it('keeps shared resources until last scope exits, handles load failures cleanly, and disposes late arrivals', async () => {
    const registry = createResourceRegistry();
    const disposed: string[] = [];

    const sharedDesc = {
      key: 'shared-biome-tex',
      load: vi.fn(async () => ({ id: 'tex-1' })),
      dispose: (res: { id: string }) => { disposed.push(res.id); },
    };

    const scopeA = registry.createScope('zone-a');
    const scopeB = registry.createScope('zone-b');
    const resA = await scopeA.acquire(sharedDesc);
    const resB = await scopeB.acquire(sharedDesc);
    expect(resA).toBe(resB);
    expect(sharedDesc.load).toHaveBeenCalledTimes(1);
    expect(registry.getRefCount('shared-biome-tex')).toBe(2);

    // Releasing zone-a must NOT dispose the shared texture while zone-b still holds it.
    await scopeA.releaseAll();
    expect(disposed).toEqual([]);
    expect(registry.getRefCount('shared-biome-tex')).toBe(1);
    expect(registry.hasLoaded('shared-biome-tex')).toBe(true);

    // Releasing zone-b drops refCount to 0 and disposes it once.
    await scopeB.releaseAll();
    expect(disposed).toEqual(['tex-1']);
    expect(registry.hasLoaded('shared-biome-tex')).toBe(false);

    // Failed load does not poison cache: retry succeeds.
    let attempts = 0;
    const flakyScope = registry.createScope('flaky');
    const flakyDesc = {
      key: 'flaky-mesh',
      load: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error('network error');
        return { id: 'mesh-ok' };
      },
      dispose: (res: { id: string }) => { disposed.push(res.id); },
    };
    await expect(flakyScope.acquire(flakyDesc)).rejects.toThrow(/network error/);
    const recovered = await flakyScope.acquire(flakyDesc);
    expect(recovered).toEqual({ id: 'mesh-ok' });
    await flakyScope.releaseAll();
    expect(disposed).toEqual(['tex-1', 'mesh-ok']);

    // Late-arriving async resource after scope exits is disposed immediately.
    let resolveLate!: (v: { id: string }) => void;
    const latePromise = new Promise<{ id: string }>((r) => { resolveLate = r; });
    const lateScope = registry.createScope('turn-back-zone');
    const acquirePromise = lateScope.acquire({
      key: 'late-zone-mesh',
      load: () => latePromise,
      dispose: (res) => { disposed.push(res.id); },
    });
    await lateScope.releaseAll();
    resolveLate({ id: 'late-mesh' });
    await expect(acquirePromise).rejects.toThrow(/exited/);
    expect(disposed).toEqual(['tex-1', 'mesh-ok', 'late-mesh']);
    expect(registry.stats().lateDisposeCount).toBe(1);
  });

  it('migrates versioned saves, protects corrupt and future slots, and replays repro records with first-divergence location', async () => {
    const storage = createMemoryStorage({
      'run.save': JSON.stringify({
        formatVersion: 1,
        gameVersion: '0.1.0',
        contentVersion: 'c1',
        state: { turn: 3, bag: ['potion'] },
      }),
    });

    interface RunState {
      readonly turn: number;
      readonly bag: readonly string[];
      readonly gold: number;
    }

    const store = createVersionedSaveStore<RunState>({
      key: 'run.save',
      formatVersion: 2,
      gameVersion: '0.2.0',
      contentVersion: 'c2',
      getStorage: () => storage,
      migrations: {
        1: (raw) => ({
          ...(raw as Record<string, unknown>),
          gold: 50,
        }),
      },
      validate: (cand) => {
        if (typeof cand !== 'object' || cand === null) return null;
        const r = cand as Record<string, unknown>;
        if (typeof r.turn !== 'number' || !Array.isArray(r.bag) || typeof r.gold !== 'number') return null;
        return { turn: r.turn, bag: r.bag as string[], gold: r.gold };
      },
    });

    const migrated = store.load();
    expect(migrated.status).toBe('migrated');
    expect(migrated.state).toEqual({ turn: 3, bag: ['potion'], gold: 50 });

    // Corrupt slot is detected and refuses automatic overwrite.
    storage.setItem('run.save', '{bad-json');
    expect(store.load().status).toBe('corrupt');
    expect(store.save({ turn: 1, bag: [], gold: 0 })).toBe(false);
    expect(storage.getItem('run.save')).toBe('{bad-json');

    // Future format version is detected and refuses overwrite.
    storage.setItem('run.save', JSON.stringify({ formatVersion: 99, state: {} }));
    expect(store.load().status).toBe('incompatible_future');
    expect(store.save({ turn: 1, bag: [], gold: 0 })).toBe(false);

    // Unified repro record with declared external outcomes and divergence detection.
    const record: ReproRecord<{ bag: readonly string[]; bonus: number }, string, { bagCount: number; bonus: number }, number> = {
      gameVersion: '0.2.0',
      contentVersion: 'c2',
      sceneId: 'shop',
      seed: 7,
      initialState: { bag: [], bonus: 0 },
      steps: [
        { input: 'buy:relic', external: 10 },
        { input: 'buy:elixir', external: 5 },
      ],
      checkpoints: [
        { stepIndex: 1, value: { bagCount: 1, bonus: 10 } },
        { stepIndex: 2, value: { bagCount: 2, bonus: 15 } },
      ],
    };

    const roundTripped = parseRepro<typeof record.initialState, string, { bagCount: number; bonus: number }, number>(
      serializeRepro(record),
    )!;
    const reducer = (
      s: { bag: readonly string[]; bonus: number },
      input: string,
      ext: number | undefined,
    ) => ({ bag: [...s.bag, input], bonus: s.bonus + (ext ?? 0) });

    const pass = replayRepro(roundTripped, reducer, (s) => ({ bagCount: s.bag.length, bonus: s.bonus }));
    expect(pass.ok).toBe(true);
    expect(pass.firstDivergence).toBeNull();

    // Faulty reducer that double-bags items is caught at step 1.
    const buggy = replayRepro(
      roundTripped,
      (s, input, ext) => ({ bag: [...s.bag, input, input], bonus: s.bonus + (ext ?? 0) }),
      (s) => ({ bagCount: s.bag.length, bonus: s.bonus }),
    );
    expect(buggy.ok).toBe(false);
    expect(buggy.firstDivergence).toEqual({
      stepIndex: 1,
      expected: { bagCount: 1, bonus: 10 },
      actual: { bagCount: 2, bonus: 10 },
    });

    // GameHost plugin integration cleans up resources on host.dispose().
    const disposedOnHost: string[] = [];
    const host = createGameHost({ appId: 'rt-host', hostBridge: null, storage }).use(createRuntimePlugin());
    await host.start();
    const rt = host.require(RUNTIME_SERVICE) as RuntimeService;
    const sc = rt.resources.createScope('main');
    await sc.acquire({
      key: 'bgm',
      load: () => 'track',
      dispose: (t) => { disposedOnHost.push(t); },
    });
    await host.dispose();
    expect(disposedOnHost).toEqual(['track']);
  });

  it('normalizes gamepad sticks, tracks rising edges across reconnects, and persists validated key/gamepad bindings', async () => {
    const {
      STANDARD_GAMEPAD_BUTTONS,
      applyRadialDeadzone,
      createGamepadMapper,
      createInputBindingStore,
    } = await import('@game-kit/plugin-runtime/pure');

    // Radial deadzone zeroes drift and rescales outer range cleanly
    expect(applyRadialDeadzone(0.1, 0.1, 0.2).magnitude).toBe(0);
    const outer = applyRadialDeadzone(0.6, 0, 0.2);
    expect(outer.x).toBeCloseTo(0.5, 4);
    expect(outer.y).toBe(0);

    const mapper = createGamepadMapper({ moveDeadzone: 0.2, aimDeadzone: 0.25, triggerThreshold: 0.4 });
    const makePad = (
      axes: number[],
      pressed: Record<number, { pressed: boolean; value?: number }> = {},
      connected = true,
    ) => ({
      id: 'Steam Deck Controller',
      index: 0,
      connected,
      axes,
      buttons: Array.from({ length: 16 }, (_, i) => pressed[i] ?? { pressed: false, value: 0 }),
    });

    // Frame 1: RT analog trigger >= 0.4 triggers justPressed; right stick aims
    const snap1 = mapper.poll([makePad([0.6, 0, 0, -0.8], { [STANDARD_GAMEPAD_BUTTONS.rt]: { pressed: false, value: 0.65 } })]);
    expect(snap1.connected).toBe(true);
    expect(snap1.justPressedButtons.has(STANDARD_GAMEPAD_BUTTONS.rt)).toBe(true);
    expect(snap1.aimActive).toBe(true);
    expect(snap1.aim.y).toBeLessThan(0);

    // Frame 2: held RT stays pressed but NOT justPressed
    const snap2 = mapper.poll([makePad([0, 0, 0, 0], { [STANDARD_GAMEPAD_BUTTONS.rt]: { pressed: true, value: 1 } })]);
    expect(snap2.pressedButtons.has(STANDARD_GAMEPAD_BUTTONS.rt)).toBe(true);
    expect(snap2.justPressedButtons.has(STANDARD_GAMEPAD_BUTTONS.rt)).toBe(false);

    // D-pad fallback drives move when left stick is idle
    const snap3 = mapper.poll([makePad([0, 0, 0, 0], { [STANDARD_GAMEPAD_BUTTONS.dpadRight]: { pressed: true } })]);
    expect(snap3.move.x).toBe(1);

    // Disconnect clears active state
    const snap4 = mapper.poll([makePad([0, 0, 0, 0], {}, false)]);
    expect(snap4.connected).toBe(false);

    // Rebinding store persists and sanitizes corrupt values
    const storage = createMemoryStorage();
    const defaults = () => ({
      keyboard: { primary: ['Space'], recall: ['KeyE'], pause: ['KeyP', 'Escape'] },
      gamepad: {
        primary: [STANDARD_GAMEPAD_BUTTONS.rt, STANDARD_GAMEPAD_BUTTONS.rb],
        recall: [STANDARD_GAMEPAD_BUTTONS.lt, STANDARD_GAMEPAD_BUTTONS.lb],
        pause: [STANDARD_GAMEPAD_BUTTONS.start],
      },
    });
    const store1 = createInputBindingStore({ key: 'test.bindings.v1', defaults, getStorage: () => storage });
    expect(store1.anyGamepadJustPressed('primary', snap1)).toBe(true);
    store1.rebindKeyboard('recall', ['KeyQ', 'KeyR']);
    store1.rebindGamepad('recall', [STANDARD_GAMEPAD_BUTTONS.west]);

    // Reloading from storage restores persisted bindings
    const store2 = createInputBindingStore({ key: 'test.bindings.v1', defaults, getStorage: () => storage });
    expect(store2.matchesKeyboard('recall', 'KeyQ')).toBe(true);
    expect(store2.matchesGamepad('recall', STANDARD_GAMEPAD_BUTTONS.west)).toBe(true);
    store2.setActiveDevice('gamepad');
    expect(store2.getActiveDevice()).toBe('gamepad');

    // Corrupt storage falls back cleanly to defaults
    storage.setItem('test.bindings.v1', '{broken-json');
    const store3 = createInputBindingStore({ key: 'test.bindings.v1', defaults, getStorage: () => storage });
    expect(store3.matchesKeyboard('recall', 'KeyE')).toBe(true);
  });
});
