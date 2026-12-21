import type { Sound } from './core/types';

const tones: Record<Sound, [number, number, number, OscillatorType]> = {
  beat: [1340, 840, .049, 'sine'], kick: [172, 43, .19, 'sine'], snare: [348, 145, .11, 'triangle'],
  jump: [260, 610, .11, 'sine'], hurt: [172, 53, .16, 'sawtooth'], pick: [580, 830, .06, 'sine'],
  hit: [422, 230, .074, 'triangle'], chain: [630, 1010, .13, 'sine'], win: [570, 1140, .22, 'sine'],
};

export function soundboard(toggle: HTMLButtonElement) {
  let context: AudioContext | undefined;
  let on = true;
  const enable = () => {
    if (!on || !window.AudioContext) return;
    context ??= new AudioContext({ latencyHint: 'interactive' });
    if (context.state === 'suspended') void context.resume();
  };
  function play(sound: Sound | null) {
    if (!sound || !on || !context) return;
    const [start, finish, duration, kind] = tones[sound];
    const now = context.currentTime;
    const voice = context.createOscillator(), volume = context.createGain();
    voice.type = kind;
    voice.frequency.setValueAtTime(start, now);
    voice.frequency.exponentialRampToValueAtTime(finish, now + duration * .75);
    volume.gain.setValueAtTime(.0001, now);
    volume.gain.exponentialRampToValueAtTime(sound === 'kick' ? .22 : .067, now + .003);
    volume.gain.exponentialRampToValueAtTime(.0001, now + duration);
    voice.connect(volume).connect(context.destination);
    voice.start();
    voice.stop(now + duration);
  }
  toggle.onclick = () => {
    on = !on;
    toggle.setAttribute('aria-pressed', String(on));
    toggle.textContent = on ? '声音开' : '声音关';
    enable();
    play('pick');
  };
  return { enable, play };
}
