// ASCEND: een oefening erbij in een lopende krachttraining, alleen voor vandaag (I-237,
// docs/beslissingen/2026-12-01-oefening-erbij-in-sessie.md).
//
// Je voegt in Forge eenmalig een oefening toe. Hij staat alleen in deze sessie (het concept) en dus alleen in het log
// van vandaag; het plan en het sjabloon veranderen niet. Na Afronden vraagt Forge één keer "Vaker in deze training?":
// Ja is het Akkoord en gebruikt de bestaande toevoeging (engine/addedExercises.ts, hoogstens drie per training), Nee
// laat alles zoals het was. Puur: geen React, geen opslag.

import { EXERCISES, exerciseById } from '../data/exercises';
import { FAMILY } from '../data/exerciseFamilies';
import type { Exercise } from '../models/exercise';
import type { ExercisePrescription } from '../models/training';
import { addedPrescription, canAddExercise, MAX_ADDED_PER_TEMPLATE, normalizeAddedExercises, withAddedExercise, type AddedExercises } from './addedExercises';
import { normalizeExerciseName } from './exerciseMatch';
import { planExercise, planStateBefore, type PlanContext, type WorkoutExercise } from './forgeWorkout';
import { easeSlots } from './legDayEase';
import { topMuscles } from './muscleVolume';

// Hoogstens zoveel oefeningen erbij in één sessie: genoeg voor een dag dat het anders loopt, geen tweede training.
export const MAX_SESSION_EXTRAS = 4;
const EXTRA_PREFIX = 'erbij:';

export const isExtraSlot = (slot: string): boolean => slot.startsWith(EXTRA_PREFIX);
export const extraSlotId = (exerciseId: string): string => `${EXTRA_PREFIX}${exerciseId}`;
const exerciseIdOfSlot = (slot: string): string => slot.slice(EXTRA_PREFIX.length);

// Uit het concept: alleen bekende oefeningen, geen dubbele, hoogstens het maximum. Alles anders is geen.
export function normalizeSessionExtras(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((id): id is string => typeof id === 'string' && !!exerciseById(id)))].slice(0, MAX_SESSION_EXTRAS);
}

// De voorschriften van de oefeningen erbij, achter de training. Rol Extra: je koos hem zelf, buiten het plan. Het
// voorschrift is dat van een toevoeging na een voorstel (drie sets in een bereik dat bij de beweging past).
export function extraSlotsFor(ids: readonly string[]): ExercisePrescription[] {
  return normalizeSessionExtras(ids).flatMap((id) => {
    const exercise = exerciseById(id);
    if (!exercise) return [];
    return [{ id: extraSlotId(id), exerciseName: exercise.name, ...addedPrescription(exercise), priority: 'optional' as const }];
  });
}

export function canAddExtra(ids: readonly string[]): boolean {
  return normalizeSessionExtras(ids).length < MAX_SESSION_EXTRAS;
}

// Een oefening erbij, gepland als laatste oefening van de training zoals hij nu staat: de vermoeidheid van wat ervoor
// komt (afgevinkt of gepland, forgeWorkout.ts#planStateBefore) en de warming-up rekenen gewoon mee, en met Lichter is
// het voorschrift lichter zoals de rest. Bij het heropenen van een concept plant Forge hem op dezelfde plek.
export function planExtra(exerciseId: string, ctx: PlanContext, workout: WorkoutExercise[]): WorkoutExercise | undefined {
  const slot = extraSlotsFor([exerciseId])[0];
  if (!slot) return undefined;
  const planned = ctx.ease ? (easeSlots([slot], ctx.ease.how).slots[0] ?? slot) : slot;
  return planExercise(planned, ctx, planStateBefore(ctx, workout, slot.id));
}

// Weer weghalen kan zolang er geen set van is afgevinkt; afgevinkte sets gaan nooit stil weg.
export const canRemoveExtra = (ex: Pick<WorkoutExercise, 'slot' | 'rows'>): boolean => isExtraSlot(ex.slot) && !ex.rows.some((r) => r.done);

// --- zoeken ----------------------------------------------------------------------------------

export interface ExtraChoices {
  // Familie of zelfde hoofdspier als een oefening die nu in de training staat.
  near: Exercise[];
  rest: Exercise[];
}

const SORTED = [...EXERCISES].sort((a, b) => a.name.localeCompare(b.name, 'nl'));
const matches = (e: Exercise, q: string): boolean => normalizeExerciseName(e.name).includes(q) || e.aliases.some((a) => normalizeExerciseName(a).includes(q));

// De bibliotheek voor het zoekblad. Bovenaan wat bij de training past: eerst dezelfde familie als een oefening die er
// al staat, dan dezelfde hoofdspier (de groeigewichten, muscleVolume.ts#topMuscles), steeds op naam. Een oefening die
// al in de training staat komt er niet in. Met een zoekwoord alleen wat op naam of andere naam past.
export function extraChoices(inWorkout: readonly string[], query = ''): ExtraChoices {
  const present = new Set(inWorkout);
  const here = inWorkout.map((id) => exerciseById(id)).filter((e): e is Exercise => !!e);
  const families = new Set(here.map((e) => FAMILY.get(e.id)).filter((f): f is string => !!f));
  const muscles = new Set(here.flatMap((e) => topMuscles(e)));
  const q = normalizeExerciseName(query.trim());
  const family: Exercise[] = [];
  const muscle: Exercise[] = [];
  const rest: Exercise[] = [];
  for (const e of SORTED) {
    if (present.has(e.id) || (q && !matches(e, q))) continue;
    const fam = FAMILY.get(e.id);
    if (fam && families.has(fam)) family.push(e);
    else if (topMuscles(e).some((m) => muscles.has(m))) muscle.push(e);
    else rest.push(e);
  }
  return { near: [...family, ...muscle], rest };
}

// --- na Afronden: Vaker in deze training? ------------------------------------------------------

export interface MoreQuestion {
  // Wat bij Ja in de training komt, in de volgorde waarin je ze toevoegde.
  fits: Exercise[];
  // Wat er niet meer bij past (de training heeft er al drie).
  full: Exercise[];
}

// Alleen een oefening erbij waarvan je een werkset afvinkte (geen opwarmset, zoals workSets.ts#isWorkSet): wat je niet deed, hoef je niet vaker. Staat hij al als
// toevoeging in de training, dan is er niets te vragen. `undefined`: geen vraag.
export function moreQuestion(
  workout: readonly { slot: string; exerciseId: string; rows: readonly { kind: string; done: boolean }[] }[],
  model: { addedExercises?: AddedExercises } | undefined,
  templateId: string,
  templateIds: readonly string[],
): MoreQuestion | undefined {
  const already = new Set(normalizeAddedExercises(model?.addedExercises)?.[templateId] ?? []);
  const done = workout
    .filter((e) => isExtraSlot(e.slot) && e.rows.some((r) => r.done && r.kind !== 'warmup'))
    .map((e) => exerciseById(exerciseIdOfSlot(e.slot)) ?? exerciseById(e.exerciseId))
    .filter((e): e is Exercise => !!e && !already.has(e.id));
  if (done.length === 0 || !templateIds.includes(templateId)) return undefined;
  const fits: Exercise[] = [];
  const full: Exercise[] = [];
  let next = model;
  for (const e of done) {
    if (canAddExercise(next, templateId, templateIds)) {
      fits.push(e);
      next = withAddedExercise(next, templateId, e.id, templateIds);
    } else full.push(e);
  }
  return { fits, full };
}

// Ja: de oefeningen die passen komen als toevoeging in de training, zoals na Akkoord op een voorstel.
export function withMoreAccepted<M extends { addedExercises?: AddedExercises }>(model: M | undefined, templateId: string, templateIds: readonly string[], q: MoreQuestion): M {
  let next = (model ?? {}) as M;
  for (const e of q.fits) next = withAddedExercise(next, templateId, e.id, templateIds);
  return next;
}

// De woorden van de vraag. Eerst wat er gebeurt, dan wat niet past.
export function moreQuestionText(q: MoreQuestion): { sub: string; fullLine?: string } {
  const names = (list: Exercise[]) => (list.length === 1 ? list[0].name : `${list.slice(0, -1).map((e) => e.name).join(', ')} en ${list.at(-1)!.name}`);
  const fullLine = q.full.length > 0
    ? `Deze training heeft al ${MAX_ADDED_PER_TEMPLATE} toevoegingen. ${names(q.full)} ${q.full.length === 1 ? 'past' : 'passen'} er niet meer bij.`
    : undefined;
  if (q.fits.length === 0) return { sub: 'Vandaag staat in je logboek. Je plan blijft zoals het is.', fullLine };
  return { sub: `Ja zet ${names(q.fits)} voortaan achter deze training. Nee laat je plan zoals het is.`, fullLine };
}
