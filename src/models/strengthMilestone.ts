// ASCEND: een gehaalde krachtmijlpaal (Krachtblok-wizard fase 4, ontwerp 4.4 en R34-R36).
//
// Append-only, net als SkillStepProgress en GoalMilestoneProgress: een rij wordt alleen toegevoegd en nooit
// herschreven of weggegooid, ook niet als je gewicht, je figuur of de treden later veranderen. Wat er toen gold,
// staat op de rij (lichaamsgewicht, figuur), zodat de tekst later hetzelfde blijft. Klaar is nooit een vlag: een
// rij bestaat omdat een training hem haalde, en wijst naar die training.
//
// Eigen opslag (storage/strengthMilestones.ts, MetaRepo-sleutel `strengthMilestones`), in een back-up onder
// `payload.strengthMilestones`. De planner leest hem nergens.

import type { Figure } from '../engine/figureSettings';

export interface StrengthMilestoneRow {
  // Uniek per mijlpaal en figuur (R34): `lift:squat:2|man`, `volhouden:50`, `vooruitgang:back-squat`.
  id: string;
  // `lift:<lift>:<trede 1-3>`, `volhouden:<aantal>`, `volhouden:blok` of `vooruitgang:<oefening>`.
  milestoneId: string;
  // JJJJ-MM-DD: de dag van de training die hem haalde.
  clearedDate: string;
  // De training die hem haalde. Alleen voor een rij met dit log komt er een melding na Klaar (R36).
  sourceSessionLogId: string;
  // De set die telde. Bij optrekken alleen `reps`; bij volhouden geen van beide.
  weightKg?: number;
  reps?: number;
  // Het lichaamsgewicht waarmee gerekend is (hoogstens 113), alleen bij een trede in kilo's.
  bodyKg?: number;
  // De kolom van de trede (man of vrouw), alleen bij een tilmijlpaal. Een andere waarde (van een nieuwere versie)
  // blijft staan maar telt nergens mee (isFigure).
  figure?: Figure | (string & {});
  // Bij eigen vooruitgang: de oefening (id uit de lijst of `naam:<naam>`), de naam zoals hij in de app heet en
  // het gewicht van je start (de middelste van je eerste drie trainingen).
  exerciseKey?: string;
  exerciseName?: string;
  startKg?: number;
  // Wanneer de rij in de lijst kwam (ISO-tijdstip). Optioneel: oudere rijen hebben het niet. Alleen gebruikt om een
  // mijlpaal en een keuze op dezelfde dag op volgorde te zetten (engine/strengthLevel.ts#levelProposal, R31).
  recordedAt?: string;
  // Velden van een nieuwere versie blijven bij het terugschrijven staan.
  [extra: string]: unknown;
}

export const isFigure = (v: unknown): v is Figure => v === 'man' || v === 'vrouw';

// Wat er in de opslag staat en in een back-up.
export interface StrengthMilestoneStore {
  rows: StrengthMilestoneRow[];
}
