// The sounds of a guided run for the phone. They come with the web app, so a new one needs no new APK. The phone plays
// plain wav, so a tone is unpacked here first.

import type { CueKey, CueSound } from '../models/turnCue';
import { CUE_SOUNDS, cueLabels, cueSide, onlySpoken, toneOf, type CueChoice, type CueTone } from '../engine/route/turns/cueChoice';
import type { RunStep } from '../engine/running/runSteps';
import { guideText } from '../text/guide';
import type { CueAudio, CueSounds } from './routeCues';

const RATE = 22_050;
const HEADER = 44;

type Decode = (file: ArrayBuffer) => Promise<Pick<AudioBuffer, 'numberOfChannels' | 'length' | 'getChannelData'>>;

const decodeInBrowser: Decode = (file) => new OfflineAudioContext(2, 1, RATE).decodeAudioData(file);

/** A stereo wav with 16-bit samples: the left turn is louder in the left ear. */
export function wavOf(left: Float32Array, right: Float32Array): Uint8Array {
  const bytes = left.length * 4;
  const out = new Uint8Array(HEADER + bytes);
  const view = new DataView(out.buffer);
  const tag = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF');
  view.setUint32(4, 36 + bytes, true);
  tag(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, bytes, true);
  const sample = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 32_767);
  for (let i = 0; i < left.length; i++) {
    view.setInt16(HEADER + i * 4, sample(left[i]), true);
    view.setInt16(HEADER + i * 4 + 2, sample(right[i]), true);
  }
  return out;
}

function base64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

/** Undefined when the file is not there; then the phone only vibrates or speaks. */
export async function toneWav(tone: CueTone, key: CueSound, { fetchImpl = fetch, decode = decodeInBrowser }: { fetchImpl?: typeof fetch; decode?: Decode } = {}): Promise<string | undefined> {
  try {
    const answer = await fetchImpl(`${import.meta.env.BASE_URL}sounds/cues/${tone}/${key}.ogg`);
    if (!answer.ok) return undefined;
    const sound = await decode(await answer.arrayBuffer());
    const left = sound.getChannelData(0);
    return base64(wavOf(left, sound.numberOfChannels > 1 ? sound.getChannelData(1) : left));
  } catch {
    return undefined;
  }
}

const spokenAt = (key: CueSound) => (key in guideText.spoken ? { sayAt: guideText.spoken[key as CueKey] } : {});

/** What the phone needs for one cue. A word keeps the tone behind it, for a phone without a voice. */
export async function cueAudio(choice: CueChoice, key: CueSound, options?: Parameters<typeof toneWav>[2]): Promise<CueAudio> {
  if (choice.kind === 'silent') return {};
  const wav = onlySpoken(key) ? undefined : await toneWav(choice.tone, toneOf(key), options);
  const side = cueSide(key);
  return {
    ...(wav ? { wav } : {}),
    ...(choice.kind === 'word' ? { say: key === 'wrongWay' ? guideText.wrongWaySaid : cueLabels()[key], ...spokenAt(key), pan: side === 'left' ? -1 : side === 'right' ? 1 : 0 } : {}),
  };
}

export async function cueSounds(choice: CueChoice, options?: Parameters<typeof toneWav>[2]): Promise<CueSounds> {
  return Object.fromEntries(await Promise.all(CUE_SOUNDS.map(async (key) => [key, await cueAudio(choice, key, options)])));
}

function said(seconds: number): string {
  const { minutes, seconds: rest } = guideText.steps;
  const whole = Math.floor(seconds / 60);
  return [whole > 0 ? minutes(whole) : '', seconds % 60 > 0 ? rest(Math.round(seconds % 60)) : ''].filter(Boolean).join(' ');
}

const BETWEEN = new Set<RunStep['part']>(['recover', 'down']);

function stepSaid(step: RunStep | undefined): string {
  if (!step) return guideText.steps.over;
  const pace = step.pace && Math.round((step.pace.fast + step.pace.slow) / 10) * 5;
  // Only where the block begins again: one number each time is enough.
  const turn = step.turn && !BETWEEN.has(step.part) ? guideText.steps.turn(step.turn.n, step.turn.of) : '';
  return [guideText.steps.said[step.part], turn, step.seconds ? said(step.seconds) : '', pace ? guideText.steps.pace(guideText.steps.minutes(Math.floor(pace / 60)), pace % 60) : ''].filter(Boolean).join(', ');
}

/**
 * What you hear at each step of the training, and at its end. Also with a tone it is a word: a tone cannot say what to do.
 * A phone without a voice gives the tone of being on the route.
 */
export function stepSounds(choice: CueChoice, steps: readonly RunStep[], sounds: CueSounds): CueSounds {
  if (choice.kind === 'silent') return {};
  const wav = sounds.on?.wav;
  return Object.fromEntries([...steps, undefined].map((step, i) => [`step${i}`, { ...(wav ? { wav } : {}), say: stepSaid(step) }]));
}

/** Why a new route is a long one or turns you round, in words with a tone chosen too: a tone cannot say that. */
export function longerSounds(choice: CueChoice, sounds: CueSounds): CueSounds {
  if (choice.kind === 'silent') return {};
  const made = (wav: string | undefined, { say, sayAt }: { say: string; sayAt: string }) => ({ ...(wav ? { wav } : {}), say, sayAt });
  const text = guideText.newRouteSaid;
  return { longer: made(sounds.on?.wav, text.longer), aroundLonger: made(sounds.around?.wav, text.aroundLonger), aroundBack: made(sounds.around?.wav, text.aroundBack) };
}
