import { createGameHost, type GameHost } from '@game-kit/core';
import { AUDIO_SERVICE, createAudioPlugin, type AudioEngine, type SynthHelpers } from '@game-kit/plugin-audio';
import { FEEL_SERVICE, createFeelPlugin, type FeedbackRecipe, type FeelService } from '@game-kit/plugin-feel';
import { TELEMETRY_SERVICE, createTelemetryPlugin, type TelemetryService } from '@game-kit/plugin-telemetry';
import type { RailBreachV3Event } from '../core/types';

type V3Sfx = 'slot' | 'laser' | 'blast' | 'kill' | 'hurt' | 'clear';

const RECIPES: readonly FeedbackRecipe[] = [
  { kind: 'slot', cascadeStaggerMs: 85, cameraPulsePx: 2, audio: { sfxKey: 'slot', comboScale: 'pentatonic' } },
  { kind: 'laser', cascadeStaggerMs: 85, cameraPulsePx: 5, lightPulseIntensity: 0.45, audio: { sfxKey: 'laser' } },
  { kind: 'blast', cascadeStaggerMs: 85, hitstopMs: 65, cameraPulsePx: 11, lightPulseIntensity: 0.75, audio: { sfxKey: 'blast', comboScale: 'pentatonic' } },
  { kind: 'kill', cascadeStaggerMs: 85, hitstopMs: 50, cameraPulsePx: 6, lightPulseIntensity: 0.5, audio: { sfxKey: 'kill', comboScale: 'pentatonic' } },
  { kind: 'hurt', hitstopMs: 50, cameraPulsePx: 10, lightPulseIntensity: 0.55, audio: { sfxKey: 'hurt' } },
  { kind: 'clear', lightPulseIntensity: 0.7, audio: { sfxKey: 'clear' } },
];

const EMPTY_ASSETS: Record<V3Sfx, string> = { slot: '', laser: '', blast: '', kill: '', hurt: '', clear: '' };

function synthV3Sfx(key: V3Sfx, s: SynthHelpers): void {
  if (key === 'slot') { s.tone(0, 360, 480, 0.06, 'sine', 0.08); }
  else if (key === 'laser') { s.tone(0, 740, 400, 0.12, 'sawtooth', 0.1); }
  else if (key === 'blast') { s.noiseBurst(0.2, 'lowpass', 520, 1.1, 0.15); s.tone(0, 130, 45, 0.22, 'sawtooth', 0.14); }
  else if (key === 'kill') { s.tone(0, 440, 780, 0.1, 'triangle', 0.11); }
  else if (key === 'hurt') { s.tone(0, 110, 55, 0.18, 'square', 0.13); }
  else if (key === 'clear') { s.tone(0, 523, 1046, 0.18, 'triangle', 0.11); }
}

export interface V3PresentationHost {
  readonly host: GameHost;
  readonly feel: FeelService;
  readonly audio: AudioEngine;
  readonly telemetry: TelemetryService;
  dispatchEvents(events: readonly RailBreachV3Event[]): void;
  tick(dtMs: number): void;
  toggleMute(): boolean;
  dispose(): Promise<void>;
}

export async function createV3PresentationHost(
  hooks: { onShake: (px: number) => void; onFlash: (intensity: number, color: string) => void },
  telemetryEnabled: boolean,
): Promise<V3PresentationHost> {
  const host = createGameHost({ appId: 'rail-breach-v3' });
  host.use(createAudioPlugin<V3Sfx, 'play', never>({ assets: EMPTY_ASSETS, preloadOrder: [], initialScene: 'play', scenes: { play: { bgmKey: null } }, synthSfx: synthV3Sfx }));
  host.use(createFeelPlugin({ recipes: RECIPES }));
  host.use(createTelemetryPlugin({ enabled: telemetryEnabled, gameId: 'rail-breach-v3', coreActions: ['swap_slots', 'execute_timeline'] }));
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
        comboStep: cue.comboScale ? stepIndex : undefined,
        comboScale: cue.comboScale,
      });
    },
  });

  return {
    host, feel, audio, telemetry,
    dispatchEvents(events) {
      let idx = 0;
      for (const ev of events) {
        if (ev.type === 'slot_act') feel.emit({ kind: 'slot', intensity: 0.6, stepIndex: idx++ });
        else if (ev.type === 'laser_fire') feel.emit({ kind: 'laser', intensity: 0.85, stepIndex: idx++ });
        else if (ev.type === 'bomber_blast') feel.emit({ kind: 'blast', intensity: 1, stepIndex: idx++, paletteToken: 'alert' });
        else if (ev.type === 'enemy_killed') feel.emit({ kind: 'kill', intensity: 0.9, stepIndex: idx++ });
        else if (ev.type === 'player_hit') feel.emit({ kind: 'hurt', intensity: 1, paletteToken: 'alert' });
        else if (ev.type === 'wave_cleared') feel.emit({ kind: 'clear', intensity: 0.9 });
      }
    },
    tick(dtMs) { feel.tick(dtMs); },
    toggleMute() { const next = !audio.isMuted(); audio.setMuted(next); return next; },
    dispose() { return host.dispose(); },
  };
}
