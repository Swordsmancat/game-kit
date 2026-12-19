import { createGameHost, type GameHost } from '@game-kit/core';
import {
  AUDIO_SERVICE,
  createAudioPlugin,
  type AudioEngine,
  type SynthHelpers,
} from '@game-kit/plugin-audio';
import {
  FEEL_SERVICE,
  createCountUp,
  createFeelPlugin,
  type CountUpInterpolator,
  type FeedbackRecipe,
  type FeelService,
} from '@game-kit/plugin-feel';
import {
  createTelemetryPlugin,
  TELEMETRY_SERVICE,
  type TelemetryService,
} from '@game-kit/plugin-telemetry';
import { isBossNodeKind, type GeoNodeKind, type MagStormDomainEvent, type StormPhase } from '../core/types';

export type MagStormSfxKey =
  | 'ore_break'
  | 'gold_break'
  | 'boss_break'
  | 'bit_pickup'
  | 'skill_buy'
  | 'run_launch'
  | 'run_end';

export type MagStormAudioScene = 'run' | 'tree' | 'won';

export interface PresentationHooks {
  onCameraPulse(impulsePx: number, intensity: number): void;
  onLightPulse(intensity: number, paletteToken?: string): void;
  onNodeBurst(x: number, y: number, kind: GeoNodeKind, chain: boolean): void;
}

const MAG_STORM_RECIPES: readonly FeedbackRecipe[] = [
  {
    kind: 'ore_break',
    cameraPulsePx: 3.2,
    lightPulseIntensity: 0.14,
    audio: { sfxKey: 'ore_break', volume: 0.85, pitchJitter: 0.05, comboScale: 'pentatonic' },
  },
  {
    kind: 'gold_break',
    hitstopMs: 28,
    cameraPulsePx: 6.0,
    lightPulseIntensity: 0.3,
    audio: { sfxKey: 'gold_break', volume: 0.95, pitchJitter: 0.03, comboScale: 'pentatonic', duckMusicScale: 0.72 },
  },
  {
    kind: 'boss_break',
    hitstopMs: 90,
    cameraPulsePx: 14.0,
    lightPulseIntensity: 0.65,
    audio: {
      sfxKey: 'boss_break',
      volume: 1.0,
      duckMusicScale: 0.35,
      lowpassCutoffHz: 620,
      lowpassDurationMs: 420,
    },
  },
  {
    kind: 'bit_pickup',
    audio: { sfxKey: 'bit_pickup', volume: 0.55, pitchJitter: 0.04, comboScale: 'pentatonic' },
  },
  {
    kind: 'skill_buy',
    lightPulseIntensity: 0.2,
    audio: { sfxKey: 'skill_buy', volume: 0.9, pitchJitter: 0.015, comboScale: 'pentatonic' },
  },
  {
    kind: 'run_launch',
    audio: { sfxKey: 'run_launch', volume: 0.85 },
  },
  {
    kind: 'run_end',
    audio: { sfxKey: 'run_end', volume: 0.8, duckMusicScale: 0.6 },
  },
];

const EMPTY_ASSETS: Readonly<Record<MagStormSfxKey, string>> = {
  ore_break: '',
  gold_break: '',
  boss_break: '',
  bit_pickup: '',
  skill_buy: '',
  run_launch: '',
  run_end: '',
};

function synthMagStormSfx(key: MagStormSfxKey, s: SynthHelpers): void {
  if (key === 'bit_pickup') {
    s.tone(0, 560, 880, 0.065, 'sine', 0.055);
    return;
  }
  if (key === 'ore_break') {
    s.noiseBurst(0.055, 'bandpass', 1450, 2.2, 0.06);
    s.tone(0, 240, 490, 0.095, 'triangle', 0.085);
    return;
  }
  if (key === 'gold_break') {
    s.noiseBurst(0.08, 'highpass', 1900, 1.6, 0.065);
    s.tone(0, 440, 880, 0.14, 'triangle', 0.095);
    s.tone(0.03, 660, 1320, 0.13, 'sine', 0.06);
    return;
  }
  if (key === 'boss_break') {
    s.noiseBurst(0.32, 'lowpass', 520, 1.2, 0.16);
    s.tone(0, 150, 48, 0.38, 'sawtooth', 0.12);
    s.tone(0.04, 320, 740, 0.32, 'triangle', 0.09);
    return;
  }
  if (key === 'skill_buy') {
    s.tone(0, 392, 587, 0.09, 'square', 0.045);
    s.tone(0.06, 587, 880, 0.12, 'triangle', 0.075);
    return;
  }
  if (key === 'run_launch') {
    s.noiseBurst(0.11, 'bandpass', 700, 1.5, 0.05);
    s.tone(0, 180, 520, 0.18, 'sawtooth', 0.06);
    return;
  }
  // run_end
  s.tone(0, 440, 260, 0.18, 'triangle', 0.07);
  s.tone(0.08, 293, 196, 0.22, 'sine', 0.06);
}

const RUN_BASS_NOTES = [65.4, 65.4, 73.4, 65.4, 82.4, 73.4, 65.4, 58.3];

function synthMagStormMusic(scene: MagStormAudioScene, step: number, s: SynthHelpers): void {
  if (scene === 'run') {
    const freq = RUN_BASS_NOTES[step % RUN_BASS_NOTES.length]!;
    s.tone(0, freq, freq * 0.99, 0.16, 'triangle', 0.032);
    if (step % 4 === 0) {
      s.noiseBurst(0.03, 'highpass', 3200, 2.0, 0.012);
    }
  } else if (scene === 'tree' && step % 2 === 0) {
    const freq = step % 4 === 0 ? 110 : 130.8;
    s.tone(0, freq, freq, 0.28, 'sine', 0.018);
  }
}

export interface MagStormPresentationHost {
  readonly host: GameHost;
  readonly feel: FeelService;
  readonly audio: AudioEngine;
  readonly telemetry: TelemetryService;
  readonly bitsCountUp: CountUpInterpolator;
  dispatchDomainEvents(events: readonly MagStormDomainEvent[]): void;
  emitRunLaunch(): void;
  setPhaseScene(phase: StormPhase): void;
  tick(dtMs: number): void;
  isHitstopActive(): boolean;
  toggleMute(): boolean;
  isMuted(): boolean;
  dispose(): Promise<void>;
}

export async function createMagStormPresentationHost(
  hooks: PresentationHooks,
  initialBits: number,
  telemetryEnabled = false,
): Promise<MagStormPresentationHost> {
  const host = createGameHost({ appId: 'mag-storm' });

  host.use(
    createAudioPlugin<MagStormSfxKey, MagStormAudioScene, never>({
      assets: EMPTY_ASSETS,
      preloadOrder: [],
      initialScene: 'run',
      scenes: {
        run: { bgmKey: null, synthStepMs: 240 },
        tree: { bgmKey: null, synthStepMs: 480 },
        won: { bgmKey: null, synthStepMs: 600 },
      },
      synthSfx: synthMagStormSfx,
      synthMusicStep: synthMagStormMusic,
    }),
  );
  host.use(createFeelPlugin({ recipes: MAG_STORM_RECIPES }));
  host.use(
    createTelemetryPlugin({
      enabled: telemetryEnabled,
      gameId: 'mag-storm',
      coreActions: ['overdrive_started', 'skill_bought', 'run_launch'],
    }),
  );
  await host.start();

  const audio = host.require(AUDIO_SERVICE);
  const feel = host.require(FEEL_SERVICE);
  const telemetry = host.require(TELEMETRY_SERVICE);
  const bitsCountUp = createCountUp(initialBits);

  let comboStep = 0;
  let comboDecayMs = 0;
  let lastBitSfxMs = -999;
  let clockMs = 0;

  feel.setPort({
    onCameraPulse(impulsePx, intensity) {
      hooks.onCameraPulse(impulsePx, intensity);
    },
    onLightPulse(intensity, paletteToken) {
      hooks.onLightPulse(intensity, paletteToken);
    },
    onAudio(cue, stepIndex, intensity) {
      if (cue.sfxKey === 'bit_pickup') {
        if (clockMs - lastBitSfxMs < 48) return;
        lastBitSfxMs = clockMs;
      }
      audio.playSfx(cue.sfxKey, {
        volume: (cue.volume ?? 0.8) * Math.max(0.4, intensity),
        pitchJitter: cue.pitchJitter,
        comboStep: stepIndex,
        comboScale: cue.comboScale,
      });
      if (cue.duckMusicScale !== undefined) {
        audio.duckMusic(cue.duckMusicScale, 160, 260);
      }
      if (cue.lowpassCutoffHz !== undefined) {
        audio.setLowpassDip(cue.lowpassCutoffHz, cue.lowpassDurationMs ?? 300);
      }
    },
  });

  return {
    host,
    feel,
    audio,
    telemetry,
    bitsCountUp,
    dispatchDomainEvents(events) {
      for (const ev of events) {
        if (ev.type === 'node_broken') {
          comboDecayMs = 650;
          const step = comboStep;
          comboStep = Math.min(12, comboStep + 1);
          hooks.onNodeBurst(ev.x, ev.y, ev.kind, ev.chain);
          if (isBossNodeKind(ev.kind)) {
            feel.emit({ kind: 'boss_break', intensity: 1, stepIndex: step, paletteToken: 'alert_reactor' });
            telemetry.record('boss_break', 'run', 'core');
          } else if (ev.kind === 'gold' || ev.kind === 'fusion') {
            feel.emit({ kind: 'gold_break', intensity: 0.9, stepIndex: step, paletteToken: 'accent_gold_ore' });
          } else {
            feel.emit({ kind: 'ore_break', intensity: ev.chain ? 0.8 : 0.65, stepIndex: step, paletteToken: 'actor_cyan_ore' });
          }
        } else if (ev.type === 'overdrive_started') {
          feel.emit({ kind: 'run_launch', intensity: 1, paletteToken: 'accent_gold_ore' });
          hooks.onLightPulse(0.45, 'accent_gold_ore');
          telemetry.record('overdrive_started', 'run', 'core');
        } else if (ev.type === 'sector_unlocked') {
          feel.emit({ kind: 'boss_break', intensity: 0.85, paletteToken: 'accent_gold_ore' });
          telemetry.record(`sector_unlocked_${ev.sector}`, 'run', 'milestone');
        } else if (ev.type === 'bit_collected') {
          comboDecayMs = 520;
          const step = comboStep;
          comboStep = Math.min(12, comboStep + 1);
          feel.emit({ kind: 'bit_pickup', intensity: 0.7, stepIndex: step });
        } else if (ev.type === 'skill_bought') {
          comboDecayMs = 700;
          const step = comboStep;
          comboStep = Math.min(10, comboStep + 1);
          feel.emit({ kind: 'skill_buy', intensity: 0.88, stepIndex: step, paletteToken: 'accent_gold_ore' });
          telemetry.record(`skill_bought:${ev.nodeId}`, 'tree', 'core');
        } else if (ev.type === 'run_finished') {
          feel.emit({ kind: 'run_end', intensity: 0.9 });
          telemetry.record('run_finished', 'run');
        }
      }
    },
    emitRunLaunch() {
      comboStep = 0;
      feel.emit({ kind: 'run_launch', intensity: 0.85 });
      telemetry.record('run_launch', 'run', 'core');
    },
    setPhaseScene(phase) {
      audio.setScene(phase);
    },
    tick(dtMs) {
      clockMs += dtMs;
      if (comboDecayMs > 0) {
        comboDecayMs -= dtMs;
        if (comboDecayMs <= 0) comboStep = 0;
      }
      feel.tick(dtMs);
      bitsCountUp.tick(dtMs);
    },
    isHitstopActive() {
      return feel.hitstopRemainingMs > 0;
    },
    toggleMute() {
      const next = !audio.isMuted();
      audio.setMuted(next);
      return next;
    },
    isMuted() {
      return audio.isMuted();
    },
    dispose() {
      return host.dispose();
    },
  };
}
