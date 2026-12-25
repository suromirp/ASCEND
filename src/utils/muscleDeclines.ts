// Which mountain muscles you answered with "Liever niet". Only a reminder not to ask again, so it is not in the
// backup. Without storage the notice simply returns.

import { MUSCLE_GROUPS } from '../models/exercise';
import type { MuscleDecline } from '../engine/forge/muscles/mountainMuscles';

const KEY = 'ascend.bergspieren.nee';
const MAX = 12;

export function readMuscleDeclines(): MuscleDecline[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((d): d is MuscleDecline => !!d && typeof d === 'object'
      && ([...MUSCLE_GROUPS, 'balance', 'legs'] as readonly unknown[]).includes((d as MuscleDecline).muscle)
      && typeof (d as MuscleDecline).weekStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test((d as MuscleDecline).weekStart));
  } catch {
    return [];
  }
}

export function rememberMuscleDecline(decline: MuscleDecline): void {
  try {
    const next = [...readMuscleDeclines().filter((d) => d.muscle !== decline.muscle), decline].slice(-MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // No storage: the notice returns next time.
  }
}

/** "Alles verwijderen" clears this reminder too. */
export function clearMuscleDeclines(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // No storage: nothing to clear.
  }
}
