/**
 * Procedural WebAudio synthesizer for 《抽刃弹穹》(Slapblade).
 * Features rising metallic CLANGs for Tier 1->4 Slap-Boosts and a resonant
 * parry-counter fanfare for Hostile Crimson Blade deflections!
 */
const SLAP_PITCH = [1, 1.25, 1.5, 2.0];

export class SlapAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx && typeof AudioContext !== 'undefined') this.ctx = new AudioContext();
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private tone(f1: number, f2: number, dur: number, type: OscillatorType, vol: number, delay = 0): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  play(cue: { kind: string; tier?: number; parry?: boolean }): void {
    if (cue.kind === 'slap') {
      const idx = Math.max(0, Math.min(3, (cue.tier ?? 2) - 1));
      const p = SLAP_PITCH[idx]!;
      this.tone(240 * p, 90, 0.16, 'sawtooth', 0.13);
      this.tone(560 * p, 920 * p, 0.18, 'triangle', 0.12);
      if (cue.parry) {
        this.tone(880, 1320, 0.24, 'sine', 0.13, 0.03);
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
