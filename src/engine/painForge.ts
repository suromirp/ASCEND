// ASCEND: een open klacht op het bovenlichaam (of de rug) geeft in Forge een korte hint bij de oefeningen die die plek
// belasten, met Ruilen als optie (I-258, I-265; naast PAIN-SPOT in engine/painProposal.ts, I-243). Alleen tekst: een
// hint verandert de planning nooit. Welke oefening een plek belast volgt uit de spieren van de oefening
// (primary of secondary, `servesMuscle`). Been en voet horen er niet bij: die lopen via de beenindex en PAIN-SPOT.
// Puur: geen React, geen opslag.

import type { InjuryKind, InjurySeverity, InjuryNote } from '../models/injury';
import type { Exercise, MuscleGroup } from '../models/exercise';
import { isOpenOn, isSoreness } from './injuryKind';
import { servesMuscle } from './muscleVolume';
import { isLegSpot } from './legSpots';

// Plek (deel van de klachtnaam) naar de spieren die er werk doen. Een plek zonder regel krijgt geen hint.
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

// De hint bij een oefening: de ergste open pijnklacht (Matig of Ernstig, zoals PAIN-SPOT) op een plek die de oefening
// belast. Licht blijft zonder hint: je traint gewoon door.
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

// Wat er na het melden gebeurt, in één zin. Spierpijn, stijf en Licht veranderen niets; pijn op Matig of Ernstig geeft
// een voorstel (benen en lopen, PAIN-SPOT) of een hint in Forge (bovenlichaam en rug), en de planning verandert
// pas na Akkoord; de hint voor het bovenlichaam is alleen tekst en belooft geen Akkoord.
export function afterReportLine(kind: InjuryKind, severity: InjurySeverity | undefined, bodyPart: string): string {
  if (kind !== 'pijn' || !severity || severity === 'licht') return 'Je planning verandert niet.';
  if (isLegSpot(bodyPart)) return 'Op Vandaag kan een voorstel staan voor je trainingen. Je planning verandert pas na Akkoord.';
  if (complaintMuscles(bodyPart).length > 0) return 'Forge zet een hint bij oefeningen voor deze plek.';
  return 'Je planning verandert niet.';
}
