// audio.js — tiny synthesized blips, no audio files: scan ticks, pickups, alarms.
// Sound is optional: nothing here is needed to play, and it never blocks the game.
let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

export function setMuted(value) {
  muted = value;
}

function blip(freq, dur, type = 'sine', gain = 0.08) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}

export const sfx = {
  scanTick() { blip(880, 0.06, 'square', 0.03); },
  discovered() { blip(523, 0.12); setTimeout(() => blip(784, 0.18), 90); },
  pickup() { blip(660, 0.08, 'triangle', 0.06); },
  alarm() { blip(220, 0.25, 'sawtooth', 0.05); },
  thrust() { blip(90, 0.1, 'sawtooth', 0.02); },
};
