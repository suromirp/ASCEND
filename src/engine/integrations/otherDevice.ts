// The same movement on another machine: per machine the last training as it was logged. Never a ratio, a difference in
// kilos or an order by weight, because two machines do not weigh the same. Exercises with body weight and steps of a
// ladder (FAMILY_ONLY) are no other machine.

import { FAMILY, FAMILY_ONLY, NUANCE } from '../../data/exerciseFamilies';
import type { Exercise } from '../../models/exercise';
import { NUANCE_TEXT } from '../forge/session/forgeWorkout/exerciseSwap';
import type { ExerciseHistory } from '../forge/program/strengthHistory';
import { isWorkSet } from '../forge/session/workSets';

export interface OtherDeviceRow {
  key: string;
  name: string;
  nuance?: string;
  date: string;
  trainingName: string;
  /** The heaviest working set as logged; without a weight only the reps. */
  weightKg?: number;
  reps: number;
}

const isDevice = (e: Exercise | undefined): e is Exercise =>
  !!e && e.resistance !== 'bodyweight' && e.resistance !== 'assisted_bodyweight' && !FAMILY_ONLY.has(e.id);

function nuanceText(id: string): string | undefined {
  const parts = (NUANCE.get(id) ?? []).map((n) => NUANCE_TEXT[n]?.on).filter((t): t is string => !!t);
  if (parts.length === 0) return undefined;
  const text = parts.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function otherDevices(own: ExerciseHistory, all: readonly ExerciseHistory[]): OtherDeviceRow[] {
  const me = own.exercise;
  if (!isDevice(me)) return [];
  const family = FAMILY.get(me.id);
  if (!family) return [];
  const out: OtherDeviceRow[] = [];
  for (const h of all) {
    const ex = h.exercise;
    if (h.key === own.key || !isDevice(ex) || FAMILY.get(ex.id) !== family) continue;
    const last = [...h.sessions].filter((s) => s.sets.some(isWorkSet)).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!last) continue;
    const work = last.sets.filter((s) => isWorkSet(s) && s.reps > 0);
    if (work.length === 0) continue;
    // The heaviest set, and at an equal weight the one with the most reps.
    const top = work.reduce((best, s) => ((s.weightKg ?? 0) > (best.weightKg ?? 0) || ((s.weightKg ?? 0) === (best.weightKg ?? 0) && s.reps > best.reps) ? s : best));
    const nuance = nuanceText(ex.id);
    out.push({ key: h.key, name: h.name, ...(nuance ? { nuance } : {}), date: last.date, trainingName: last.trainingName, ...(top.weightKg !== undefined && top.weightKg > 0 ? { weightKg: top.weightKg } : {}), reps: top.reps });
  }
  // The machine used last comes first; never by weight.
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
}
