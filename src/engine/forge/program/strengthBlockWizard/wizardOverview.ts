import { inDoingOrder } from '../exerciseOrder';
import type { ExercisePrescription, SessionTemplate } from '../../../../models/training';
import { DAY_KINDS, regionDays, type DayKind } from '../blockLayout';
import type { MuscleGroup } from '../../../../models/exercise';
import { slotValue, type Budget } from '../../muscles/muscleBudget';
import { prescribedSets, setsOf } from '../prescribedSets';
import { rampSlots } from '../strengthRamp';

// The whole block before Akkoord, read from the trainings of the proposal. A set is a set (`prescribedSets`), and the
// sets per muscle are the same `slotValue` that `draftPreview` adds up. Read only.

const UPPER_MUSCLES: ReadonlySet<MuscleGroup> = new Set<MuscleGroup>(['chest', 'lats', 'upper_back', 'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'forearms', 'traps']);
const LOWER_MUSCLES: ReadonlySet<MuscleGroup> = new Set<MuscleGroup>(['quadriceps', 'hamstrings', 'glutes', 'calves', 'tibialis', 'hip_abductors', 'hip_adductors', 'lower_back']);

const setsText = (n: number): string => `${n} ${n === 1 ? 'set' : 'sets'}`;
const trainingsText = (n: number): string => `${n} ${n === 1 ? 'training' : 'trainingen'}`;

// Upper or lower: where an exercise does its work (`slotValue`). The trunk counts for neither.
function regionOfSlot(slot: ExercisePrescription): 'upper' | 'lower' | undefined {
  const value = slotValue(slot);
  let upper = 0;
  let lower = 0;
  for (const m of UPPER_MUSCLES) upper += value[m];
  for (const m of LOWER_MUSCLES) lower += value[m];
  if (upper <= 0 && lower <= 0) return undefined;
  return upper >= lower ? 'upper' : 'lower';
}

interface OverviewExercise { id: string; name: string; sets: number; reps: string }

interface OverviewTraining {
  id: string;
  name: string;
  /** "Upper", "Lower licht": the word of the kind of day; empty for a block you keep, whose kinds are unknown. */
  kind?: string;
  minutes: number;
  sets: number;
  /** Only with a build-up: the sets of week 1, when that is less than the full block. */
  week1Sets?: number;
  /** "13 sets, 58 min". */
  totalLine: string;
  /** "Week 1: 8 sets." Only with a build-up; it comes before the full block. */
  week1Line?: string;
  exercises: OverviewExercise[];
}

interface OverviewRegions {
  upperDays: number;
  lowerDays: number;
  upperSets: number;
  lowerSets: number;
  daysLine: string;
  setsLine: string;
  /** Only when a training counts for both upper and lower. */
  fullBodyLine?: string;
}

export interface OverviewView {
  trainings: OverviewTraining[];
  /** Absent for a block you keep, because its kinds of day are unknown. */
  regions?: OverviewRegions;
  totalSets: number;
}

export const FULL_BODY_LINE = 'Heel lichaam telt voor boven en onder.';

export function overviewView(args: {
  templates: readonly SessionTemplate[];
  /** The kinds of day of the proposal, in the order of `templates`; absent for 'keep'. */
  kinds?: readonly DayKind[];
  /** The share per muscle in week 1 of the build-up (`rampWeek().ratio`); absent: no build-up. */
  ratio?: Budget;
  /** The limit per training in week 1 (`rampTrainingCap`); absent: only the share per muscle. */
  cap?: number;
}): OverviewView {
  const { templates, kinds, ratio, cap } = args;
  const known = kinds && kinds.length === templates.length ? kinds : undefined;
  let upperSets = 0;
  let lowerSets = 0;
  const trainings = templates.map((t, i): OverviewTraining => {
    const slots = t.exercises ?? [];
    const sets = slots.reduce((n, s) => n + prescribedSets(s), 0);
    const minutes = t.durationVariants.full;
    const first = ratio ? setsOf(rampSlots(slots, ratio, cap)) : sets;
    for (const s of slots) {
      const region = regionOfSlot(s);
      if (region === 'upper') upperSets += prescribedSets(s);
      else if (region === 'lower') lowerSets += prescribedSets(s);
    }
    const week1 = first < sets ? first : undefined;
    return {
      id: t.id,
      name: t.name,
      ...(known ? { kind: DAY_KINDS[known[i]].label } : {}),
      minutes,
      sets,
      ...(week1 !== undefined ? { week1Sets: week1, week1Line: `Week 1: ${setsText(week1)}.` } : {}),
      totalLine: `${setsText(sets)}, ${minutes} min`,
      exercises: inDoingOrder(t.id, slots).map((s) => ({ id: s.id, name: s.exerciseName, sets: prescribedSets(s), reps: s.reps })),
    };
  });
  const totalSets = trainings.reduce((n, t) => n + t.sets, 0);
  if (!known) return { trainings, totalSets };
  const days = regionDays(known);
  const both = known.some((k) => DAY_KINDS[k].upper && DAY_KINDS[k].legs !== 'geen');
  return {
    trainings,
    totalSets,
    regions: {
      upperDays: days.upper,
      lowerDays: days.lower,
      upperSets,
      lowerSets,
      daysLine: `Boven ${trainingsText(days.upper)}, onder ${trainingsText(days.lower)}.`,
      setsLine: `Sets per week: ${upperSets} boven, ${lowerSets} onder.`,
      ...(both ? { fullBodyLine: FULL_BODY_LINE } : {}),
    },
  };
}
