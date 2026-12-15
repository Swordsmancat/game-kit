import { describe, expect, it, vi } from 'vitest';
import { createGameHost } from '@game-kit/core';
import {
  AUDIO_SERVICE,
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
        stop() {},
      };
      return src;
    },
    async decodeAudioData() {
      if (options.failDecode) throw new Error('corrupt audio');
      return { getChannelData: () => new Float32Array(16) };
    },
  };

  return { ctx, createdOscs, startedBuffers };
}

describe('@game-kit/plugin-audio', () => {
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
});
