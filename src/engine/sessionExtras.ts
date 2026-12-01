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
import { addedPrescription, canAddExercise, MAX_ADDED_PER_TEMPLATE, MAX_ADDED_TEMPLATES, normalizeAddedExercises, sessionPrescription, withAddedExercise, type AddedExercises } from './addedExercises';
import { matchExercise, normalizeExerciseName } from './exerciseMatch';
import { planExercise, planStateBefore, planWorkout, type PlanContext, type WorkoutExercise } from './forgeWorkout';
import { easeSlots } from './legDayEase';
import type { LegEaseHow } from './legEaseSettings';
import { topMuscles } from './muscleVolume';
import { exerciseKey } from './strengthHistory';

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

// Bezet: wat nu in de training staat en elke oefening die je erbij zette, ook als je die plek daarna ruilde. Zo komt er
// nooit een tweede plek `erbij:X`.
export function takenIds(workout: readonly Pick<WorkoutExercise, 'exerciseId'>[], extras: readonly string[]): string[] {
  return [...new Set([...workout.map((e) => e.exerciseId), ...normalizeSessionExtras(extras)])];
}

export function canPickExtra(exerciseId: string, workout: readonly Pick<WorkoutExercise, 'exerciseId'>[], extras: readonly string[]): boolean {
  return !!exerciseById(exerciseId) && canAddExtra(extras) && !takenIds(workout, extras).includes(exerciseId);
}

// De voorschriften van deze sessie: het plan (met Lichter als dat aan staat) en daarachter de oefeningen erbij, ook
// lichter. Ruilen, Stap lichter en Stap zwaarder zoeken hier het voorschrift van een plek.
export function sessionSlotsWith(effSlots: readonly ExercisePrescription[], extras: readonly string[], easeHow?: LegEaseHow): ExercisePrescription[] {
  const extra = extraSlotsFor(extras);
  return [...effSlots, ...(easeHow ? easeSlots(extra, easeHow).slots : extra)];
}

// Forge bij het openen en bij Lichter aan of uit: de training en daarachter de oefeningen erbij uit het concept.
export function planWithExtras(slots: readonly ExercisePrescription[], extras: readonly string[], ctx: PlanContext): WorkoutExercise[] {
  return planWorkout([...slots, ...extraSlotsFor(extras)], ctx);
}

// Stap lichter of Stap zwaarder op een plek: het voorschrift van die plek uit de sessie (ook een oefening erbij) en
// waarheen. `to` null is terug naar de eigen oefening van de plek. `undefined`: deze plek kent geen voorschrift.
export function stepTarget(slots: readonly ExercisePrescription[], workout: readonly WorkoutExercise[], slot: string, exerciseId: string): { prescription: ExercisePrescription; to: string | null } | undefined {
  const current = workout.find((e) => e.slot === slot);
  const prescription = current ? sessionPrescription(slots, current) : undefined;
  if (!prescription) return undefined;
  const own = exerciseKey(prescription.id, prescription.exerciseName).exercise?.id;
  return { prescription, to: exerciseId === own ? null : exerciseId };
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
  // Wat er niet meer bij past, en waarom: deze training heeft er al drie, of al twintig trainingen hebben toevoegingen.
  full: Exercise[];
  fullBecause?: 'training' | 'trainingen';
  // Wat al in het plan van deze training staat (vandaag weggevallen, bijvoorbeeld door de tijdsgrens): geen toevoeging.
  inPlan: Exercise[];
}

// Alleen een oefening erbij waarvan je een werkset afvinkte (geen opwarmset, zoals workSets.ts#isWorkSet): wat je niet
// deed, hoef je niet vaker. Telt wat je echt deed: na Ruilen de oefening van nu, niet die van de plek. Staat hij al als
// toevoeging in de training, dan is er niets te vragen. `planSlots`: de voorschriften van het plan van deze training.
// `undefined`: geen vraag.
export function moreQuestion(
  workout: readonly { slot: string; exerciseId: string; rows: readonly { kind: string; done: boolean }[] }[],
  model: { addedExercises?: AddedExercises } | undefined,
  templateId: string,
  templateIds: readonly string[],
  planSlots: readonly Pick<ExercisePrescription, 'id' | 'exerciseName'>[] = [],
): MoreQuestion | undefined {
  const already = new Set(normalizeAddedExercises(model?.addedExercises)?.[templateId] ?? []);
  const planned = new Set(planSlots.filter((s) => !s.id.startsWith('plus:')).map((s) => exerciseById(s.id)?.id ?? matchExercise(s.exerciseName)).filter(Boolean));
  const seen = new Set<string>();
  const done = workout
    .filter((e) => isExtraSlot(e.slot) && e.rows.some((r) => r.done && r.kind !== 'warmup'))
    .map((e) => exerciseById(e.exerciseId) ?? exerciseById(exerciseIdOfSlot(e.slot)))
    .filter((e): e is Exercise => !!e && !already.has(e.id) && !seen.has(e.id) && !!seen.add(e.id));
  if (done.length === 0 || !templateIds.includes(templateId)) return undefined;
  const fits: Exercise[] = [];
  const full: Exercise[] = [];
  const inPlan: Exercise[] = [];
  let next = model;
  for (const e of done) {
    if (planned.has(e.id)) inPlan.push(e);
    else if (canAddExercise(next, templateId, templateIds)) {
      fits.push(e);
      next = withAddedExercise(next, templateId, e.id, templateIds);
    } else full.push(e);
  }
  const ownList = normalizeAddedExercises(next?.addedExercises)?.[templateId];
  return { fits, full, ...(full.length > 0 ? { fullBecause: ownList ? 'training' as const : 'trainingen' as const } : {}), inPlan };
}

// Na een gelukt log, en niet bij alleen kijken: de vraag, of geen. Lukte het log niet, dan is er niets te vragen.
export function questionAfterSave(saved: boolean, readOnly: boolean, ...args: Parameters<typeof moreQuestion>): MoreQuestion | undefined {
  return saved && !readOnly ? moreQuestion(...args) : undefined;
}

// Ja: de oefeningen die passen komen als toevoeging in de training, zoals na Akkoord op een voorstel.
export function withMoreAccepted<M extends { addedExercises?: AddedExercises }>(model: M | undefined, templateId: string, templateIds: readonly string[], q: MoreQuestion): M {
  let next = (model ?? {}) as M;
  for (const e of q.fits) next = withAddedExercise(next, templateId, e.id, templateIds);
  return next;
}

// De woorden van de vraag. Eerst wat er gebeurt, dan wat niet past en wat er al in hoort.
export function moreQuestionText(q: MoreQuestion): { title: string; sub: string; fullLine?: string; planLine?: string } {
  const names = (list: Exercise[]) => (list.length === 1 ? list[0].name : `${list.slice(0, -1).map((e) => e.name).join(', ')} en ${list.at(-1)!.name}`);
  const one = (list: Exercise[], single: string, plural: string) => (list.length === 1 ? single : plural);
  const fullLine = q.full.length === 0
    ? undefined
    : q.fullBecause === 'trainingen'
      ? `Je hebt al bij ${MAX_ADDED_TEMPLATES} trainingen oefeningen toegevoegd. ${names(q.full)} ${one(q.full, 'past', 'passen')} er niet meer bij.`
      : `Deze training heeft al ${MAX_ADDED_PER_TEMPLATE} toevoegingen. ${names(q.full)} ${one(q.full, 'past', 'passen')} er niet meer bij.`;
  const planLine = q.inPlan.length > 0 ? `${names(q.inPlan)} ${one(q.inPlan, 'hoort', 'horen')} al bij deze training. Je plan houdt ${one(q.inPlan, 'hem', 'ze')}.` : undefined;
  const lines = { ...(fullLine ? { fullLine } : {}), ...(planLine ? { planLine } : {}) };
  if (q.fits.length > 0) return { title: 'Vaker in deze training?', sub: `Ja zet ${names(q.fits)} voortaan achter deze training. Nee laat je plan zoals het is.`, ...lines };
  return { title: q.full.length === 0 ? 'Hoort er al bij' : q.fullBecause === 'trainingen' ? 'Er past niets meer bij' : 'Deze training is vol', sub: 'Vandaag staat in je logboek. Je plan blijft zoals het is.', ...lines };
}
