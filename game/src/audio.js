// All sound is synthesized live with WebAudio: no audio files, no network.
// Kick thump, whistle, crowd cheer, goal horn and UI clicks, each built from
// oscillators and filtered noise. Audio starts only after a user gesture.

let context = null;
let master = null;
let muted = false;
let noiseBuffer = null;

function ensureContext() {
  if (context !== null) return context;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  context = new AudioContextClass();
  master = context.createGain();
  master.gain.value = 0.5;
  master.connect(context.destination);
  const length = context.sampleRate;
  noiseBuffer = context.createBuffer(1, length, context.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return context;
}

/** Call from any user gesture so the browser lets audio start. */
export function unlockAudio() {
  const ctx = ensureContext();
  if (ctx !== null && ctx.state === 'suspended') void ctx.resume();
}

export function toggleMute() {
  muted = !muted;
  if (master !== null) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function noiseSource(ctx, when, duration, filterType, frequency, gainValue) {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = frequency;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(gainValue, when + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(when);
  source.stop(when + duration + 0.05);
}

function tone(ctx, when, duration, type, fromFreq, toFreq, gainValue) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(fromFreq, when);
  if (toFreq !== fromFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, toFreq), when + duration);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(gainValue, when + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(when);
  osc.stop(when + duration + 0.05);
}

/** A boot hitting the ball: low thump plus a short noise snap. */
export function playKick(power) {
  const ctx = ensureContext();
  if (ctx === null || muted) return;
  const now = ctx.currentTime;
  const strength = 0.25 + 0.55 * Math.min(1, Math.max(0, power));
  tone(ctx, now, 0.12, 'sine', 150, 55, strength);
  noiseSource(ctx, now, 0.06, 'lowpass', 900, strength * 0.5);
}

/** A short referee whistle: two peeps with a tremolo. */
export function playWhistle(long) {
  const ctx = ensureContext();
  if (ctx === null || muted) return;
  const now = ctx.currentTime;
  const peeps = long ? [0, 0.28, 0.56] : [0];
  for (const offset of peeps) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 2350;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 28;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const gain = ctx.createGain();
    const start = now + offset;
    const length = long ? 0.22 : 0.3;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
    gain.gain.setValueAtTime(0.12, start + length - 0.04);
    gain.gain.linearRampToValueAtTime(0, start + length);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + length + 0.05);
    lfo.start(start);
    lfo.stop(start + length + 0.05);
  }
}

/** The crowd roaring: a swell of band-passed noise that fades slowly. */
export function playCheer(big) {
  const ctx = ensureContext();
  if (ctx === null || muted) return;
  const now = ctx.currentTime;
  const duration = big ? 3.2 : 1.6;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 750;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(big ? 0.5 : 0.28, now + 0.18);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(now);
  source.stop(now + duration + 0.05);
}

/** A small "ooh" when a shot flies just wide. */
export function playCrowdOoh() {
  const ctx = ensureContext();
  if (ctx === null || muted) return;
  const now = ctx.currentTime;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 500;
  filter.Q.value = 1.4;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.22, now + 0.12);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(now);
  source.stop(now + 1);
}

/** The goal horn: a rising three-note brass-ish chord. */
export function playGoalHorn() {
  const ctx = ensureContext();
  if (ctx === null || muted) return;
  const now = ctx.currentTime;
  for (const [offset, freq] of [[0, 220], [0.12, 277], [0.24, 330]]) {
    tone(ctx, now + offset, 0.55, 'sawtooth', freq, freq, 0.16);
    tone(ctx, now + offset, 0.55, 'triangle', freq * 2, freq * 2, 0.08);
  }
}

/** A soft UI click for menu moves. */
export function playClick() {
  const ctx = ensureContext();
  if (ctx === null || muted) return;
  tone(ctx, ctx.currentTime, 0.07, 'triangle', 660, 520, 0.14);
}
