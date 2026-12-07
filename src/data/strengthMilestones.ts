// ASCEND: de krachtmijlpalen als gegevens (Krachtblok-wizard fase 4, docs/ontwerp/Krachtblok wizard ontwerp en
// bouwplan 2026-12-05.md, 4.4 en 4.8; besluit docs/beslissingen/2026-12-05-krachtblok-wizard.md).
//
// Per hoofdoefening drie treden als veelvoud van je lichaamsgewicht, altijd voor 5 herhalingen, in twee kolommen:
// man en vrouw (de bestaande instelling Figuur, engine/figureSettings.ts). Optrekken telt in herhalingen met eigen
// gewicht. Er bestaat geen wetenschappelijke norm voor recreatieve sporters: de treden liggen aan de voorzichtige
// kant van grote verzamelingen trainingslogs (waarschijnlijk voor de richting, gok voor de afronding op 0,05).
//
// Alleen stang en halters tellen voor een trede: een toestel telt per sportschool anders (katrol, wrijving, eigen
// gewicht van het toestel). Dat is de enige reden; vrije gewichten zijn niet beter. Er wordt nooit omgerekend van
// het ene naar het andere. Toestellen tellen wel voor eigen vooruitgang en voor volhouden.
// Roeien telt alleen met de stang: de treden gaan over het gewicht van de stang, en een halter per hand is een ander
// getal (Warden fase 4). Roeien met een halter telt wel voor eigen vooruitgang.
//
// Ook het onderdeel per oefening staat hier (4.8): Bovenlichaam of Benen en bil, via de hoofdspier. De romp heeft
// geen eigen niveau en geen onderdeel. Puur: geen opslag, geen klok.

import { EXERCISES, exerciseById } from './exercises';
import type { Exercise, MovementPattern, MuscleGroup } from '../models/exercise';
import type { Figure } from '../engine/figureSettings';

// De twee onderdelen met een eigen niveau (4.8). In de opslag `boven` en `benen`.
export type StrengthPart = 'boven' | 'benen';
export const STRENGTH_PARTS: readonly StrengthPart[] = ['boven', 'benen'];
export const PART_LABEL: Record<StrengthPart, string> = { boven: 'Bovenlichaam', benen: 'Benen en bil' };

export type LiftId = 'squat' | 'bankdrukken' | 'deadlift' | 'drukken' | 'roeien' | 'optrekken';

export interface LiftMilestone {
  id: LiftId;
  // Hoe de oefening in een zin heet: "Squat: 100 kg voor 5".
  label: string;
  // Met lidwoord, midden in een zin: "1,25 keer je gewicht op de squat".
  inSentence: string;
  part: StrengthPart;
  // De oefeningen uit de lijst die voor deze rij tellen. Een andere oefening (de Roemeense deadlift, de beenpers)
  // telt nooit, ook niet als hij lijkt.
  exerciseIds: readonly string[];
  // 'ratio': veelvoud van je lichaamsgewicht voor 5 herhalingen. 'reps': herhalingen met eigen gewicht.
  measure: 'ratio' | 'reps';
  steps: Record<Figure, readonly [number, number, number]>;
}

// De getallen uit 4.4. Een test legt ze vast.
export const LIFT_MILESTONES: readonly LiftMilestone[] = [
  { id: 'squat', label: 'Squat', inSentence: 'de squat', part: 'benen', exerciseIds: ['back-squat'], measure: 'ratio', steps: { man: [1.0, 1.25, 1.5], vrouw: [0.65, 0.85, 1.1] } },
  { id: 'bankdrukken', label: 'Bankdrukken', inSentence: 'de bankdruk', part: 'boven', exerciseIds: ['bench-press'], measure: 'ratio', steps: { man: [0.75, 0.9, 1.1], vrouw: [0.4, 0.5, 0.65] } },
  { id: 'deadlift', label: 'Deadlift', inSentence: 'de deadlift', part: 'benen', exerciseIds: ['deadlift', 'sumo-deadlift'], measure: 'ratio', steps: { man: [1.25, 1.5, 1.75], vrouw: [0.85, 1.1, 1.3] } },
  { id: 'drukken', label: 'Drukken boven het hoofd', inSentence: 'het drukken boven je hoofd', part: 'boven', exerciseIds: ['overhead-press'], measure: 'ratio', steps: { man: [0.45, 0.55, 0.7], vrouw: [0.3, 0.35, 0.45] } },
  { id: 'roeien', label: 'Roeien', inSentence: 'het roeien', part: 'boven', exerciseIds: ['barbell-row'], measure: 'ratio', steps: { man: [0.6, 0.75, 0.9], vrouw: [0.4, 0.5, 0.6] } },
  { id: 'optrekken', label: 'Optrekken', inSentence: 'optrekken', part: 'boven', exerciseIds: ['pull-up', 'chin-up', 'weighted-pull-up'], measure: 'reps', steps: { man: [3, 7, 12], vrouw: [1, 3, 6] } },
];

// Een tilmijlpaal is altijd voor 5 herhalingen.
export const MILESTONE_REPS = 5;
// Twee trainingen, minstens zoveel dagen uit elkaar.
export const MILESTONE_DAYS_APART = 7;
// Eigen vooruitgang: een kwart boven je start (gok, vraag 1 van het ontwerp: ja).
export const PROGRESS_FACTOR = 1.25;
// De start is de middelste van zoveel eerste trainingen op die oefening.
export const PROGRESS_START_SESSIONS = 3;
// Volhouden: zoveel krachttrainingen.
export const ENDURANCE_COUNTS: readonly number[] = [50, 150, 300];
// Lichaamsgewicht: de app rekent met hoogstens 113 kg; onder 50 of boven 113 staat er een zin bij (gok voor de grenzen).
export const BODY_KG_MIN = 50;
export const BODY_KG_MAX = 113;

// --- het onderdeel van een oefening (4.8) -----------------------------------------------------------------------

const LEG_MUSCLES: ReadonlySet<MuscleGroup> = new Set(['quadriceps', 'hamstrings', 'glutes', 'calves', 'tibialis', 'hip_abductors', 'hip_adductors']);
const UPPER_MUSCLES: ReadonlySet<MuscleGroup> = new Set(['chest', 'lats', 'upper_back', 'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'forearms', 'traps']);
const LEG_PATTERNS: ReadonlySet<MovementPattern> = new Set(['squat', 'hinge', 'lunge_step', 'calf', 'shin', 'hip', 'isolation_leg', 'balance']);

function tally(muscles: readonly MuscleGroup[]): StrengthPart | undefined {
  const legs = muscles.filter((m) => LEG_MUSCLES.has(m)).length;
  const upper = muscles.filter((m) => UPPER_MUSCLES.has(m)).length;
  if (legs > upper) return 'benen';
  if (upper > legs) return 'boven';
  return undefined;
}

// Het onderdeel van een oefening uit de lijst, of undefined voor de romp. Elke oefening hoort bij hoogstens één
// onderdeel en wordt nooit dubbel geteld: eerst de hoofdspieren (gewicht 1), bij gelijke stand de spieren die
// meewerken, dan de beweging. Romp en onderrug tellen niet mee in de telling; een rompoefening heeft geen onderdeel.
// Een deadlift hoort zo bij Benen en bil, ook al werkt de rug mee.
export function partOfExercise(exercise: Pick<Exercise, 'primary' | 'secondary' | 'pattern'>): StrengthPart | undefined {
  if (exercise.pattern === 'core') return undefined;
  const byMuscles = tally(exercise.primary) ?? tally(exercise.secondary);
  if (byMuscles) return byMuscles;
  return LEG_PATTERNS.has(exercise.pattern) ? 'benen' : 'boven';
}

let partIndex: Map<string, StrengthPart | undefined> | undefined;
// Het onderdeel per oefening-id. Een oefening die de lijst niet kent heeft geen onderdeel: die telt alleen in de
// stand Eén niveau.
export function partOfExerciseId(id: string): StrengthPart | undefined {
  partIndex ??= new Map(EXERCISES.map((e) => [e.id, partOfExercise(e)]));
  if (partIndex.has(id)) return partIndex.get(id);
  const ex = exerciseById(id);
  return ex ? partOfExercise(ex) : undefined;
}

// De rij van een tilmijlpaal waar deze oefening voor telt, of undefined.
export function liftOfExercise(id: string): LiftMilestone | undefined {
  return LIFT_MILESTONES.find((l) => l.exerciseIds.includes(id));
}
