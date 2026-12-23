/**
 * Procedural WebAudio synthesizer for 《移阵反杀》(Vector Breach).
 * Crisp mechanical servos, resonant collision bumps, magma splashes,
 * rising pentatonic domino chimes, and dramatic friendly-fire fanfare!
 */
import { TonePlayer } from '@game-kit/plugin-audio';
import type { ResolutionCue } from '../core/types';

const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2];

export class VectorAudio extends TonePlayer {
  playUi(kind: 'select' | 'move' | 'undo' | 'shop' | 'win' | 'lose'): void {
    switch (kind) {
      case 'select':
        this.tone(440, 560, 0.055, 'triangle', 0.06);
        break;
      case 'move':
        this.tone(210, 310, 0.09, 'triangle', 0.08);
        break;
      case 'undo':
        this.tone(380, 240, 0.09, 'sine', 0.07);
        break;
      case 'shop':
        this.tone(420, 680, 0.14, 'triangle', 0.09);
        this.tone(630, 940, 0.14, 'sine', 0.07, 0.06);
        break;
      case 'win':
        this.tone(440, 554, 0.16, 'triangle', 0.1);
        this.tone(554, 659, 0.18, 'triangle', 0.1, 0.1);
        this.tone(659, 880, 0.28, 'sine', 0.11, 0.2);
        break;
      case 'lose':
        this.tone(240, 110, 0.25, 'sawtooth', 0.12);
        this.tone(160, 62, 0.34, 'sawtooth', 0.12, 0.16);
        break;
    }
  }

  playCue(cue: ResolutionCue, chainIdx: number): void {
    const p = PENTA[Math.min(PENTA.length - 1, chainIdx)]!;
    switch (cue.kind) {
      case 'move':
      case 'push':
        this.tone(180, 260, 0.08, 'triangle', 0.06);
        break;
      case 'beam':
        this.tone(760, 280, 0.13, 'sawtooth', 0.08);
        break;
      case 'lob':
        this.tone(260, 90, 0.18, 'triangle', 0.09);
        break;
      case 'bump':
        this.tone(150 * p, 62, 0.15, 'square', 0.09);
        break;
      case 'magma_kill':
        this.tone(190, 48, 0.28, 'sawtooth', 0.14);
        this.tone(420 * p, 680 * p, 0.2, 'triangle', 0.1, 0.04);
        break;
      case 'mine_boom':
      case 'spore_boom':
        this.tone(160, 38, 0.28, 'sawtooth', 0.14);
        this.tone(360 * p, 520 * p, 0.18, 'triangle', 0.09, 0.03);
        break;
      case 'friendly_fire':
        this.tone(520 * p, 780 * p, 0.16, 'triangle', 0.11);
        this.tone(780 * p, 1040 * p, 0.22, 'sine', 0.1, 0.07);
        break;
      case 'grid_hit':
        this.tone(120, 44, 0.32, 'sawtooth', 0.16);
        break;
      case 'freeze':
        this.tone(980, 1480, 0.16, 'sine', 0.09);
        break;
      case 'swap':
      case 'vortex':
        this.tone(320, 880, 0.16, 'sine', 0.09);
        break;
      case 'spawn_block':
        this.tone(340, 510, 0.12, 'triangle', 0.09);
        break;
      case 'boss_attack':
        this.tone(140, 40, 0.35, 'sawtooth', 0.16);
        this.tone(580, 190, 0.25, 'square', 0.08);
        break;
    }
  }
}
