import { describe, expect, it, vi } from 'vitest';
import { createGameHost } from '@game-kit/core';
import {
  computeComboPitchRate,
  createAudioEngine,
  type SoundContextLike,
  type SoundFilterNode,
  type SoundGainNode,
  type SoundOscNode,
} from '@game-kit/plugin-audio';
import {
  createCountUp,
  createFeelBus,
  createFeelPlugin,
  FEEL_SERVICE,
  type DispatchedFeedback,
} from '@game-kit/plugin-feel';

function makeFakeAudioContext(withBiquad: boolean): {
  ctx: SoundContextLike;
  gains: SoundGainNode[];
  filters: SoundFilterNode[];
  oscFreqs: number[];
} {
  const gains: SoundGainNode[] = [];
  const filters: SoundFilterNode[] = [];
  const oscFreqs: number[] = [];
  const makeParam = (initial = 0) => {
    const param = {
      value: initial,
      setValueAtTime(v: number) {
        param.value = v;
      },
      linearRampToValueAtTime(v: number) {
        param.value = v;
      },
      exponentialRampToValueAtTime(v: number) {
        param.value = v;
      },
      setTargetAtTime(v: number) {
        param.value = v;
      },
    };
    return param;
  };
  const ctx: SoundContextLike = {
    currentTime: 0,
    sampleRate: 44100,
    state: 'running',
    destination: {},
    resume() {
      return Promise.resolve();
    },
    createGain() {
      const g: SoundGainNode = { gain: makeParam(1), connect() {} };
      gains.push(g);
      return g;
    },
    createOscillator() {
      const freq = makeParam(440);
      const osc: SoundOscNode = {
        type: 'triangle',
        frequency: freq,
        connect() {},
        start() {
          oscFreqs.push(freq.value);
        },
        stop() {},
      };
      return osc;
    },
    ...(withBiquad
      ? {
          createBiquadFilter() {
            const f: SoundFilterNode = {
              type: 'lowpass',
              frequency: makeParam(20000),
              Q: makeParam(0.7),
              connect() {},
            };
            filters.push(f);
            return f;
          },
        }
      : {}),
  };
  return { ctx, gains, filters, oscFreqs };
}

describe('@game-kit/plugin-feel & audio ceiling upgrades', () => {
  it('schedules staggered cascades, routes audio/camera/light ports, and respects reducedMotion', () => {
    const dispatched: DispatchedFeedback[] = [];
    const audioCalls: { key: string; step: number }[] = [];
    const cameraCalls: number[] = [];
    const lightCalls: number[] = [];
    const hitstops: number[] = [];

    const bus = createFeelBus({
      recipes: [
        {
          kind: 'chain_step',
          cascadeStaggerMs: 80,
          hitstopMs: 35,
          cameraPulsePx: 4,
          lightPulseIntensity: 0.3,
          audio: { sfxKey: 'buy', comboScale: 'pentatonic' },
        },
      ],
      port: {
        onFeedback: (d) => dispatched.push(d),
        onAudio: (cue, step) => audioCalls.push({ key: cue.sfxKey, step }),
        onCameraPulse: (px) => cameraCalls.push(px),
        onLightPulse: (intensity) => lightCalls.push(intensity),
        onHitstop: (ms) => hitstops.push(ms),
      },
    });

    bus.emitCascade([
      { kind: 'chain_step', sourceId: 'a' },
      { kind: 'chain_step', sourceId: 'b' },
      { kind: 'chain_step', sourceId: 'c' },
    ]);
    expect(dispatched).toHaveLength(1);
    expect(bus.pendingCascadeCount).toBe(2);
    expect(bus.hitstopRemainingMs).toBe(35);

    bus.tick(80);
    expect(dispatched).toHaveLength(2);
    expect(audioCalls.map((c) => c.step)).toEqual([0, 1]);

    const flushed = bus.skipCascade();
    expect(flushed).toBe(1);
    expect(bus.pendingCascadeCount).toBe(0);
    expect(audioCalls.map((c) => c.step)).toEqual([0, 1, 2]);
    expect(cameraCalls).toHaveLength(3);
    expect(lightCalls).toHaveLength(3);
    expect(hitstops).toHaveLength(3);

    // Under reducedMotion, audio and onFeedback still fire, while camera/light/hitstop are suppressed.
    bus.setReducedMotion(true);
    expect(bus.hitstopRemainingMs).toBe(0);
    bus.emit({ kind: 'chain_step', stepIndex: 3 });
    expect(audioCalls).toHaveLength(4);
    expect(cameraCalls).toHaveLength(3);
    expect(lightCalls).toHaveLength(3);
    expect(hitstops).toHaveLength(3);
  });

  it('smoothly interpolates countUp values and supports skip()', () => {
    const counter = createCountUp(10);
    counter.setTarget(110, 200, 50);
    expect(counter.getState().pulsing).toBe(true);
    const mid = counter.tick(100);
    expect(mid.active).toBe(true);
    expect(mid.current).toBeGreaterThan(60);
    expect(mid.current).toBeLessThan(110);
    const done = counter.skip();
    expect(done.current).toBe(110);
    expect(done.active).toBe(false);
    expect(done.pulsing).toBe(false);
  });

  it('registers FEEL_SERVICE via GameHost and cleans up on dispose', async () => {
    const host = createGameHost({ appId: 'test.feel' }).use(createFeelPlugin());
    await host.start();
    const feel = host.require(FEEL_SERVICE);
    feel.emitCascade([{ kind: 'x' }, { kind: 'y' }], 100);
    expect(feel.pendingCascadeCount).toBe(1);
    await host.dispose();
    expect(feel.pendingCascadeCount).toBe(0);
  });

  it('scales combo pitch, ducks music, and degrades lowpass dip cleanly when BiquadFilter is absent', () => {
    expect(computeComboPitchRate(0, 'pentatonic')).toBeCloseTo(1, 5);
    expect(computeComboPitchRate(5, 'pentatonic')).toBeCloseTo(2, 5);

    vi.useFakeTimers();
    try {
      // 1. Web Audio context with BiquadFilterNode
      const web = makeFakeAudioContext(true);
      const webAudio = createAudioEngine({
        assets: { hit: '' },
        createContext: () => web.ctx,
        synthSfx: (_key, synth) => synth.tone(0, 400, 400, 0.05, 'triangle', 0.1),
      });
      webAudio.unlockFromGesture();
      webAudio.playSfx('hit', { comboStep: 0, comboScale: 'pentatonic' });
      webAudio.playSfx('hit', { comboStep: 5, comboScale: 'pentatonic' });
      expect(web.oscFreqs[0]).toBeCloseTo(400, 1);
      expect(web.oscFreqs[1]).toBeCloseTo(800, 1);

      webAudio.setLowpassDip(850, 120);
      expect(web.filters).toHaveLength(1);
      expect(web.filters[0]!.frequency.value).toBe(850);
      vi.advanceTimersByTime(150);
      expect(web.filters[0]!.frequency.value).toBe(20000);
      webAudio.destroy();

      // 2. Degraded mini-game context without BiquadFilterNode: falls back to duckMusic without throwing
      const mini = makeFakeAudioContext(false);
      const miniAudio = createAudioEngine({
        assets: { hit: '' },
        createContext: () => mini.ctx,
      });
      miniAudio.unlockFromGesture();
      expect(mini.filters).toHaveLength(0);
      const duckGain = mini.gains[2]!; // master, music, musicDuck, sfx
      miniAudio.setLowpassDip(850, 100);
      expect(duckGain.gain.value).toBeCloseTo(0.7, 3);
      vi.advanceTimersByTime(150);
      expect(duckGain.gain.value).toBe(1);
      miniAudio.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
