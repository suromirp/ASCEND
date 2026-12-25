// An open complaint on the upper body or back gives a short hint in Forge at the exercises that load that spot. It is
// only text and never changes the planning. Legs and feet are not here: they go through the leg index and PAIN-SPOT.

import type { InjuryKind, InjurySeverity, InjuryNote } from '../../models/injury';
import type { Exercise, MuscleGroup } from '../../models/exercise';
import { isOpenOn, isSoreness } from './injuryKind';
import { servesMuscle } from '../forge/muscles/muscleVolume';
import { isLegSpot } from './legSpots';

// Spot (part of the name of the complaint) to the muscles that work there. A spot that is not here gives no hint.
const SPOT_MUSCLES: [string, MuscleGroup[]][] = [
  ['schouder', ['front_delts', 'side_delts', 'rear_delts']],
  ['elleboog', ['biceps', 'triceps']],
  ['pols', ['forearms']],
  ['onderarm', ['forearms']],
  ['nek', ['traps']],
  ['bovenrug', ['upper_back', 'traps']],
  ['borst', ['chest']],
  ['onderrug', ['lower_back']],
];

export function complaintMuscles(bodyPart: string): MuscleGroup[] {
  const name = bodyPart.toLowerCase();
  return SPOT_MUSCLES.filter(([part]) => name.includes(part)).flatMap(([, muscles]) => muscles);
}

export interface ForgeComplaintHint {
  text: string;
  serious: boolean;
}

/**
 * The worst open pain complaint (Matig or Ernstig, like PAIN-SPOT) on a spot the exercise loads. Licht gives no hint:
 * training goes on as usual.
 */
export function forgeComplaintHint(exercise: Exercise | undefined, injuries: InjuryNote[], today: string): ForgeComplaintHint | undefined {
  if (!exercise) return undefined;
  const hits = injuries
    .filter((n) => isOpenOn(n, today) && !isSoreness(n) && n.severity !== 'licht' && n.date <= today)
    .filter((n) => complaintMuscles(n.bodyPart).some((m) => servesMuscle(exercise, m)))
    .sort((a, b) => Number(b.severity === 'ernstig') - Number(a.severity === 'ernstig') || b.date.localeCompare(a.date));
  const note = hits[0];
  if (!note) return undefined;
  const where = note.bodyPart.toLowerCase();
  return note.severity === 'ernstig'
    ? { serious: true, text: `Pijn aan je ${where}, meer dan 5. Sla dit liever over of ruil.` }
    : { serious: false, text: `Pijn aan je ${where}. Ga lichter, stop bij pijn, of ruil.` };
}

/**
 * What happens after the report, in one sentence. The hint for the upper body is only text, so its sentence promises
 * no Akkoord.
 */
export function afterReportLine(kind: InjuryKind, severity: InjurySeverity | undefined, bodyPart: string): string {
  if (kind !== 'pijn' || !severity || severity === 'licht') return 'Je planning verandert niet.';
  if (isLegSpot(bodyPart)) return 'Op Vandaag kan een voorstel staan voor je trainingen. Je planning verandert pas na Akkoord.';
  if (complaintMuscles(bodyPart).length > 0) return 'Forge zet een hint bij oefeningen voor deze plek.';
  return 'Je planning verandert niet.';
}
