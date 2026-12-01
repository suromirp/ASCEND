// ASCEND: "Ook op een ander toestel" onder de geschiedenis van een oefening in Forge (I-235, deel B). Puur.
//
// Dezelfde beweging op een ander toestel (dezelfde familie, data/exerciseFamilies.ts): per toestel de laatste
// training met het zwaarste gewicht en de herhalingen zoals ze in het log staan. Nooit een verhouding, nooit een
// verschil in kilo, geen lijn en geen sortering op gewicht: twee toestellen wegen niet hetzelfde (I-236 later).
// Oefeningen met eigen gewicht en ladderstappen (FAMILY_ONLY) zijn geen ander toestel en staan er niet in.
// De geschiedenis komt uit strengthHistory.ts#exerciseHistories, dus een correctie "Dit was eigenlijk" telt mee.

import { FAMILY, FAMILY_ONLY, NUANCE } from '../data/exerciseFamilies';
import type { Exercise } from '../models/exercise';
import { NUANCE_TEXT } from './forgeWorkout';
import type { ExerciseHistory } from './strengthHistory';
import { isWorkSet } from './workSets';

export interface OtherDeviceRow {
  key: string;
  name: string;
  // Wat het toestel anders maakt (de nuance), als die er is.
  nuance?: string;
  date: string;
  trainingName: string;
  // De zwaarste werkset zoals gelogd; zonder gewicht alleen de herhalingen.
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
    // De zwaarste set; bij gelijk gewicht die met de meeste herhalingen.
    const top = work.reduce((best, s) => ((s.weightKg ?? 0) > (best.weightKg ?? 0) || ((s.weightKg ?? 0) === (best.weightKg ?? 0) && s.reps > best.reps) ? s : best));
    const nuance = nuanceText(ex.id);
    out.push({ key: h.key, name: h.name, ...(nuance ? { nuance } : {}), date: last.date, trainingName: last.trainingName, ...(top.weightKg !== undefined && top.weightKg > 0 ? { weightKg: top.weightKg } : {}), reps: top.reps });
  }
  // Het laatst gebruikte toestel eerst; nooit op gewicht.
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
}
