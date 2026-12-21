const sound = document.getElementById('sound');
let audio;
let enabled = true;
try { enabled = localStorage.getItem('arcade-sound') !== 'off'; } catch { /* Storage may be disabled. */ }

export function tone(hz, offset = 0, duration = 0.09) {
  if (!enabled || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
  const start = audio.currentTime + offset;
  const source = audio.createOscillator(), gain = audio.createGain();
  source.frequency.value = hz;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.065, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(gain).connect(audio.destination);
  source.start(start);
  source.stop(start + duration);
}

export function feedback(field, end) {
  const rings = Math.min(8, Number(field.querySelector('[data-rings]')?.dataset.rings ?? 0));
  for (let i = 0; i < rings; i++) tone(660 * 2 ** (i / 6), i * 0.1, 0.22);
  if (field.querySelector('[data-chime]')) {
    tone(784, 0.08, 0.38);
    tone(1175, 0.12, 0.48);
  }
  if (end) (end.won ? [440,554,659,880] : [392,294]).forEach((f,i) => tone(f, i * 0.09, 0.25));
}

function update() {
  sound.setAttribute('aria-pressed', String(enabled));
  sound.textContent = enabled ? '声音开' : '声音关';
}
sound.onclick = () => {
  enabled = !enabled;
  try { localStorage.setItem('arcade-sound', enabled ? 'on' : 'off'); } catch { /* Keep the in-memory choice. */ }
  update();
  tone(550);
};
update();
