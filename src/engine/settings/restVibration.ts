// The vibration at the end of the rest has the rhythm of the chosen sound, so what you hear and feel is the same. A
// pattern is the list of navigator.vibrate: vibrate, pause, vibrate, and so on, starting and ending with a vibration.
// No pulse is shorter than 70 ms, because many Android motors drop very short ones (utils/haptics.ts).

import type { RestAlert } from '../forge/program/strengthSettings/strengthChoices';
import { readRestSound, type RestCue, type RestSound } from './restSounds';

// The fallback: three clear pulses, the last one long. A sound without a pattern of its own uses it, and so does
// CountdownTimer.
export const REST_ALARM_PATTERN: readonly number[] = [250, 120, 250, 120, 400];

const PATTERNS: Record<RestSound, readonly number[]> = {
  // Pickaxe on rock: one dry click.
  pickaxe: [110],
  // Cornu: one long call.
  cornu: [700],
  // Viking horn: one long, low call that dies away.
  vikinghorn: [900],
  // Drum: three slow, heavy beats.
  drum: [160, 260, 160, 260, 220],
  // Bronze bells: three notes.
  bianzhong: [90, 140, 90, 140, 200],
  // Hyōshigi: two wooden claps.
  hyoshigi: [80, 160, 80],
  // Temple bell: one deep stroke with a long tail.
  templebell: [800],
  // Clear bell: two short, high strokes.
  clearbell: [90, 110, 90],
  // Lyre: one plucked string.
  lyre: [350],
};

// An older choice reads as the new one (engine/settings/restSounds.ts); an unknown or missing sound keeps the
// fallback.
export function restVibrationPattern(sound: RestSound | string | undefined): number[] {
  const known = readRestSound(sound);
  return [...(known ? PATTERNS[known] : REST_ALARM_PATTERN)];
}

// For a next exercise the pattern plays twice with a short pause, just as the sound does.
export function restVibrationFor(sound: RestSound | string | undefined, cue: RestCue): number[] {
  const one = restVibrationPattern(sound);
  if (cue === 'pre') return [70];
  return cue === 'exercise' ? [...one, 250, ...one] : one;
}

export function restAlertChannels(alert: RestAlert): { sound: boolean; vibrate: boolean } {
  return { sound: alert === 'sound_vibrate' || alert === 'sound', vibrate: alert === 'sound_vibrate' || alert === 'vibrate' };
}
