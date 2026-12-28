// The sound of the opening screen, only in the Android app: a browser refuses sound before a tap, and a sound at the
// first tap comes at a random moment. It follows the clock of the logo (.alogo-play in index.css): the last chord falls
// when the path reaches the summit, at 1.55 s. What is not ready in time stays silent, never late.

import { deviceShell } from '../integrations/deviceShell';
import { getAudioContext } from './sound';

const FILE = 'sounds/opening/horn.ogg';
// Soft on purpose: nobody asked for this sound, and it often comes early in the morning.
const VOLUME = 0.5;
const KEY = 'ascend.openingSound';

// Later than this only the last chord would be left. Until then the sound joins the logo halfway.
const START_LIMIT_MS = 1000;

/** The setting loads only after the opening screen, so it is kept for the next time. */
export function rememberOpeningSound(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // No storage: no opening sound.
  }
}

function wanted(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

async function load(ctx: AudioContext): Promise<AudioBuffer> {
  const answer = await fetch(`${import.meta.env.BASE_URL}${FILE}`);
  if (!answer.ok) throw new Error(`opening sound ${answer.status}`);
  return ctx.decodeAudioData(await answer.arrayBuffer());
}

interface Ready {
  ctx: AudioContext;
  sound: AudioBuffer;
}
let ready: Promise<Ready | null> | undefined;
let asked = false;

/** Before the first render, because a phone is busy while the app starts: the sound then waits for the logo. */
export function prepareOpeningSound(): void {
  const room = deviceShell().roomForSound;
  if (ready || !room || !wanted()) return;
  ready = room().then(async (free) => {
    // Only after the answer: an output that ASCEND opens itself could count as music that plays.
    const ctx = free ? getAudioContext() : null;
    if (!ctx) return null;
    // A new context starts a moment later by itself; this waits for it.
    const [sound] = await Promise.all([load(ctx), ctx.resume()]);
    return { ctx, sound };
  }).catch(() => null);
}

/** Call it when the logo appears. It sounds at most once per page load. */
export async function playOpeningSound(): Promise<'played' | 'silent'> {
  if (asked) return 'silent';
  asked = true;
  const start = performance.now();
  prepareOpeningSound();
  try {
    const got = await ready;
    if (!got) return 'silent';
    const { ctx, sound } = got;
    const late = performance.now() - start;
    if (ctx.state !== 'running' || late > START_LIMIT_MS || document.visibilityState !== 'visible') return 'silent';
    const source = ctx.createBufferSource();
    source.buffer = sound;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(VOLUME, ctx.currentTime + 0.06);
    source.connect(gain);
    gain.connect(ctx.destination);
    // Skips what the logo has already done, so the summit still falls together.
    source.start(0, late / 1000);
    const leave = () => {
      if (document.visibilityState !== 'visible') source.stop();
    };
    document.addEventListener('visibilitychange', leave);
    source.onended = () => document.removeEventListener('visibilitychange', leave);
    return 'played';
  } catch {
    return 'silent';
  }
}
