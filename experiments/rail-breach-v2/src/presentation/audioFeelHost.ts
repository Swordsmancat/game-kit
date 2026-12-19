import { createGameHost, type GameHost } from '@game-kit/core';
import { AUDIO_SERVICE, createAudioPlugin, type AudioEngine, type SynthHelpers } from '@game-kit/plugin-audio';
import { FEEL_SERVICE, createFeelPlugin, type FeedbackRecipe, type FeelService } from '@game-kit/plugin-feel';
import { TELEMETRY_SERVICE, createTelemetryPlugin, type TelemetryService } from '@game-kit/plugin-telemetry';
import type { RailBreachV2Event } from '../core/types';

type V2Sfx = 'strike' | 'relay' | 'kill' | 'vent' | 'hurt' | 'clear';

const RECIPES: readonly FeedbackRecipe[] = [
  { kind: 'strike', cascadeStaggerMs: 80, hitstopMs: 40, cameraPulsePx: 5, lightPulseIntensity: 0.35, audio: { sfxKey: 'strike', comboScale: 'pentatonic' } },
  { kind: 'relay', cascadeStaggerMs: 80, hitstopMs: 45, cameraPulsePx: 6, lightPulseIntensity: 0.5, audio: { sfxKey: 'relay', comboScale: 'pentatonic' } },
  { kind: 'kill', cascadeStaggerMs: 80, hitstopMs: 55, cameraPulsePx: 7, lightPulseIntensity: 0.55, audio: { sfxKey: 'kill', comboScale: 'pentatonic' } },
  { kind: 'vent', hitstopMs: 65, cameraPulsePx: 8, lightPulseIntensity: 0.75, audio: { sfxKey: 'vent' } },
  { kind: 'hurt', hitstopMs: 50, cameraPulsePx: 10, lightPulseIntensity: 0.55, audio: { sfxKey: 'hurt' } },
  { kind: 'clear', lightPulseIntensity: 0.7, audio: { sfxKey: 'clear' } },
];

const EMPTY_ASSETS: Record<V2Sfx, string> = { strike: '', relay: '', kill: '', vent: '', hurt: '', clear: '' };

function synthV2Sfx(key: V2Sfx, s: SynthHelpers): void {
  if (key === 'strike') { s.tone(0, 220, 440, 0.09, 'sawtooth', 0.11); s.noiseBurst(0.05, 'bandpass', 1200, 1.8, 0.07); }
  else if (key === 'relay') { s.tone(0, 520, 880, 0.09, 'triangle', 0.1); }
  else if (key === 'kill') { s.tone(0, 420, 740, 0.1, 'triangle', 0.12); }
  else if (key === 'vent') { s.noiseBurst(0.22, 'highpass', 1600, 1.2, 0.12); s.tone(0, 680, 240, 0.2, 'sine', 0.11); }
  else if (key === 'hurt') { s.tone(0, 110, 55, 0.18, 'square', 0.13); }
  else if (key === 'clear') { s.tone(0, 523, 1046, 0.18, 'triangle', 0.11); }
}

export interface V2PresentationHost {
  readonly host: GameHost;
  readonly feel: FeelService;
  readonly audio: AudioEngine;
  readonly telemetry: TelemetryService;
  dispatchEvents(events: readonly RailBreachV2Event[]): void;
  tick(dtMs: number): void;
  toggleMute(): boolean;
  dispose(): Promise<void>;
}

export async function createV2PresentationHost(
  hooks: { onShake: (px: number) => void; onFlash: (intensity: number, color: string) => void },
  telemetryEnabled: boolean,
): Promise<V2PresentationHost> {
  const host = createGameHost({ appId: 'rail-breach-v2' });
  host.use(createAudioPlugin<V2Sfx, 'play', never>({ assets: EMPTY_ASSETS, preloadOrder: [], initialScene: 'play', scenes: { play: { bgmKey: null } }, synthSfx: synthV2Sfx }));
  host.use(createFeelPlugin({ recipes: RECIPES }));
  host.use(createTelemetryPlugin({ enabled: telemetryEnabled, gameId: 'rail-breach-v2', coreActions: ['strike', 'vent'] }));
  await host.start();

  const audio = host.require(AUDIO_SERVICE);
  const feel = host.require(FEEL_SERVICE);
  const telemetry = host.require(TELEMETRY_SERVICE);

  feel.setPort({
    onCameraPulse(px, intensity) { hooks.onShake(px * intensity); },
    onLightPulse(intensity, token) { hooks.onFlash(intensity, token === 'vent' ? '#74c2f5' : token === 'alert' ? '#e6492d' : '#f0b429'); },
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
        if (ev.type === 'strike') feel.emit({ kind: 'strike', intensity: 0.6 + ev.heat * 0.1, stepIndex: idx++ });
        else if (ev.type === 'relay_arc') feel.emit({ kind: 'relay', intensity: 0.85, stepIndex: idx++ });
        else if (ev.type === 'enemy_killed') feel.emit({ kind: 'kill', intensity: 0.95, stepIndex: idx++ });
        else if (ev.type === 'auto_vent') feel.emit({ kind: 'vent', intensity: 1, paletteToken: 'vent' });
        else if (ev.type === 'player_hit') feel.emit({ kind: 'hurt', intensity: 1, paletteToken: 'alert' });
        else if (ev.type === 'wave_cleared') feel.emit({ kind: 'clear', intensity: 0.9 });
      }
    },
    tick(dtMs) { feel.tick(dtMs); },
    toggleMute() { const next = !audio.isMuted(); audio.setMuted(next); return next; },
    dispose() { return host.dispose(); },
  };
}
