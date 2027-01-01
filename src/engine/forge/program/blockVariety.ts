// The proposal "Andere oefeningen" at the end of a block. The rules that fill a block take the same exercise for a
// muscle every time, so two upper body trainings look alike, and so does every next block. This offers another
// exercise of the same family in the later training of the two. The first training keeps its exercises, so your
// progress on them stays readable. Pure: what you accept is stored by session/exerciseSwaps.ts.

import { exerciseById } from '../../../data/exercises';
import { FAMILY_ONLY, ONLY_BY_CHOICE } from '../../../data/exerciseFamilies';
import { LADDER_PLACE } from '../../../data/skillLadders';
import type { Exercise } from '../../../models/exercise';
import type { InjuryNote } from '../../../models/injury';
import type { TrainingGoal } from '../../../models/goals';
import type { LeavePeriod } from '../../../models/leave';
import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { addDays } from '../../../utils/dates';
import { goalEndDay } from '../../goals/goalClosingState';
import { raceDatesOf } from '../../goals/raceWindow';
import { canHoldStep, slotExerciseId, withStepSwaps } from '../../goals/stepSwaps';
import { effectiveStrengthData } from '../exercises/exerciseCorrection';
import { programExercisesFor } from '../../integrations/macrofactorProgram';
import { LEG_MUSCLES, topMuscles } from '../muscles/muscleVolume';
import { withExerciseSwaps, type SwapChange } from '../session/exerciseSwaps';
import { ADVANCED, swapGroups } from '../session/forgeWorkout/exerciseSwap';
import { forgeSlotsFor } from '../session/forgeSlots';
import { openPainSpots, painLoads } from '../session/leftOutPain';
import { exerciseKey } from './strengthHistory';
import type { GymProfile } from './strengthSettings/gymProfile';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

const MAX_SWAPS = 3;
const KNOWN_DAYS = 180;
// New leg work gives sore legs, and you do not want those near a race or a trek.
const FRESH_LEGS_DAYS = 21;

export interface VarietyRow {
  templateId: string;
  trainingName: string;
  slot: string;
  /** The exercise of the template itself, which a swap of the block before can already have replaced. */
  base: string;
  /** What stands there now. */
  from: string;
  to: string;
  fromName: string;
  toName: string;
}

export interface VarietyInput {
  /** The trainings of the new block, in their order. */
  trainings: readonly Pick<SessionTemplate, 'id' | 'name' | 'exercises' | 'startStage'>[];
  model: StrengthSettings | undefined;
  on: boolean;
  logs: readonly SessionLog[];
  profile: GymProfile;
  injuries: readonly InjuryNote[];
  /** From `eventDaysAhead`. */
  eventDays: readonly string[];
  today: string;
}

interface Place {
  training: number;
  slot: string;
  base: string;
  now: Exercise;
}

const isLegs = (e: Exercise) => e.loadsLegs || topMuscles(e).some((m) => LEG_MUSCLES.has(m));
const sameMuscles = (a: Exercise, b: Exercise) => a.primary.length === b.primary.length && a.primary.every((m) => b.primary.includes(m));

/**
 * The days you want fresh legs for: every goal with a date, the races in the plan and the treks in a holiday. Not from
 * the program, because that leaves out a trek that is the main goal.
 */
export function eventDaysAhead(args: { goals: readonly TrainingGoal[]; planned: readonly PlannedSession[]; templates: readonly SessionTemplate[]; leave: readonly LeavePeriod[] | undefined; today: string }): string[] {
  const goals = args.goals.flatMap((g) => (g.status === 'active' && g.targetDate ? [{ from: g.targetDate, to: goalEndDay(g) ?? g.targetDate }] : []));
  const treks = (args.leave ?? []).filter((p) => p.kind === 'trek').map((p) => ({ from: p.startDate, to: p.endDate }));
  // What already runs counts as today.
  const starts = [...goals, ...treks].filter((e) => e.to >= args.today).map((e) => (e.from < args.today ? args.today : e.from));
  return [...starts, ...raceDatesOf(args.planned, args.templates).filter((d) => d >= args.today)];
}

function knownExercises(logs: readonly SessionLog[], today: string): Set<string> {
  const from = addDays(today, -KNOWN_DAYS);
  const out = new Set<string>();
  for (const log of logs) {
    if (log.completedDate < from) continue;
    for (const entry of effectiveStrengthData(log) ?? []) if (entry.sets.length > 0) out.add(exerciseKey(entry.exerciseId, entry.exerciseName).key);
  }
  return out;
}

// Without a log the app does not know whether your gym has it or whether you can do it, so only what is as simple as
// what you do now, on equipment this block already uses.
function fitsUnseen(from: Exercise, to: Exercise, gear: ReadonlySet<string>): boolean {
  if (to.resistance === 'barbell' || to.resistance === 'bodyweight' || to.resistance === 'assisted_bodyweight') return false;
  if (ADVANCED.has(to.id) || FAMILY_ONLY.has(to.id) || ONLY_BY_CHOICE.has(to.id) || to.nuance?.includes('negative')) return false;
  if (!!to.perSide !== !!from.perSide || !!to.nuance?.includes('single') !== !!from.nuance?.includes('single')) return false;
  return to.resistance === from.resistance || gear.has(to.resistance);
}

/** The places where a swap may stand: not a main lift, not a step of a ladder, not a program from elsewhere. */
function placesOf(input: VarietyInput): { places: Place[]; all: Exercise[][] } {
  const places: Place[] = [];
  const all = input.trainings.map((t, training) => {
    const slots = forgeSlotsFor(t, input.model, input.today);
    if (!programExercisesFor(input.model?.program, t.id, input.today)) {
      const template = t.exercises ?? [];
      const steps = withStepSwaps(template, input.model, t.id);
      const now = withExerciseSwaps(steps, input.model, t.id, input.today);
      now.forEach((slot, i) => {
        const id = slotExerciseId(slot);
        const base = slotExerciseId(steps[i]);
        const exercise = id ? exerciseById(id) : undefined;
        const step = steps[i].exerciseName !== template[i].exerciseName || LADDER_PLACE.has(id ?? '');
        if (exercise && base && !step && slot.priority !== 'core' && canHoldStep(slot)) places.push({ training, slot: slot.id, base, now: exercise });
      });
    }
    return slots.map((s: ExercisePrescription) => exerciseById(slotExerciseId(s) ?? '')).filter((e): e is Exercise => !!e);
  });
  return { places, all };
}

/** Empty when nothing sensible is there; the sheet then stays as it was. */
export function varietyProposal(input: VarietyInput): VarietyRow[] {
  const { trainings, logs, profile, today } = input;
  if (!input.on || trainings.length < 2) return [];
  const { places, all } = placesOf(input);
  const pain = openPainSpots(input.injuries, today);
  const hurts = (e: Exercise) => pain.some((spot) => painLoads(e, spot));
  const freshLegs = input.eventDays.some((d) => d >= today && d <= addDays(today, FRESH_LEGS_DAYS));
  const known = knownExercises(logs, today);
  const gear = new Set(all.flat().map((e) => e.resistance));
  const light = trainings.some((t) => !!t.startStage);
  const taken = all.flat().map((e) => e.id);

  const replacement = (from: Exercise): Exercise | undefined => {
    const fits = swapGroups(from, profile, taken, 50, [], light).same.map((c) => c.exercise)
      .filter((to) => !LADDER_PLACE.has(to.id) && sameMuscles(from, to) && (to.measure ?? 'reps') === (from.measure ?? 'reps') && !hurts(to));
    return fits.find((to) => known.has(to.id)) ?? fits.find((to) => fitsUnseen(from, to, gear));
  };
  const offered = ({ training, now }: Place) =>
    !!now.family && all.slice(0, training).some((list) => list.some((e) => e.family === now.family))
    // The heavy leg lifts carry your progress, also where the template does not call them a main lift.
    && now.pattern !== 'squat' && now.pattern !== 'hinge'
    && !hurts(now) && !(freshLegs && isLegs(now));

  const queues = trainings.map((_, i) => places.filter((p) => p.training === i && offered(p)));
  const muscles = new Set<string>();
  const rows: VarietyRow[] = [];
  // In turns over the later trainings, so that not one training takes all the changes.
  while (rows.length < MAX_SWAPS && queues.some((q) => q.length > 0)) {
    for (const queue of queues) {
      while (rows.length < MAX_SWAPS) {
        const place = queue.shift();
        if (!place) break;
        const muscle = place.now.primary[0];
        const to = muscle && !muscles.has(muscle) ? replacement(place.now) : undefined;
        if (!to) continue;
        muscles.add(muscle);
        taken.push(to.id);
        const t = trainings[place.training];
        rows.push({ templateId: t.id, trainingName: t.name, slot: place.slot, base: place.base, from: place.now.id, to: to.id, fromName: place.now.name, toName: to.name });
        break;
      }
    }
  }
  return rows.sort((a, b) => trainings.findIndex((t) => t.id === a.templateId) - trainings.findIndex((t) => t.id === b.templateId));
}

/** What Akkoord stores, from the first day of the block. A training you already did that day changes a day later. */
export function varietyChanges(rows: readonly VarietyRow[], logs: readonly Pick<SessionLog, 'templateId' | 'completedDate'>[], start: string): SwapChange[] {
  return rows.map((r) => ({
    templateId: r.templateId, slot: r.slot, from: r.base, to: r.to,
    since: logs.some((l) => l.templateId === r.templateId && l.completedDate === start) ? addDays(start, 1) : start,
  }));
}
