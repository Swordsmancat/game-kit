export class Sound {
  muted = false;
  private ctx?: AudioContext;
  private wind?: GainNode;
  private filter?: BiquadFilterNode;
  unlock() {
    if (!this.ctx) {
      const c = this.ctx = new AudioContext();
      const buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource();
      src.buffer = buffer; src.loop = true;
      this.filter = c.createBiquadFilter(); this.filter.type = 'bandpass'; this.filter.Q.value = 1.5;
      this.wind = c.createGain(); this.wind.gain.value = 0;
      src.connect(this.filter).connect(this.wind).connect(c.destination); src.start();
    }
    if (!this.muted) void this.ctx.resume();
  }
  toggle() {
    this.muted = !this.muted;
    if (this.muted) void this.ctx?.suspend();
    else { this.unlock(); this.chime([659, 988]); }
  }
  air(lift: boolean, boost: boolean, active: boolean) {
    const c = this.ctx;
    if (!c || this.muted) return;
    this.filter!.frequency.setTargetAtTime((lift ? 1120 : 490) + (boost ? 410 : 0), c.currentTime, .08);
    this.wind!.gain.setTargetAtTime(active ? (boost ? .108 : .043) : 0, c.currentTime, .1);
  }
  chime(notes: number[], vol = .077, duration = .38) {
    const c = this.ctx;
    if (!c || this.muted) return;
    notes.forEach((hz, i) => {
      const t = c.currentTime + .097 * i, osc = c.createOscillator(), gain = c.createGain();
      osc.type = i % 2 ? 'triangle' : 'sine'; osc.frequency.setValueAtTime(hz, t);
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(vol, t + .009);
      gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
      osc.connect(gain).connect(c.destination); osc.start(t); osc.stop(t + duration);
    });
  }
}
