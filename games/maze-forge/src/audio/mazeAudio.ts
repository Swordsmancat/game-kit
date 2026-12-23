/**
 * Procedural Web Audio synthesizer for 《折路熔阵》(Maze Forge).
 * Features escalating pentatonic chords for Oil Wildfire Domino Chains & resonant prism ricochets!
 */

import { TonePlayer } from '@game-kit/plugin-audio';

const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3, 10 / 3, 4];

export class MazeAudio extends TonePlayer {
  play(cue: { kind: string; step?: number }): void {
    if (cue.kind === 'oil_chain') {
      const idx = Math.min(PENTA.length - 1, Math.max(0, (cue.step ?? 1) - 1));
      const r = PENTA[idx]!;
      this.tone(150 * (1 + idx * 0.04), 38, 0.24, 'sawtooth', 0.13);
      this.tone(320 * r, 440 * r, 0.16, 'triangle', 0.09);
      return;
    }
    switch (cue.kind) {
      case 'place':
        this.tone(260, 420, 0.08, 'triangle', 0.08);
        break;
      case 'upgrade':
        this.tone(420, 740, 0.15, 'triangle', 0.1);
        this.tone(630, 940, 0.14, 'sine', 0.07);
        break;
      case 'sell':
        this.tone(520, 320, 0.1, 'sine', 0.07);
        break;
      case 'rail':
        this.tone(720, 180, 0.1, 'sawtooth', 0.075);
        break;
      case 'prism':
        this.tone(920, 460, 0.13, 'triangle', 0.09);
        this.tone(1320, 880, 0.1, 'sine', 0.06);
        break;
      case 'mortar':
        this.tone(170, 58, 0.18, 'triangle', 0.09);
        break;
      case 'tar':
        this.tone(190, 110, 0.12, 'sine', 0.06);
        break;
      case 'tesla':
        this.tone(680, 1180, 0.09, 'sawtooth', 0.06);
        break;
      case 'sunflare':
        this.tone(180, 36, 0.42, 'sawtooth', 0.18);
        this.tone(760, 240, 0.3, 'triangle', 0.12);
        break;
      case 'wave':
        this.tone(240, 480, 0.22, 'triangle', 0.11);
        break;
      case 'emp':
        this.tone(480, 90, 0.3, 'square', 0.12);
        break;
      case 'core_hit':
        this.tone(130, 42, 0.24, 'sawtooth', 0.15);
        break;
      case 'gold':
        this.tone(580, 880, 0.12, 'sine', 0.08);
        break;
    }
  }
}
