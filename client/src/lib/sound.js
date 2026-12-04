// Tiny retro sound effects synthesized with the Web Audio API (no audio files).
const key = 'ai-company-muted';
let context;
let muted = typeof localStorage !== 'undefined' && localStorage.getItem(key) === '1';

const tunes = {
  build: [[660, 0.06], [990, 0.08]],
  demolish: [[330, 0.07], [220, 0.1]],
  ready: [[440, 0.06], [660, 0.06], [880, 0.09]],
  round: [[523, 0.08], [659, 0.08], [784, 0.14]],
  event: [[392, 0.12], [311, 0.12], [392, 0.16]],
  error: [[180, 0.16]],
  chat: [[1320, 0.04]],
  tick: [[1000, 0.03]],
  win: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.3]],
  lose: [[392, 0.16], [330, 0.16], [262, 0.34]],
};

export const isMuted = () => muted;

export function setMuted(value) {
  muted = value;
  localStorage.setItem(key, value ? '1' : '0');
}

export function play(name) {
  if (muted || !tunes[name]) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume();
    let time = context.currentTime;
    for (const [frequency, duration] of tunes[name]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'square';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.05, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(time);
      oscillator.stop(time + duration);
      time += duration * 0.92;
    }
  } catch {
    // Audio is optional.
  }
}
