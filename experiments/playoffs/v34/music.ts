import { hz, type Round } from '../v33/core/types';
import { arrange, incoming, nextEighth, type Voice } from './core/score';
import { eighth, type Mode, type State } from './rhythm/core/score';

type Strike = 'guard' | 'strike' | 'hurt' | 'finish';
type Event = Round & { tone?: Strike | null; pitch?: number };
type Instrument = readonly [OscillatorType, number, number, number];
// Oscillator, peak, decay and end/start frequency ratio.
const sounds: Record<Voice | Strike, Instrument> = {
  hat: ['square', .013, .031, .55], rim: ['triangle', .112, .085, .34],
  kick: ['sine', .24, .195, .27], bass: ['triangle', .105, .365, 1],
  pluck: ['sine', .052, .212, 1], guard: ['triangle', .156, .185, 1],
  strike: ['sawtooth', .075, .15, .99], hurt: ['triangle', .19, .16, .32],
  finish: ['triangle', .135, .45, 1],
};
function note(bus: GainNode, time: number, voice: Voice | Strike, pitch: number, strength = 1) {
  const ctx = bus.context;
  const [wave, level, length, bend] = sounds[voice];
  const osc = ctx.createOscillator(), envelope = ctx.createGain();
  const f = 440 * 2 ** ((pitch - 69) / 12);
  osc.type = wave;
  osc.frequency.setValueAtTime(f, time);
  if (bend !== 1) osc.frequency.exponentialRampToValueAtTime(f * bend, time + length * .72);
  envelope.gain.setValueAtTime(0, time);
  envelope.gain.linearRampToValueAtTime(strength * level, time + .004);
  envelope.gain.exponentialRampToValueAtTime(.0001, time + length);
  osc.connect(envelope).connect(bus);
  osc.start(time);
  osc.stop(time + length + .006);
}

/** Keep the audio position and deterministic simulation on a single timeline, including after resume. */
export function ensemble(toggle: HTMLElement) {
  let audio: AudioContext | undefined, bus: GainNode | undefined;
  let style: Mode | undefined, origin = 0, cursor = 1, anchored = false;
  const enabled = () => toggle.getAttribute('aria-pressed') === 'true';
  toggle.addEventListener('click', () => {
    if (bus && audio) bus.gain.setTargetAtTime(enabled() ? 1 : 0, audio.currentTime, .004);
  });
  function stop() {
    bus?.disconnect();
    bus = undefined;
    style = undefined;
    anchored = false;
  }
  function attach(completed: number) {
    if (!audio) return;
    bus?.disconnect();
    bus = audio.createGain();
    bus.gain.value = enabled() ? 1 : 0;
    bus.connect(audio.destination);
    cursor = nextEighth(completed);
    origin = audio.currentTime + .055 - completed / hz;
    anchored = true;
  }
  function start(id: Mode, completed: number) {
    stop();
    style = id;
    if (!window.AudioContext) return;
    audio ??= new AudioContext({ latencyHint: 'interactive' });
    if (audio.state === 'suspended') void audio.resume();
    if (audio.state === 'running') attach(completed);
  }
  function target(state: Round, silentTarget: number) {
    const completed = state.frame;
    if (!style || !audio || audio.state !== 'running') {
      anchored = false;
      return silentTarget;
    }
    const now = audio.currentTime;
    const heard = now - (audio.outputLatency || audio.baseLatency || 0);
    // A long rendering stall must not consume the rest of a phrase without input.
    if (!anchored || (heard - origin) * hz - completed > 12) attach(completed);
    while (origin + (cursor - 1) / hz <= now + .14) {
      const time = origin + (cursor - 1) / hz;
      if (time >= now - .025) {
        const onBeat = Math.max(time, now);
        arrange(style, cursor, (voice, pitch, strength) => note(bus!, onBeat, voice, pitch, strength));
        const blade = incoming(state as State, cursor);
        if (blade !== null) note(bus!, onBeat, 'pluck', blade, 2.9);
      }
      cursor += eighth;
    }
    return Math.max(completed, 1 + Math.floor((heard - origin) * hz));
  }
  function accent(s: Event) {
    if (!audio || !bus || !s.tone) return;
    const now = audio.currentTime, key = s.pitch ?? 62;
    note(bus, now, s.tone, s.tone === 'hurt' ? 51 : key);
    if (s.tone === 'guard') note(bus, now, 'pluck', key + 19, 1.4);
    if (s.tone === 'strike') note(bus, now, 'kick', 51, .65);
    if (s.tone === 'finish') {
      note(bus, now + .09, 'finish', key + 7);
      note(bus, now + .18, 'finish', key + 12);
    }
  }
  return { start, stop, target, accent };
}
