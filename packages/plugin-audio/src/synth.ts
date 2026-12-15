export type SoundOscType = 'sine' | 'triangle' | 'sawtooth' | 'square';

export interface SoundParam {
  value: number;
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
  setTargetAtTime?(target: number, startTime: number, timeConstant: number): void;
}

export interface SoundNode {
  connect(dest: unknown): void;
}

export interface SoundOscNode extends SoundNode {
  type: SoundOscType;
  readonly frequency: SoundParam;
  start(when: number): void;
  stop(when: number): void;
}

export interface SoundGainNode extends SoundNode {
  readonly gain: SoundParam;
}

export interface SoundFilterNode extends SoundNode {
  type: 'lowpass' | 'bandpass' | 'highpass';
  readonly frequency: SoundParam;
  readonly Q: SoundParam;
}

export interface SoundBufferSourceNode extends SoundNode {
  buffer: unknown;
  loop: boolean;
  readonly playbackRate?: SoundParam;
  start(when: number): void;
  stop(when: number): void;
}

export interface SoundAudioBuffer {
  getChannelData(channel: number): Float32Array;
}

/** Structural subset of browser `AudioContext`, allowing full unit tests in Node with fake contexts. */
export interface SoundContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: string;
  readonly destination: unknown;
  resume(): Promise<void>;
  close?(): Promise<void>;
  createOscillator(): SoundOscNode;
  createGain(): SoundGainNode;
  createBiquadFilter?(): SoundFilterNode;
  createBuffer?(channels: number, length: number, sampleRate: number): SoundAudioBuffer;
  createBufferSource?(): SoundBufferSourceNode;
  decodeAudioData?(data: ArrayBuffer): Promise<SoundAudioBuffer>;
}

export function setGainSmooth(param: SoundParam, val: number, now: number, timeConstant = 0.04): void {
  if (typeof param.setTargetAtTime === 'function') param.setTargetAtTime(val, now, timeConstant);
  else param.setValueAtTime(val, now);
}

/** Deterministic pitch multiplier around 1.0 (`1 +/- jitter`) without touching `Math.random`. */
export function createPitchJitter(seed = 1): (jitter?: number) => number {
  let state = seed >>> 0;
  return (jitter = 0.03) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const u = (state / 0xffffffff) * 2 - 1;
    return 1 + u * jitter;
  };
}

/** Generates a deterministic 2-second white-noise buffer for procedural synth fallbacks and ambience beds. */
export function createNoiseBuffer(ctx: SoundContextLike, durationSec = 2): SoundAudioBuffer | null {
  if (typeof ctx.createBuffer !== 'function') return null;
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1024, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  let x = 0x9e3779b9;
  for (let i = 0; i < data.length; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    data[i] = ((x >>> 0) / 0xffffffff) * 2 - 1;
  }
  return buf;
}

export function scheduleTone(
  ctx: SoundContextLike,
  bus: SoundGainNode,
  now: number,
  offsetSec: number,
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: SoundOscType,
  peakGain: number,
): void {
  const start = now + offsetSec;
  const stop = start + durationSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), stop);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(Math.min(0.24, peakGain), start + Math.min(0.02, durationSec * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, stop);
  osc.connect(gain);
  gain.connect(bus);
  osc.start(start);
  osc.stop(stop + 0.01);
}

export function scheduleNoiseBurst(
  ctx: SoundContextLike,
  bus: SoundGainNode,
  noiseBuffer: SoundAudioBuffer | null,
  now: number,
  durationSec: number,
  filterType: 'lowpass' | 'bandpass' | 'highpass',
  freqHz: number,
  q: number,
  peakGain: number,
): void {
  if (!noiseBuffer || typeof ctx.createBufferSource !== 'function' || typeof ctx.createBiquadFilter !== 'function') {
    return;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freqHz, now);
  filter.Q.setValueAtTime(q, now);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.min(0.22, peakGain), now + Math.min(0.015, durationSec * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(bus);
  src.start(now);
  src.stop(now + durationSec + 0.01);
}
