import { createGameHost, type GameHost } from '@game-kit/core';
import {
  AUDIO_SERVICE,
  createAudioPlugin,
  type AudioEngine,
  type SynthHelpers,
} from '@game-kit/plugin-audio';
import {
  FEEL_SERVICE,
  createFeelPlugin,
  type FeedbackRecipe,
  type FeelService,
} from '@game-kit/plugin-feel';
import {
  TELEMETRY_SERVICE,
  createTelemetryPlugin,
  type TelemetryService,
} from '@game-kit/plugin-telemetry';
import type { RailBreachEvent } from '../core/types';
import { BRASS_THEME } from '../visual/themeAdapter';

type RailSfx = 'ram' | 'ricochet' | 'shockwave' | 'laser' | 'kill' | 'hurt' | 'clear';

const RECIPES: readonly FeedbackRecipe[] = [
  { kind: 'ram', cascadeStaggerMs: 80, cameraPulsePx: 4.5, audio: { sfxKey: 'ram', pitchJitter: 0.05 } },
  { kind: 'ricochet', cascadeStaggerMs: 85, hitstopMs: 42, cameraPulsePx: 6.5, lightPulseIntensity: 0.35, audio: { sfxKey: 'ricochet', comboScale: 'pentatonic' } },
  { kind: 'shockwave', cascadeStaggerMs: 90, hitstopMs: 58, cameraPulsePx: 9.5, lightPulseIntensity: 0.55, audio: { sfxKey: 'shockwave', comboScale: 'pentatonic' } },
  { kind: 'laser', cascadeStaggerMs: 85, cameraPulsePx: 5.5, lightPulseIntensity: 0.45, audio: { sfxKey: 'laser' } },
  { kind: 'kill', cascadeStaggerMs: 85, hitstopMs: 50, cameraPulsePx: 7.5, lightPulseIntensity: 0.45, audio: { sfxKey: 'kill', comboScale: 'pentatonic' } },
  { kind: 'hurt', hitstopMs: 55, cameraPulsePx: 10.5, lightPulseIntensity: 0.5, audio: { sfxKey: 'hurt' } },
  { kind: 'clear', lightPulseIntensity: 0.65, audio: { sfxKey: 'clear' } },
];

const EMPTY_ASSETS: Record<RailSfx, string> = {
  ram: '', ricochet: '', shockwave: '', laser: '', kill: '', hurt: '', clear: '',
};

// Weighted brass & enamel tabletop foley synthesis
function synthRailSfx(key: RailSfx, s: SynthHelpers): void {
  if (key === 'ram') {
    s.tone(0, 170, 92, 0.085, 'triangle', 0.14);
    s.noiseBurst(0.05, 'bandpass', 1100, 1.8, 0.09);
  } else if (key === 'ricochet') {
    // Crisp brass clack + harmonic ring
    s.tone(0, 520, 390, 0.06, 'triangle', 0.13);
    s.tone(0.015, 780, 1040, 0.09, 'sine', 0.09);
    s.noiseBurst(0.035, 'highpass', 1800, 1.4, 0.06);
  } else if (key === 'shockwave') {
    s.tone(0, 130, 52, 0.18, 'sawtooth', 0.14);
    s.tone(0.02, 260, 180, 0.14, 'triangle', 0.09);
    s.noiseBurst(0.14, 'lowpass', 650, 1.1, 0.12);
  } else if (key === 'laser') {
    s.tone(0, 820, 440, 0.13, 'sawtooth', 0.09);
    s.tone(0.01, 1240, 620, 0.08, 'sine', 0.06);
  } else if (key === 'kill') {
    // Shattering enamel piece + rising brass chime
    s.tone(0, 440, 660, 0.1, 'triangle', 0.12);
    s.tone(0.03, 660, 990, 0.12, 'sine', 0.1);
    s.noiseBurst(0.06, 'bandpass', 1600, 1.2, 0.07);
  } else if (key === 'hurt') {
    s.tone(0, 115, 58, 0.19, 'square', 0.13);
    s.noiseBurst(0.09, 'lowpass', 480, 1.0, 0.09);
  } else if (key === 'clear') {
    s.tone(0, 523, 659, 0.12, 'triangle', 0.11);
    s.tone(0.06, 659, 784, 0.12, 'sine', 0.1);
    s.tone(0.12, 784, 1046, 0.2, 'sine', 0.12);
  }
}

export interface RailPresentationHost {
  readonly host: GameHost;
  readonly feel: FeelService;
  readonly audio: AudioEngine;
  readonly telemetry: TelemetryService;
  dispatchEvent(ev: RailBreachEvent, chainIdx: number): void;
  tick(dtMs: number): void;
  isHitstopActive(): boolean;
  toggleMute(): boolean;
  dispose(): Promise<void>;
}

export async function createRailPresentationHost(
  hooks: { onShake: (px: number) => void; onFlash: (intensity: number, color: string) => void },
  telemetryEnabled: boolean,
): Promise<RailPresentationHost> {
  const host = createGameHost({ appId: 'rail-breach' });
  host.use(createAudioPlugin<RailSfx, 'play', never>({ assets: EMPTY_ASSETS, preloadOrder: [], initialScene: 'play', scenes: { play: { bgmKey: null } }, synthSfx: synthRailSfx }));
  host.use(createFeelPlugin({ recipes: RECIPES }));
  host.use(createTelemetryPlugin({ enabled: telemetryEnabled, gameId: 'rail-breach', coreActions: ['ram', 'pull'] }));
  await host.start();

  const audio = host.require(AUDIO_SERVICE);
  const feel = host.require(FEEL_SERVICE);
  const telemetry = host.require(TELEMETRY_SERVICE);

  feel.setPort({
    onCameraPulse(px, intensity) { hooks.onShake(px * intensity); },
    onLightPulse(intensity, token) {
      hooks.onFlash(intensity, token === 'alert' ? BRASS_THEME.alert : BRASS_THEME.accent);
    },
    onAudio(cue, stepIndex, intensity) {
      audio.playSfx(cue.sfxKey, {
        volume: Math.max(0.35, intensity) * 0.85,
        pitchJitter: cue.pitchJitter,
        comboStep: cue.comboScale ? stepIndex : undefined,
        comboScale: cue.comboScale,
      });
    },
  });

  return {
    host,
    feel,
    audio,
    telemetry,
    dispatchEvent(ev, chainIdx) {
      if (ev.type === 'ram_dash') feel.emit({ kind: 'ram', intensity: 0.8, stepIndex: chainIdx });
      else if (ev.type === 'shockwave') feel.emit({ kind: 'shockwave', intensity: 1, stepIndex: chainIdx });
      else if (ev.type === 'collision') feel.emit({ kind: 'ricochet', intensity: 0.85, stepIndex: chainIdx });
      else if (ev.type === 'laser_fire') feel.emit({ kind: 'laser', intensity: 0.8, stepIndex: chainIdx });
      else if (ev.type === 'enemy_killed') feel.emit({ kind: 'kill', intensity: 0.95, stepIndex: chainIdx });
      else if (ev.type === 'player_hit') feel.emit({ kind: 'hurt', intensity: 1, paletteToken: 'alert' });
      else if (ev.type === 'wave_cleared') feel.emit({ kind: 'clear', intensity: 0.9 });
    },
    tick(dtMs) { feel.tick(dtMs); },
    isHitstopActive() { return feel.hitstopRemainingMs > 0; },
    toggleMute() {
      const next = !audio.isMuted();
      audio.setMuted(next);
      return next;
    },
    dispose() { return host.dispose(); },
  };
}
