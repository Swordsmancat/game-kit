import { describe, expect, it, vi } from 'vitest';
import { createGameHost } from '@game-kit/core';
import {
  AUDIO_SERVICE,
  TonePlayer,
  createAudioEngine,
  createAudioPlugin,
  createSoundBurstLimiter,
  gainLevelsFromSettings,
  mergedGainScale,
  type SoundAudioBuffer,
  type SoundContextLike,
  type SoundGainNode,
  type SoundOscNode,
  type SoundParam,
} from '@game-kit/plugin-audio';

function createFakeAudioContext(options: { failDecode?: boolean } = {}) {
  const createdOscs: SoundOscNode[] = [];
  const startedBuffers: Array<{ buffer: unknown; loop: boolean }> = [];
  const stoppedBuffers: unknown[] = [];
  const makeParam = (): SoundParam => ({
    value: 1,
    setValueAtTime(v) {
      this.value = v;
    },
    linearRampToValueAtTime(v) {
      this.value = v;
    },
    exponentialRampToValueAtTime(v) {
      this.value = v;
    },
    setTargetAtTime(v) {
      this.value = v;
    },
  });

  const ctx: SoundContextLike = {
    currentTime: 0,
    sampleRate: 44100,
    state: 'running',
    destination: {},
    async resume() {},
    async close() {},
    createOscillator() {
      const osc: SoundOscNode = {
        type: 'sine',
        frequency: makeParam(),
        connect() {},
        start() {},
        stop() {},
      };
      createdOscs.push(osc);
      return osc;
    },
    createGain(): SoundGainNode {
      return { gain: makeParam(), connect() {} };
    },
    createBuffer(_ch, len): SoundAudioBuffer {
      const data = new Float32Array(len);
      return { getChannelData: () => data };
    },
    createBufferSource() {
      const src = {
        buffer: null as unknown,
        loop: false,
        playbackRate: makeParam(),
        connect() {},
        start() {
          startedBuffers.push({ buffer: src.buffer, loop: src.loop });
        },
        stop() { stoppedBuffers.push(src.buffer); },
      };
      return src;
    },
    async decodeAudioData() {
      if (options.failDecode) throw new Error('corrupt audio');
      return { getChannelData: () => new Float32Array(16) };
    },
  };

  return { ctx, createdOscs, startedBuffers, stoppedBuffers };
}

describe('@game-kit/plugin-audio', () => {
  it('retires decoded loops when switching tracks and entering silence', async () => {
    const fake = createFakeAudioContext();
    const engine = createAudioEngine({ assets: { a: '/a', b: '/b' }, createContext: () => fake.ctx,
      scenes: { first: { bgmKey: 'a' }, second: { bgmKey: 'b' }, quiet: { bgmKey: null } },
      fetchAsset: async () => new ArrayBuffer(8) });
    engine.unlockFromGesture();
    await Promise.all([engine.preloadAsset('a'), engine.preloadAsset('b')]);
    engine.setScene('first');
    engine.setScene('second');
    expect(fake.stoppedBuffers).toEqual([fake.startedBuffers[0]!.buffer]);
    engine.setScene('quiet');
    expect(fake.stoppedBuffers).toEqual(fake.startedBuffers.map(s => s.buffer));
    engine.destroy();
    expect(fake.stoppedBuffers).toHaveLength(2);
  });

  it('keeps a suspended synth paused and resumes just one timer', () => {
    vi.useFakeTimers();
    const { ctx } = createFakeAudioContext();
    const step = vi.fn();
    let state = 'running';
    const engine = createAudioEngine({ assets: {}, initialScene: 'home', scenes: { home: { synthStepMs: 100 } },
      synthMusicStep: step, createContext: () => ({ ...ctx, get state() { return state; },
        suspend() { state = 'suspended'; }, resume() { state = 'running'; } }) });
    try {
      engine.unlockFromGesture();
      engine.suspend();
      vi.advanceTimersByTime(450);
      expect(state).toBe('suspended');
      expect(step).toHaveBeenCalledTimes(1);
      engine.resume();
      engine.resume();
      vi.advanceTimersByTime(210);
      expect(state).toBe('running');
      expect(step).toHaveBeenCalledTimes(4);
    } finally { engine.destroy(); vi.useRealTimers(); }
  });

  it('calls ctx.resume() when resuming a synth scene on a stateless mini-game context', () => {
    vi.useFakeTimers();
    const { ctx } = createFakeAudioContext();
    const step = vi.fn();
    const suspendSpy = vi.fn();
    const resumeSpy = vi.fn();
    const statelessCtx: SoundContextLike = {
      ...ctx,
      state: undefined,
      suspend: suspendSpy,
      resume: resumeSpy,
    };
    const engine = createAudioEngine({
      assets: {},
      initialScene: 'home',
      scenes: { home: { synthStepMs: 100 } },
      synthMusicStep: step,
      createContext: () => statelessCtx,
    });
    try {
      engine.unlockFromGesture();
      expect(step).toHaveBeenCalledTimes(1);
      engine.suspend();
      expect(suspendSpy).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(300);
      expect(step).toHaveBeenCalledTimes(1);
      engine.resume();
      expect(resumeSpy).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(110);
      expect(step).toHaveBeenCalledTimes(3);
    } finally { engine.destroy(); vi.useRealTimers(); }
  });

  it('keeps the immediate attack, pitch floor and delay of lightweight cues', () => {
    const fake = createFakeAudioContext();
    const osc = fake.ctx.createOscillator();
    const gain = fake.ctx.createGain();
    const attack = vi.spyOn(gain.gain, 'setValueAtTime');
    const end = vi.spyOn(osc.frequency, 'exponentialRampToValueAtTime');
    const play = new TonePlayer(() => ({ ...fake.ctx, createOscillator: () => osc, createGain: () => gain }));
    play.unlock();
    play.tone(80, 20, 0.25, 'square', 0.3, 0.125);
    play.setMuted(true);
    play.tone(120, 80, 0.5, 'triangle', 0.1);
    expect(attack).toHaveBeenCalledExactlyOnceWith(0.3, 0.125);
    expect(end).toHaveBeenCalledExactlyOnceWith(30, 0.375);
    expect(osc.type).toBe('square');
    play.dispose();
  });
  it('computes muted/unmuted bus gains and limits high-frequency FX bursts with logarithmic merging', () => {
    expect(gainLevelsFromSettings({ masterVolume: 80, musicVolume: 50, sfxVolume: 100, muted: false })).toEqual({
      master: 0.8,
      music: 0.5,
      sfx: 1,
    });
    expect(gainLevelsFromSettings({ masterVolume: 80, musicVolume: 50, sfxVolume: 100, muted: true }).master).toBe(0);
    expect(mergedGainScale(1)).toBe(1);
    expect(mergedGainScale(4)).toBeCloseTo(1.7, 3);
    expect(mergedGainScale(1000)).toBe(2.2);

    const limiter = createSoundBurstLimiter<'hit' | 'boom' | 'spark'>({
      windowMs: 100,
      maxPerWindow: 2,
      ignoredKinds: ['spark'],
      perKind: { boom: { windowMs: 300, maxPerWindow: 1 } },
    });

    const first = limiter.submit(['hit', 'hit', 'hit', 'boom', 'spark'], 1000);
    expect(first).toHaveLength(2);
    expect(first.find((t) => t.kind === 'hit')?.count).toBe(3);

    // boom is capped at 1 per 300ms; hit allows 2 per 100ms
    const second = limiter.submit(['hit', 'boom'], 1050);
    expect(second.map((t) => t.kind)).toEqual(['hit']);

    // third hit within 100ms is dropped
    expect(limiter.submit(['hit'], 1080)).toEqual([]);

    // after window passes, both hit and boom trigger again
    expect(limiter.submit(['hit', 'boom'], 1350).map((t) => t.kind)).toEqual(['hit', 'boom']);
  });

  it('plays decoded samples when available and seamlessly falls back to synth when decode fails', async () => {
    const fake = createFakeAudioContext({ failDecode: true });
    const synthSfx = vi.fn((_key, synth) => {
      synth.tone(0, 440, 220, 0.1, 'sine', 0.1);
    });
    const synthFx = vi.fn((_trig, synth) => {
      synth.tone(0, 120, 60, 0.08, 'triangle', 0.1);
    });

    const engine = createAudioEngine({
      assets: { click: '/click.aud', bgm: '/bgm.aud', hit: '/hit.aud' },
      scenes: { menu: { bgmKey: 'bgm', synthStepMs: 500 }, silent: { bgmKey: null } },
      fxAssetFor: (kind: 'melee') => (kind === 'melee' ? 'hit' : null),
      synthSfx,
      synthFx,
      createContext: () => fake.ctx,
      fetchAsset: async () => new ArrayBuffer(8),
    });

    engine.unlockFromGesture();
    expect(await engine.preloadAsset('click')).toBe(false);
    engine.playSfx('click');
    expect(synthSfx).toHaveBeenCalledTimes(1);
    expect(fake.createdOscs).toHaveLength(1);
    expect(engine.sfxPlayedWithin(1000)).toBe(true);

    engine.playFxBatch(['melee', 'melee'], 100);
    expect(synthFx).toHaveBeenCalledTimes(1);

    // Now test decoded sample playback path
    const okFake = createFakeAudioContext({ failDecode: false });
    const okSynth = vi.fn();
    const okEngine = createAudioEngine({
      assets: { click: '/click.aud', bgm: '/bgm.aud', amb: '/amb.aud' },
      scenes: { prep: { bgmKey: 'bgm' } },
      synthSfx: okSynth,
      createContext: () => okFake.ctx,
      fetchAsset: async () => new ArrayBuffer(8),
    });

    okEngine.unlockFromGesture();
    expect(await okEngine.preloadAsset('click')).toBe(true);
    expect(okEngine.isDecoded('click')).toBe(true);
    okEngine.playSfx('click');
    expect(okSynth).not.toHaveBeenCalled();
    expect(okFake.startedBuffers.length).toBeGreaterThanOrEqual(1);

    okEngine.setScene('prep');
    expect(await okEngine.preloadAsset('bgm')).toBe(true);
    expect(okFake.startedBuffers.some((b) => b.loop)).toBe(true);

    okEngine.setMuted(true);
    expect(okEngine.isMuted()).toBe(true);
    engine.destroy();
    okEngine.destroy();
  });

  it('integrates with GameHost via createAudioPlugin and disposes cleanly', async () => {
    const fake = createFakeAudioContext();
    const closeSpy = vi.spyOn(fake.ctx, 'close');

    const host = createGameHost({ appId: 'audio-host-test', hostBridge: null, storage: null }).use(
      createAudioPlugin({
        assets: { ping: '/ping.aud' },
        autoUnlockOnGesture: false,
        createContext: () => fake.ctx,
        fetchAsset: async () => new ArrayBuffer(4),
      }),
    );

    await host.start();
    const audio = host.require(AUDIO_SERVICE);
    audio.unlockFromGesture();
    expect(audio.getSettings().masterVolume).toBe(80);
    await host.dispose();
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it('supports mini-game tt.getAudioContext(), sync resume/suspend/close, restricted SoundParam, and loop onended fallback', async () => {
    let resumeCalls = 0;
    let suspendCalls = 0;
    let closeCalls = 0;
    let oscStarts = 0;
    const createdSources: Array<{ loop: boolean; onended?: (() => void) | null; starts: number }> = [];

    // Minimal mini-game AudioParam: no exponentialRampToValueAtTime, no setTargetAtTime
    const makeMiniParam = (): SoundParam => ({
      value: 1,
      setValueAtTime(v) {
        this.value = v;
      },
      linearRampToValueAtTime(v) {
        this.value = v;
      },
    });

    const miniCtx: SoundContextLike & { state: string } = {
      currentTime: 0,
      sampleRate: 44100,
      state: 'suspended',
      destination: {},
      resume() {
        resumeCalls++;
        miniCtx.state = 'running';
      },
      suspend() {
        suspendCalls++;
        miniCtx.state = 'suspended';
      },
      close() {
        closeCalls++;
      },
      createOscillator() {
        return {
          type: 'sine',
          frequency: makeMiniParam(),
          connect() {},
          start() {
            oscStarts++;
          },
          stop() {},
        };
      },
      createGain() {
        return { gain: makeMiniParam(), connect() {} };
      },
      createBufferSource() {
        const rec = { loop: false, onended: null as (() => void) | null, starts: 0 };
        createdSources.push(rec);
        return {
          buffer: null,
          get loop() {
            return rec.loop;
          },
          set loop(v: boolean) {
            rec.loop = v;
          },
          get onended() {
            return rec.onended;
          },
          set onended(fn: (() => void) | null | undefined) {
            rec.onended = fn ?? null;
          },
          connect() {},
          start() {
            rec.starts++;
          },
          stop() {},
        };
      },
      async decodeAudioData() {
        return { getChannelData: () => new Float32Array(16) };
      },
    };

    const hooks: { touch?: () => void; hide?: () => void; show?: () => void } = {};
    const offTouch = vi.fn();
    const offHide = vi.fn();
    const offShow = vi.fn();
    const root = globalThis as Record<string, unknown>;
    const prevTt = root['tt'];
    root['tt'] = {
      createCanvas: () => ({}),
      getAudioContext: () => miniCtx,
      onTouchStart: (cb: () => void) => {
        hooks.touch = cb;
      },
      offTouchStart: offTouch,
      onHide: (cb: () => void) => {
        hooks.hide = cb;
      },
      offHide,
      onShow: (cb: () => void) => {
        hooks.show = cb;
      },
      offShow,
    };

    try {
      const host = createGameHost({ appId: 'douyin-audio-test', hostBridge: null, storage: null }).use(
        createAudioPlugin({
          assets: { click: '/click.aud', bgm: '/bgm.aud' },
          scenes: { prep: { bgmKey: 'bgm' } },
          initialScene: 'prep',
          synthSfx: (_key, synth) => {
            synth.tone(0, 540, 680, 0.06, 'triangle', 0.12);
          },
          fetchAsset: async (url) => (url === '/bgm.aud' ? new ArrayBuffer(8) : null),
        }),
      );

      await host.start();
      const audio = host.require(AUDIO_SERVICE);

      // Gesture via tt.onTouchStart unlocks and calls sync resume()
      hooks.touch?.();
      expect(audio.isUnlocked()).toBe(true);
      expect(resumeCalls).toBeGreaterThanOrEqual(1);
      expect(miniCtx.state).toBe('running');

      // SFX falls back to synth using restricted SoundParam without throwing
      audio.playSfx('click');
      expect(oscStarts).toBe(1);

      // BGM preload & onended loop restart fallback
      expect(await audio.preloadAsset('bgm')).toBe(true);
      expect(createdSources.length).toBe(1);
      createdSources[0]!.onended?.();
      expect(createdSources.length).toBe(2);

      // Background/foreground lifecycle via tt.onHide / tt.onShow
      hooks.hide?.();
      expect(suspendCalls).toBe(1);
      expect(miniCtx.state).toBe('suspended');
      hooks.show?.();
      expect(miniCtx.state).toBe('running');

      await host.dispose();
      expect(closeCalls).toBe(1);
      expect(offTouch).toHaveBeenCalledTimes(1);
      expect(offHide).toHaveBeenCalledTimes(1);
      expect(offShow).toHaveBeenCalledTimes(1);
    } finally {
      if (prevTt === undefined) delete root['tt'];
      else root['tt'] = prevTt;
    }
  });
});
