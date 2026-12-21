import type { Move } from './scene';

let audio: AudioContext | undefined;
let bus: GainNode | undefined;
let muted = false;

export function listen() {
  if (muted || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
  if (!bus) {
    bus = audio.createGain();
    bus.connect(audio.destination);
  }
}

export function quiet() {
  bus?.disconnect();
  bus = undefined;
}

export function toggleSound() {
  muted = !muted;
  if (muted) quiet();
  else { listen(); chime(659, 0, 0.32); }
  return muted;
}

function chime(hz: number, delay: number, length: number, glide = 1, level = 0.09, color: OscillatorType = 'sine') {
  if (!audio || !bus) return;
  const t = audio.currentTime + delay;
  const note = audio.createOscillator(), env = audio.createGain();
  note.type = color;
  note.frequency.setValueAtTime(hz, t);
  note.frequency.exponentialRampToValueAtTime(hz * glide, t + length * 0.8);
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(level, t + 0.009);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  note.connect(env).connect(bus);
  note.start(t); note.stop(t + length);
}

export function hop(m: Move) {
  chime(330, 0, 0.18, 2.1);
  chime(216, 0.268, 0.12, 0.5, 0.075, 'triangle');
  if (m.laid) {
    for (const [i, hz] of [430, 512, 620, 864].entries()) chime(hz, 0.08 + i * 0.061, 0.115, 0.84, 0.085, 'triangle');
  }
  for (let i = 1; i < m.route.length; i++) chime(i%2 ? 784 : 988, m.follow/1000 + 0.21*i - 0.04, 0.15, 0.92, 0.057);
}

export function resolve(reunited: boolean, finale: boolean) {
  const chord = reunited ? finale ? [392, 494, 587, 784, 988, 1175, 1568] : [523,659,784,1046] : [392,293];
  chord.forEach((hz,i) => chime(hz, i * 0.115, 0.68, 1, 0.085));
}
