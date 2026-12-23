/**
 * Procedural WebAudio synthesizer for 《抽刃弹穹》(Slapblade) M1.
 * Extends `@game-kit/plugin-audio`'s `TonePlayer` for zero-boilerplate immediate-attack audio,
 * adding resonant chimes for Sweet-Spot Slaps, Ping-Pong Rallies, Unarmed Kicks, and Boss Phases!
 */
import { TonePlayer } from '@game-kit/plugin-audio';

const SLAP_PITCH = [1, 1.25, 1.5, 2.0, 2.5];

export class SlapAudio extends TonePlayer {
  play(cue: { kind: string; tier?: number; parry?: boolean; sweet?: boolean; rally?: number }): void {
    if (cue.kind === 'slap') {
      const idx = Math.max(0, Math.min(4, (cue.tier ?? 2) - 1));
      const rallyBoost = 1 + Math.min(2, cue.rally ?? 0) * 0.14;
      const p = SLAP_PITCH[idx]! * rallyBoost;
      this.tone(240 * p, 90, 0.16, 'sawtooth', 0.13);
      this.tone(560 * p, 920 * p, 0.18, 'triangle', 0.12);
      if (cue.sweet) {
        // Resonant bell chime signaling +2 Tier Sweet-Spot & Recall CD reset!
        this.tone(1046, 1568, 0.22, 'sine', 0.12, 0.015);
        this.tone(1568, 2093, 0.18, 'triangle', 0.09, 0.055);
      }
      if (cue.parry) {
        this.tone(880 * rallyBoost, 1320 * rallyBoost, 0.26, 'sine', 0.14, 0.03);
        this.tone(180, 42, 0.28, 'sawtooth', 0.16);
      }
      return;
    }
    switch (cue.kind) {
      case 'throw':
        this.tone(360, 170, 0.1, 'triangle', 0.09);
        break;
      case 'bounce':
        this.tone(620, 380, 0.07, 'triangle', 0.065);
        break;
      case 'recall':
        this.tone(240, 740, 0.16, 'sine', 0.1);
        break;
      case 'kick':
        this.tone(190, 75, 0.09, 'triangle', 0.09);
        break;
      case 'kick_hit':
        this.tone(140, 52, 0.14, 'sawtooth', 0.14);
        this.tone(420, 680, 0.08, 'square', 0.07, 0.02);
        break;
      case 'shield_deflect':
        this.tone(520, 190, 0.2, 'square', 0.11);
        this.tone(940, 620, 0.14, 'triangle', 0.08, 0.02);
        break;
      case 'steal':
        this.tone(440, 220, 0.18, 'sawtooth', 0.09);
        break;
      case 'boss_catch':
        this.tone(180, 560, 0.35, 'sawtooth', 0.12);
        break;
      case 'boss_phase':
        this.tone(120, 52, 0.42, 'sawtooth', 0.16);
        this.tone(280, 660, 0.34, 'square', 0.1, 0.08);
        break;
      case 'pillar_smash':
        this.tone(110, 32, 0.36, 'sawtooth', 0.17);
        this.tone(260, 90, 0.2, 'square', 0.1, 0.03);
        break;
      case 'bomber':
        this.tone(150, 36, 0.32, 'sawtooth', 0.15);
        break;
      case 'hit':
        this.tone(320, 110, 0.07, 'square', 0.06);
        break;
      case 'player_hit':
        this.tone(130, 42, 0.28, 'sawtooth', 0.16);
        break;
      case 'shop':
        this.tone(440, 720, 0.14, 'triangle', 0.1);
        this.tone(660, 990, 0.16, 'sine', 0.08, 0.06);
        break;
      case 'wave':
        this.tone(240, 480, 0.22, 'triangle', 0.1);
        break;
      case 'ready_ping':
        this.tone(980, 1460, 0.055, 'sine', 0.05);
        break;
    }
  }
}
