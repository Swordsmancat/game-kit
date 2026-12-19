export type SoundOscType = 'sine' | 'triangle' | 'sawtooth' | 'square';

export interface SoundParam {
  value: number;
  setValueAtTime?(value: number, startTime: number): void;
  linearRampToValueAtTime?(value: number, endTime: number): void;
  exponentialRampToValueAtTime?(value: number, endTime: number): void;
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
  onended?: (() => void) | null;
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
  readonly state?: string;
  readonly destination: unknown;
  resume?(): Promise<void> | void;
  suspend?(): Promise<void> | void;
  close?(): Promise<void> | void;
  createOscillator(): SoundOscNode;
  createGain(): SoundGainNode;
  createBiquadFilter?(): SoundFilterNode;
  createBuffer?(channels: number, length: number, sampleRate: number): SoundAudioBuffer;
  createBufferSource?(): SoundBufferSourceNode;
  decodeAudioData?(data: ArrayBuffer): Promise<SoundAudioBuffer>;
}

export function setParamAtTime(param: SoundParam, val: number, time: number): void {
  if (typeof param.setValueAtTime === 'function') param.setValueAtTime(val, time);
  else param.value = val;
}

export function rampParamLinear(param: SoundParam, val: number, endTime: number): void {
  if (typeof param.linearRampToValueAtTime === 'function') param.linearRampToValueAtTime(val, endTime);
  else setParamAtTime(param, val, endTime);
}

export function rampParamExpOrLinear(param: SoundParam, val: number, endTime: number): void {
  if (typeof param.exponentialRampToValueAtTime === 'function') {
    param.exponentialRampToValueAtTime(val, endTime);
  } else if (typeof param.linearRampToValueAtTime === 'function') {
    param.linearRampToValueAtTime(val, endTime);
  }
}

export function setGainSmooth(param: SoundParam, val: number, now: number, timeConstant = 0.04): void {
  if (typeof param.setTargetAtTime === 'function') param.setTargetAtTime(val, now, timeConstant);
  else if (typeof param.linearRampToValueAtTime === 'function') param.linearRampToValueAtTime(val, now + timeConstant);
  else setParamAtTime(param, val, now);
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
  if (typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') return;
  const start = now + offsetSec;
  const stop = start + durationSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  try {
    osc.type = type;
  } catch {
    // Keep platform default waveform on restricted mini-game runtimes.
  }
  setParamAtTime(osc.frequency, freqStart, start);
  if (freqEnd !== freqStart) {
    rampParamExpOrLinear(osc.frequency, Math.max(24, freqEnd), stop);
  }
  const clampedPeak = Math.min(0.24, peakGain);
  const hasRamp =
    typeof gain.gain.linearRampToValueAtTime === 'function' ||
    typeof gain.gain.exponentialRampToValueAtTime === 'function';
  if (hasRamp) {
    setParamAtTime(gain.gain, 0.0001, start);
    rampParamLinear(gain.gain, clampedPeak, start + Math.min(0.02, durationSec * 0.2));
    rampParamExpOrLinear(gain.gain, 0.0001, stop);
  } else {
    setParamAtTime(gain.gain, clampedPeak, start);
  }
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
  setParamAtTime(filter.frequency, freqHz, now);
  setParamAtTime(filter.Q, q, now);
  const gain = ctx.createGain();
  const clampedPeak = Math.min(0.22, peakGain);
  const hasRamp =
    typeof gain.gain.linearRampToValueAtTime === 'function' ||
    typeof gain.gain.exponentialRampToValueAtTime === 'function';
  if (hasRamp) {
    setParamAtTime(gain.gain, 0.0001, now);
    rampParamLinear(gain.gain, clampedPeak, now + Math.min(0.015, durationSec * 0.25));
    rampParamExpOrLinear(gain.gain, 0.0001, now + durationSec);
  } else {
    setParamAtTime(gain.gain, clampedPeak, now);
  }
  src.connect(filter);
  filter.connect(gain);
  gain.connect(bus);
  src.start(now);
  src.stop(now + durationSec + 0.01);
}
