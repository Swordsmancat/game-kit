/**
 * Lightweight zero-asset procedural Web Audio feedback synth for tactile game feel.
 * Includes escalating pentatonic domino chord synthesis for Slag Chain-Detonations!
 */

const PENTATONIC_RATIOS = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3, 10 / 3, 4];

export class ToyAudioSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private pickupCombo = 0;
  private lastPickupAt = 0;

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      this.ctx = new AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playArcCue(cue: string): void {
    switch (cue) {
      case 'pulse':
        this.tone(420, 260, 0.07, 'triangle', 0.05);
        break;
      case 'prism':
        this.tone(740, 1120, 0.06, 'sine', 0.045);
        break;
      case 'nova':
        this.tone(175, 48, 0.28, 'sawtooth', 0.14);
        this.tone(620, 190, 0.22, 'triangle', 0.08);
        break;
      case 'vortex':
        this.tone(240, 120, 0.16, 'sine', 0.08);
        break;
      case 'crystal': {
        const now = performance.now();
        if (now - this.lastPickupAt < 380) this.pickupCombo = Math.min(10, this.pickupCombo + 1);
        else this.pickupCombo = 0;
        this.lastPickupAt = now;
        const base = 520 * Math.pow(1.07, this.pickupCombo);
        this.tone(base, base * 1.25, 0.07, 'sine', 0.06);
        break;
      }
      case 'overdrive':
        this.tone(220, 660, 0.26, 'sawtooth', 0.12);
        break;
      case 'shield_break':
        this.tone(860, 180, 0.22, 'square', 0.11);
        break;
      case 'hit':
        this.tone(120, 42, 0.2, 'sawtooth', 0.13);
        break;
      case 'place':
        this.tone(360, 580, 0.09, 'triangle', 0.08);
        break;
    }
  }

  playRecoilCue(cue: { kind: string; step?: number }): void {
    if (cue.kind === 'chain_boom') {
      const idx = Math.min(PENTATONIC_RATIOS.length - 1, Math.max(0, (cue.step ?? 1) - 1));
      const ratio = PENTATONIC_RATIOS[idx]!;
      // Deep punchy low-end boom + escalating crystalline jackpot chime!
      this.tone(155 * (1 + idx * 0.04), 42, 0.22, 'sawtooth', 0.13);
      this.tone(330 * ratio, 440 * ratio, 0.16, 'triangle', 0.095);
      return;
    }

    switch (cue.kind) {
      case 'shot':
        this.tone(210, 72, 0.08, 'triangle', 0.075);
        break;
      case 'shot_red':
        this.tone(320, 84, 0.11, 'sawtooth', 0.105);
        break;
      case 'laser':
        this.tone(880, 180, 0.16, 'sawtooth', 0.12);
        this.tone(240, 64, 0.18, 'triangle', 0.1);
        break;
      case 'crash':
        this.tone(160, 52, 0.15, 'square', 0.1);
        this.tone(480, 220, 0.08, 'triangle', 0.06);
        break;
      case 'ore':
        this.tone(580, 1080, 0.16, 'triangle', 0.11);
        this.tone(160, 58, 0.18, 'sawtooth', 0.09);
        break;
      case 'vent':
        this.tone(130, 34, 0.38, 'sawtooth', 0.17);
        this.tone(460, 110, 0.28, 'triangle', 0.11);
        break;
      case 'overheat':
        this.tone(540, 120, 0.36, 'sawtooth', 0.13);
        break;
      case 'alloy':
        this.playArcCue('crystal');
        break;
      case 'shield_break':
        this.playArcCue('shield_break');
        break;
      case 'hit':
        this.playArcCue('hit');
        break;
    }
  }
}
