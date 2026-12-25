// Every sound effect is synthesised with the Web Audio API. utils/restBell.ts, the rest bell of Forge, shares the
// AudioContext and the reverb below.


let sharedContext: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedContext) sharedContext = new Ctor();
  return sharedContext;
}

/**
 * A suspended context only starts from inside a user gesture, so call this from a tap. No need to wait for it: what
 * is scheduled right after still sounds once the context runs.
 */
export function ensureRunning(ctx: AudioContext) {
  if (ctx.state === 'suspended') void ctx.resume();
}

/** White noise that decays: no recorded impulse file, so no licence and no download. */
export function createImpulseResponse(ctx: AudioContext, durationSec = 1.6, decay = 3.2): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * durationSec);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

// Returns the gain node to play into; it goes to the output dry and through a reverb tail.
function createMasterBus(ctx: AudioContext, volume: number, wetAmount: number, reverbDurationSec: number, reverbDecay: number): GainNode {
  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);

  const convolver = ctx.createConvolver();
  convolver.buffer = createImpulseResponse(ctx, reverbDurationSec, reverbDecay);
  const wet = ctx.createGain();
  wet.gain.value = wetAmount;
  master.connect(convolver);
  convolver.connect(wet);
  wet.connect(ctx.destination);

  return master;
}

function playDrumHit(ctx: AudioContext, destination: AudioNode, time: number, pitchHz: number, gain: number) {
  // The body: a triangle with a fast fall in pitch, like a tom.
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(pitchHz * 1.8, time);
  osc.frequency.exponentialRampToValueAtTime(Math.max(pitchHz * 0.5, 20), time + 0.18);

  const oscGain = ctx.createGain();
  oscGain.gain.setValueAtTime(gain, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.42);

  osc.connect(oscGain);
  oscGain.connect(destination);
  osc.start(time);
  osc.stop(time + 0.45);

  // The strike: a short burst of low-passed noise.
  const noiseDuration = 0.09;
  const noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * noiseDuration), ctx.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) noiseData[i] = Math.random() * 2 - 1;

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;

  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'lowpass';
  noiseFilter.frequency.value = 1400;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(gain * 0.5, time);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, time + noiseDuration);

  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(destination);
  noise.start(time);
}

// Four strikes lead up to one louder, lower downbeat.
const DRUM_PATTERN: { offset: number; pitch: number; gain: number }[] = [
  { offset: 0, pitch: 72, gain: 0.55 },
  { offset: 0.26, pitch: 68, gain: 0.5 },
  { offset: 0.5, pitch: 68, gain: 0.5 },
  { offset: 0.74, pitch: 62, gain: 0.75 },
  { offset: 1.12, pitch: 54, gain: 1 },
];

function playIntroDrums(volume = 0.5) {
  const ctx = getAudioContext();
  if (!ctx) return;
  ensureRunning(ctx);

  const master = createMasterBus(ctx, volume, 0.22, 1.6, 3.2);
  const now = ctx.currentTime;
  for (const hit of DRUM_PATTERN) {
    playDrumHit(ctx, master, now + hit.offset, hit.pitch, hit.gain);
  }
}

/**
 * Browsers refuse sound before the user has touched the page, so the intro waits for the first interaction. Both
 * pointerdown and touchstart are needed: some mobile browsers deliver only one of them.
 */
export function playIntroDrumsOnFirstInteraction(enabled: boolean) {
  if (!enabled || typeof window === 'undefined') return () => {};

  let played = false;
  function handler() {
    if (played) return;
    played = true;
    playIntroDrums();
    window.removeEventListener('pointerdown', handler);
    window.removeEventListener('touchstart', handler);
    window.removeEventListener('keydown', handler);
  }

  window.addEventListener('pointerdown', handler, { once: true });
  window.addEventListener('touchstart', handler, { once: true });
  window.addEventListener('keydown', handler, { once: true });

  return () => {
    window.removeEventListener('pointerdown', handler);
    window.removeEventListener('touchstart', handler);
    window.removeEventListener('keydown', handler);
  };
}

// One low hit under the fanfare, so the rise does not start from silence.
function playImpactHit(ctx: AudioContext, destination: AudioNode, time: number, gain: number) {
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(110, time);
  osc.frequency.exponentialRampToValueAtTime(42, time + 0.24);

  const oscGain = ctx.createGain();
  oscGain.gain.setValueAtTime(gain, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.55);

  osc.connect(oscGain);
  oscGain.connect(destination);
  osc.start(time);
  osc.stop(time + 0.6);
}

// A sine with a triangle for brightness and an octave on top.
function playFanfareNote(ctx: AudioContext, destination: AudioNode, time: number, freqHz: number, gain: number, durationSec = 1.1) {
  const core = ctx.createOscillator();
  core.type = 'sine';
  core.frequency.setValueAtTime(freqHz, time);
  const coreGain = ctx.createGain();
  coreGain.gain.setValueAtTime(0, time);
  coreGain.gain.linearRampToValueAtTime(gain, time + 0.015);
  coreGain.gain.exponentialRampToValueAtTime(0.001, time + durationSec);
  core.connect(coreGain);
  coreGain.connect(destination);
  core.start(time);
  core.stop(time + durationSec + 0.05);

  const bright = ctx.createOscillator();
  bright.type = 'triangle';
  bright.frequency.setValueAtTime(freqHz, time);
  const brightGain = ctx.createGain();
  brightGain.gain.setValueAtTime(0, time);
  brightGain.gain.linearRampToValueAtTime(gain * 0.55, time + 0.015);
  brightGain.gain.exponentialRampToValueAtTime(0.001, time + durationSec * 0.75);
  bright.connect(brightGain);
  brightGain.connect(destination);
  bright.start(time);
  bright.stop(time + durationSec * 0.75 + 0.05);

  const overtone = ctx.createOscillator();
  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(freqHz * 2, time);
  const overtoneGain = ctx.createGain();
  overtoneGain.gain.setValueAtTime(0, time);
  overtoneGain.gain.linearRampToValueAtTime(gain * 0.3, time + 0.02);
  overtoneGain.gain.exponentialRampToValueAtTime(0.001, time + durationSec * 0.6);
  overtone.connect(overtoneGain);
  overtoneGain.connect(destination);
  overtone.start(time);
  overtone.stop(time + durationSec * 0.6 + 0.05);
}

function playFanfare(pattern: { offset: number; freqHz: number; gain: number; duration?: number }[], volume: number, impactGain: number) {
  const ctx = getAudioContext();
  if (!ctx) return;
  ensureRunning(ctx);

  const master = createMasterBus(ctx, volume, 0.32, 2.2, 2.6);
  const now = ctx.currentTime;
  playImpactHit(ctx, master, now, impactGain);
  for (const note of pattern) {
    playFanfareNote(ctx, master, now + note.offset, note.freqHz, note.gain, note.duration ?? 1.1);
  }
}

// A quick rising fourth and fifth, smaller than the fanfare of a milestone.
const SESSION_FANFARE = [
  // G4.
  { offset: 0.05, freqHz: 392, gain: 0.4 },
  // D5.
  { offset: 0.16, freqHz: 587.33, gain: 0.46 },
  // G5, held.
  { offset: 0.28, freqHz: 783.99, gain: 0.55, duration: 1.3 },
];

// Rarer, so clearly bigger than that of a session.
const MILESTONE_FANFARE = [
  // G4.
  { offset: 0.06, freqHz: 392, gain: 0.42 },
  // C5.
  { offset: 0.16, freqHz: 523.25, gain: 0.46 },
  // E5.
  { offset: 0.26, freqHz: 659.25, gain: 0.5 },
  // G5, held.
  { offset: 0.36, freqHz: 783.99, gain: 0.56, duration: 1.6 },
  // C6, together with the G5.
  { offset: 0.36, freqHz: 1046.5, gain: 0.42, duration: 1.6 },
];

export function playSessionCompleteChime(volume = 0.55) {
  playFanfare(SESSION_FANFARE, volume, 0.5);
}

export function playMilestoneChime(volume = 0.65) {
  playFanfare(MILESTONE_FANFARE, volume, 0.65);
}

// Without overtone or long tail: it must say that the time is up, not that something was won.
function playAlarmPulse(ctx: AudioContext, destination: AudioNode, time: number, freqHz: number, gain: number) {
  const core = ctx.createOscillator();
  core.type = 'sine';
  core.frequency.setValueAtTime(freqHz, time);
  const coreGain = ctx.createGain();
  coreGain.gain.setValueAtTime(0, time);
  coreGain.gain.linearRampToValueAtTime(gain, time + 0.01);
  coreGain.gain.setValueAtTime(gain, time + 0.11);
  coreGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
  core.connect(coreGain);
  coreGain.connect(destination);
  core.start(time);
  core.stop(time + 0.18);

  const body = ctx.createOscillator();
  body.type = 'triangle';
  body.frequency.setValueAtTime(freqHz, time);
  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(0, time);
  bodyGain.gain.linearRampToValueAtTime(gain * 0.4, time + 0.01);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
  body.connect(bodyGain);
  bodyGain.connect(destination);
  body.start(time);
  body.stop(time + 0.18);
}

/** Call this from a tap, such as the tick of a set, so the alarm at the end of the rest may sound later without one. */
export function primeAudio() {
  const ctx = getAudioContext();
  if (ctx) ensureRunning(ctx);
}

export function playTimerAlarm(volume = 0.55) {
  const ctx = getAudioContext();
  if (!ctx) return;
  ensureRunning(ctx);

  const master = createMasterBus(ctx, volume, 0.12, 0.9, 2.4);
  const now = ctx.currentTime;
  // A5.
  const freq = 880;
  const offsets = [0, 0.24, 0.48, 0.78];
  offsets.forEach((offset, i) => {
    playAlarmPulse(ctx, master, now + offset, freq, i === offsets.length - 1 ? 0.6 : 0.5);
  });
}
