// The sounds of the rest timer in Forge: what sounds and when. utils/sound.ts makes the sound.

export type RestSound =
  | 'pickaxe'
  | 'cornu'
  | 'vikinghorn'
  | 'drum'
  | 'bianzhong'
  | 'hyoshigi'
  | 'templebell'
  | 'clearbell'
  | 'lyre';

export type RestVolume = 'soft' | 'normal' | 'clear';

export const REST_SOUNDS: readonly RestSound[] = ['pickaxe', 'cornu', 'vikinghorn', 'drum', 'bianzhong', 'hyoshigi', 'templebell', 'clearbell', 'lyre'];
const REST_VOLUMES: readonly RestVolume[] = ['soft', 'normal', 'clear'];

export const DEFAULT_REST_SOUND: RestSound = 'clearbell';
export const DEFAULT_REST_VOLUME: RestVolume = 'normal';

// The headings in the sheet, in this order.
export const REST_SOUND_GROUPS: readonly { title: string; sounds: readonly RestSound[] }[] = [
  { title: 'Bergen', sounds: ['pickaxe'] },
  { title: 'Rome', sounds: ['cornu'] },
  { title: 'Noorden', sounds: ['vikinghorn', 'drum'] },
  { title: 'Oosten', sounds: ['bianzhong', 'hyoshigi', 'templebell'] },
  { title: 'Overig', sounds: ['clearbell', 'lyre'] },
];

// A recording in public/sounds/ (source and licence in public/sounds/SOURCES.md). A sound without a recording is made
// with Web Audio, and when loading fails the clear bell sounds. Add a recording here only once the file is in
// public/sounds/; a test checks that.
export const REST_SOUND_FILES: Partial<Record<RestSound, string>> = {};

// Always works as long as sound is possible: made, without a file.
export const FALLBACK_REST_SOUND: RestSound = 'clearbell';

// Older stored choices go to the nearest one that still exists.
const LEGACY: Record<string, RestSound> = {
  chime: 'clearbell',
  bell: 'clearbell',
  beep: 'clearbell',
  whistle: 'clearbell',
  gong: 'templebell',
  boxing: 'clearbell',
  cowbell: 'clearbell',
};

// Reads a stored value defensively: anything unknown is undefined, and then the advice holds.
export function readRestSound(raw: unknown): RestSound | undefined {
  if (typeof raw !== 'string') return undefined;
  if ((REST_SOUNDS as readonly string[]).includes(raw)) return raw as RestSound;
  return Object.prototype.hasOwnProperty.call(LEGACY, raw) ? LEGACY[raw] : undefined;
}

export function readRestVolume(raw: unknown): RestVolume | undefined {
  return REST_VOLUMES.find((v) => v === raw);
}

// The loudness before the peak limit. The limiter at the end is the same for all three, so 'clear' sounds fuller but
// never peaks above the limit.
export const REST_VOLUME_GAIN: Record<RestVolume, number> = { soft: 0.35, normal: 0.6, clear: 0.9 };

// The normal sound (next set), the one for a next exercise, or the soft tick beforehand.
export type RestCue = 'set' | 'exercise' | 'pre';

export function restCue(nextExercise: boolean | undefined, otherForExercise: boolean): RestCue {
  return nextExercise && otherForExercise ? 'exercise' : 'set';
}

// The tick comes 10 seconds before the end. Not for a rest of 15 seconds or less, where it would come right after
// ticking off the set.
export const PRE_TICK_SECONDS = 10;
const PRE_TICK_MIN_REST_SECONDS = 15;

// In how many milliseconds the tick must sound, or null when it does not belong: off, a short rest, or the moment has
// passed.
export function preTickDelay(rest: { endsAt: number; total: number }, now: number, enabled: boolean): number | null {
  if (!enabled || rest.total <= PRE_TICK_MIN_REST_SECONDS) return null;
  const at = rest.endsAt - PRE_TICK_SECONDS * 1000;
  const delay = at - now;
  // More than a second late because the app was away: no tick any more, the end comes soon.
  if (delay < -PRE_TICK_LATE_MS) return null;
  return Math.max(0, delay);
}

const PRE_TICK_LATE_MS = 1000;

// Checked again when the timer fires: a timer stands still while the app is away and fires after all when it returns.
// Allowed until one second after the moment of the tick, so never after the end.
export function preTickStillDue(endsAt: number, now: number): boolean {
  return now <= endsAt - PRE_TICK_SECONDS * 1000 + PRE_TICK_LATE_MS;
}

// How long other audio gets softer (Android audio focus with ducking): as long as the sound rings plus a short tail,
// so your music does not jump back while the bell still rings. `length` is the time until the repeat for a next
// exercise, `ring` how long one sound rings (utils/restBell.ts).
const DUCK_TAIL_MS = 400;
const DUCK_PRE_MS = 600;
export const DUCK_MAX_MS = 8000;
export const REPEAT_GAP_S = 0.12;

export function restCueDuckMs(voice: { length: number; ring: number }, cue: RestCue): number {
  if (cue === 'pre') return DUCK_PRE_MS;
  const seconds = cue === 'exercise' ? voice.length + REPEAT_GAP_S + voice.ring : voice.ring;
  return Math.min(DUCK_MAX_MS, Math.round(seconds * 1000) + DUCK_TAIL_MS);
}

// What the bell did: it rang, the clear bell rang instead of a recording, or nothing because the phone allows no sound
// now (utils/restBell.ts).
export type RestBellOutcome = 'played' | 'fallback' | 'blocked';

// Never silent without a sign: when you chose only sound and the phone does not allow it, it vibrates anyway in the
// rhythm of your sound.
export function vibrateInstead(channels: { sound: boolean; vibrate: boolean }, outcome: RestBellOutcome): boolean {
  return channels.sound && !channels.vibrate && outcome === 'blocked';
}

// What the settings say below a sound that did not play as chosen; null when it went well.
export function listenNotice(outcome: RestBellOutcome): string | null {
  if (outcome === 'blocked') return 'Je telefoon laat nu geen geluid toe. Tik nog een keer op Luister.';
  if (outcome === 'fallback') return 'De opname laadde niet, je hoorde de heldere bel. Met netwerk lukt het de volgende keer.';
  return null;
}
