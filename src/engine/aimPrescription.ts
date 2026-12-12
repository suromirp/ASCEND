// ASCEND: herhalingen en sets per oefening uit je doel (Krachtblok-wizard, docs/ontwerp/Krachtblok wizard ontwerp en
// bouwplan 2026-12-05.md, 5.2). Alleen voor trainingen die de regel samenstelt (weekFromRules.ts#toSlots); Forge leest
// de tekst van het slot zoals altijd (forgeWorkout.ts#parseReps) en het plan wint van het afgeleide bereik
// (strengthModel.ts#prescribe). Hier verandert dus geen rekenkern.
//
// Met "Herhalingen volgen je doel" uit (instelling repsFollowAim) blijven de drie teksten van nu (fixedReps); het doel
// stuurt dan alleen het aantal sets. Het hoogste aantal sets per oefening geldt altijd.
//
// Puur: geen klok, geen opslag.

import type { StrengthAim } from './strengthSettings';

// De soort oefening voor het voorschrift: een grote (samengestelde) oefening, een kleine, kuit, scheen, romp, of een
// houding op tijd.
export type RepsKind = 'groot' | 'klein' | 'kuit' | 'scheen' | 'romp' | 'houding';

export interface AimPrescription {
  // De tekst van het slot: "6-10", of "45s" voor een houding.
  reps: string;
  // Hoogstens zoveel sets per oefening per training.
  maxSets: number;
}

// Een houding loopt op tijd (forgeWorkout.ts#parseReps leest "45s").
const HOLD = '45s';

// Hoogstens zoveel sets per oefening: 5 zoals de regel altijd deed, Algemene fitheid 3.
export const AIM_MAX_SETS: Record<StrengthAim, number> = { hypertrofie: 5, kracht: 5, lopen_bergen: 5, fitheid: 3 };

// De herhalingen per doel en soort. Bij Maximale kracht krijgt de eerste grote oefening van de dag (de kern) 3 tot 6.
// De scheen staat niet in 5.2: hij houdt 12 tot 15, behalve bij Algemene fitheid ("alles 8 tot 12").
const REPS: Record<StrengthAim, Record<Exclude<RepsKind, 'houding'>, string>> = {
  hypertrofie: { groot: '6-10', klein: '10-15', kuit: '12-15', scheen: '12-15', romp: '10-15' },
  kracht: { groot: '5-8', klein: '8-12', kuit: '8-12', scheen: '12-15', romp: '8-12' },
  lopen_bergen: { groot: '8-12', klein: '8-12', kuit: '12-20', scheen: '12-15', romp: '10-15' },
  fitheid: { groot: '8-12', klein: '8-12', kuit: '8-12', scheen: '8-12', romp: '8-12' },
};
const FIRST_HEAVY = '3-6';

export function aimPrescription(aim: StrengthAim, kind: RepsKind, opts: { first?: boolean } = {}): AimPrescription {
  const maxSets = AIM_MAX_SETS[aim];
  if (kind === 'houding') return { reps: HOLD, maxSets };
  if (aim === 'kracht' && kind === 'groot' && opts.first) return { reps: FIRST_HEAVY, maxSets };
  return { reps: REPS[aim][kind], maxSets };
}

// De drie teksten van nu (en de houding), voor als de instelling uit staat: kuit en scheen 12 tot 15, grote oefeningen
// 6 tot 10, de rest 10 tot 12.
export function fixedReps(kind: RepsKind): string {
  if (kind === 'houding') return HOLD;
  if (kind === 'kuit' || kind === 'scheen') return '12-15';
  return kind === 'groot' ? '6-10' : '10-12';
}
