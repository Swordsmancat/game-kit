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
import type { RailBreachV1Event } from '../core/types';

type V1Sfx = 'ram' | 'ricochet' | 'shockwave' | 'laser' | 'kill' | 'hurt' | 'clear';

const RECIPES: readonly FeedbackRecipe[] = [
  { kind: 'ram', cascadeStaggerMs: 85, cameraPulsePx: 4, audio: { sfxKey: 'ram', pitchJitter: 0.05 } },
  { kind: 'ricochet', cascadeStaggerMs: 85, hitstopMs: 45, cameraPulsePx: 6, lightPulseIntensity: 0.4, audio: { sfxKey: 'ricochet', comboScale: 'pentatonic' } },
  { kind: 'shockwave', cascadeStaggerMs: 85, hitstopMs: 60, cameraPulsePx: 9, lightPulseIntensity: 0.65, audio: { sfxKey: 'shockwave', comboScale: 'pentatonic' } },
  { kind: 'laser', cascadeStaggerMs: 85, cameraPulsePx: 5, lightPulseIntensity: 0.5, audio: { sfxKey: 'laser' } },
  { kind: 'kill', cascadeStaggerMs: 85, hitstopMs: 55, cameraPulsePx: 7, lightPulseIntensity: 0.55, audio: { sfxKey: 'kill', comboScale: 'pentatonic' } },
  { kind: 'hurt', hitstopMs: 50, cameraPulsePx: 10, lightPulseIntensity: 0.5, audio: { sfxKey: 'hurt' } },
  { kind: 'clear', lightPulseIntensity: 0.7, audio: { sfxKey: 'clear' } },
];

const EMPTY_ASSETS: Record<V1Sfx, string> = {
  ram: '', ricochet: '', shockwave: '', laser: '', kill: '', hurt: '', clear: '',
};

function synthV1Sfx(key: V1Sfx, s: SynthHelpers): void {
  if (key === 'ram') { s.tone(0, 150, 95, 0.09, 'sawtooth', 0.12); s.noiseBurst(0.06, 'bandpass', 900, 1.5, 0.08); }
  else if (key === 'ricochet') { s.tone(0, 330, 520, 0.08, 'triangle', 0.12); s.tone(0.02, 495, 740, 0.07, 'sine', 0.09); }
  else if (key === 'shockwave') { s.tone(0, 120, 55, 0.16, 'sawtooth', 0.14); s.noiseBurst(0.14, 'lowpass', 600, 1.2, 0.12); }
  else if (key === 'laser') { s.tone(0, 740, 420, 0.12, 'sawtooth', 0.09); }
  else if (key === 'kill') { s.tone(0, 440, 660, 0.1, 'triangle', 0.11); s.tone(0.03, 660, 990, 0.1, 'sine', 0.09); }
  else if (key === 'hurt') { s.tone(0, 110, 60, 0.18, 'square', 0.13); }
  else if (key === 'clear') { s.tone(0, 523, 659, 0.12, 'triangle', 0.1); s.tone(0.06, 659, 1046, 0.18, 'sine', 0.11); }
}

export interface V1PresentationHost {
  readonly host: GameHost;
  readonly feel: FeelService;
  readonly audio: AudioEngine;
  readonly telemetry: TelemetryService;
  dispatchEvents(events: readonly RailBreachV1Event[]): void;
  tick(dtMs: number): void;
  toggleMute(): boolean;
  dispose(): Promise<void>;
}

export async function createV1PresentationHost(
  hooks: { onShake: (px: number) => void; onFlash: (intensity: number, color: string) => void },
  telemetryEnabled: boolean,
): Promise<V1PresentationHost> {
  const host = createGameHost({ appId: 'rail-breach-v1' });
  host.use(createAudioPlugin<V1Sfx, 'play', never>({ assets: EMPTY_ASSETS, preloadOrder: [], initialScene: 'play', scenes: { play: { bgmKey: null } }, synthSfx: synthV1Sfx }));
  host.use(createFeelPlugin({ recipes: RECIPES }));
  host.use(createTelemetryPlugin({ enabled: telemetryEnabled, gameId: 'rail-breach-v1', coreActions: ['ram', 'pull'] }));
  await host.start();

  const audio = host.require(AUDIO_SERVICE);
  const feel = host.require(FEEL_SERVICE);
  const telemetry = host.require(TELEMETRY_SERVICE);

  feel.setPort({
    onCameraPulse(px, intensity) { hooks.onShake(px * intensity); },
    onLightPulse(intensity, token) { hooks.onFlash(intensity, token === 'alert' ? '#e6492d' : '#f0b429'); },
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
    dispatchEvents(events) {
      let chainIdx = 0;
      for (const ev of events) {
        if (ev.type === 'ram_dash') feel.emit({ kind: 'ram', intensity: 0.8, stepIndex: chainIdx++ });
        else if (ev.type === 'shockwave') feel.emit({ kind: 'shockwave', intensity: 1, stepIndex: chainIdx++ });
        else if (ev.type === 'collision') feel.emit({ kind: 'ricochet', intensity: 0.85, stepIndex: chainIdx++ });
        else if (ev.type === 'laser_fire') feel.emit({ kind: 'laser', intensity: 0.8, stepIndex: chainIdx++ });
        else if (ev.type === 'enemy_killed') feel.emit({ kind: 'kill', intensity: 0.95, stepIndex: chainIdx++ });
        else if (ev.type === 'player_hit') feel.emit({ kind: 'hurt', intensity: 1, paletteToken: 'alert' });
        else if (ev.type === 'wave_cleared') feel.emit({ kind: 'clear', intensity: 0.9 });
      }
    },
    tick(dtMs) { feel.tick(dtMs); },
    toggleMute() {
      const next = !audio.isMuted();
      audio.setMuted(next);
      return next;
    },
    dispose() { return host.dispose(); },
  };
}
