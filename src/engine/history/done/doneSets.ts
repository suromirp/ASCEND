// The sets of a strength training, beside the last time you did the same exercise.

import type { SessionLog } from '../../../models/training';
import type { ExerciseSetLog, SetLog } from '../../../models/sessionMeasures';
import type { Exercise } from '../../../models/exercise';
import { exerciseById } from '../../../data/exercises';
import { doneText as text } from '../../../text/doneScreen';
import { effectiveStrengthData } from '../../forge/exercises/exerciseCorrection';
import { effectiveGymProfileId } from '../../forge/exercises/gymCorrection';
import { exerciseKey, fromTotalSource } from '../../forge/program/strengthHistory';
import { formatWeight } from '../../forge/program/strengthModel/prescription';
import { isExtraSlot } from '../../forge/session/sessionExtras';
import { isWorkSet } from '../../forge/session/workSets';
import { kgLabel } from '../../../utils/kg';
import { formatNumberNL } from '../../../utils/number';
import { slotOf, type AskedDone } from './doneAsked';
import type { DoneSetsRow, DoneSetWeights } from './doneModel';

const workOf = (e: ExerciseSetLog): SetLog[] => e.sets.filter((s) => isWorkSet(s) && s.reps > 0);

// The heaviest set. The weight of an assisted machine is help (strengthWeights.ts), so the least help is the heaviest.
function topWeight(exercise: Exercise | undefined, sets: readonly SetLog[]): { kg: number; load: number } | undefined {
  const helps = exercise?.resistance === 'assisted_bodyweight';
  const all = sets.flatMap((s) => (s.weightKg === undefined ? [] : [{ kg: s.weightKg, load: helps ? -Math.abs(s.weightKg) : s.weightKg }]));
  return all.length > 0 ? all.reduce((a, b) => (b.load > a.load ? b : a)) : undefined;
}

// The load of the last time. A machine in another gym, and a source that logs two dumbbells as one weight, are no last
// time.
function lastLoad(entry: ExerciseSetLog, log: SessionLog, logs: readonly SessionLog[]): number | undefined {
  const { key, exercise } = exerciseKey(entry.exerciseId, entry.exerciseName);
  const gym = effectiveGymProfileId(log);
  const total = fromTotalSource(log, entry.exerciseName);
  const earlier = logs
    .filter((l) => l.id !== log.id && l.type === 'strength' && l.completedAt < log.completedAt)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  for (const l of earlier) {
    const other = effectiveGymProfileId(l);
    if (gym && other && gym !== other) continue;
    const same = (effectiveStrengthData(l) ?? []).filter((e) => exerciseKey(e.exerciseId, e.exerciseName).key === key && fromTotalSource(l, e.exerciseName) === total);
    const sets = same.flatMap(workOf);
    if (sets.length > 0) return topWeight(exercise, sets)?.load;
  }
  return undefined;
}

const repsOf = (s: SetLog): string => (s.seconds !== undefined ? text.sets.seconds(s.seconds) : `${s.reps}`);

// "3 x 8" only when every set really was 8, and Forge asked 8 where it asked anything. Beside other reps it would read
// as a mistake.
function sizeOf(sets: readonly SetLog[]): string {
  const { reps } = sets[0];
  const same = sets.every((s) => s.reps === reps && s.seconds === undefined && (s.repsAsked === undefined || s.repsAsked === reps));
  return same ? `${sets.length} × ${reps}` : text.sets.count(sets.length);
}

const isBodyweight = (e: Exercise | undefined): boolean => e?.resistance === 'bodyweight' || e?.resistance === 'pack_or_vest';
const isAssisted = (e: Exercise | undefined): boolean => e?.resistance === 'assisted_bodyweight';

// The one weight of a row. The words for help and your own body are those of the app's language.
function weightLabel(exercise: Exercise | undefined, kg: number): string {
  if (isAssisted(exercise)) return kg === 0 ? text.sets.noHelp : `${text.sets.help} ${kgLabel(Math.abs(kg), 2)}`;
  return kg === 0 && isBodyweight(exercise) ? text.sets.bodyweight : formatWeight(exercise, kg);
}

// The weight of every set, when they were not all the same: each stands under its own reps, the unit once. A set
// without a known weight keeps an empty place: it is never zero.
function weightsOf(exercise: Exercise | undefined, sets: readonly SetLog[]): DoneSetWeights | undefined {
  const real = sets.some((s) => s.weightKg !== undefined && s.weightKg !== 0);
  if (!real || new Set(sets.map((s) => s.weightKg)).size < 2) return undefined;
  const number = (kg: number | undefined) => (kg === undefined ? '' : formatNumberNL(isAssisted(exercise) ? Math.abs(kg) : kg, 2));
  return { sets: sets.map((s) => ({ reps: repsOf(s), kg: number(s.weightKg) })), unit: text.sets.kg, ...(isAssisted(exercise) ? { lead: text.sets.help } : {}) };
}

// Without a real weight in the row, "no help" may only stand when that is known of every set.
function singleWeight(exercise: Exercise | undefined, sets: readonly SetLog[]): string | undefined {
  const top = topWeight(exercise, sets);
  if (!top || (isAssisted(exercise) && top.kg === 0 && sets.some((s) => s.weightKg === undefined))) return undefined;
  return weightLabel(exercise, top.kg);
}

// Forge numbers the sets of the plan; one you added has another id.
const ofPlan = (sets: readonly SetLog[]): number => sets.filter((s) => /:s\d+$/.test(s.rowId ?? '')).length;

interface Entry { name: string; exercise: Exercise | undefined; sets: SetLog[]; slot: string | undefined; entry: ExerciseSetLog }

// The asked sets each row stands for, so that the rows add up to the count in the title. Two entries in one place
// share what was asked there: the last one takes what is left.
function shares(entries: readonly Entry[], asked: AskedDone): (number | undefined)[] {
  const open = new Map(asked.slots);
  return entries.map(({ slot, sets }, i) => {
    const left = slot === undefined ? undefined : open.get(slot);
    if (slot === undefined || left === undefined) return undefined;
    const share = entries.some((e, j) => j > i && e.slot === slot) ? Math.min(ofPlan(sets), left) : left;
    open.set(slot, left - share);
    return share;
  });
}

// What stands under the name: what you did of what was asked, with what you added named apart.
function labelOf({ sets, slot }: Entry, share: number | undefined, asked: AskedDone | undefined): string {
  if (share === undefined) return asked && slot && isExtraSlot(slot) ? text.sets.extra(sets.length) : sizeOf(sets);
  const done = ofPlan(sets);
  const extra = sets.length - done;
  if (done < share) return extra > 0 ? text.sets.partAndExtra(done, share, extra) : text.sets.partOf(done, share);
  if (extra === 0) return sizeOf(sets);
  return share === 0 ? text.sets.extra(extra) : text.sets.andExtra(share, extra);
}

/** One row per exercise with at least one work set, in the order you did them. With `asked` what you left out
 * stands below, so that the count in the verdict can be seen in the rows. */
export function doneSets(log: SessionLog, logs: readonly SessionLog[], asked?: AskedDone): DoneSetsRow[] {
  const entries: Entry[] = (effectiveStrengthData(log) ?? []).flatMap((entry) => {
    const sets = workOf(entry);
    if (sets.length === 0) return [];
    const { exercise } = exerciseKey(entry.exerciseId, entry.exerciseName);
    return [{ name: exerciseById(entry.exerciseId)?.name ?? entry.exerciseName, exercise, sets, slot: slotOf(entry), entry }];
  });
  const share = asked ? shares(entries, asked) : [];
  const rows = entries.map((e, i): DoneSetsRow => {
    const top = topWeight(e.exercise, e.sets);
    const before = top && lastLoad(e.entry, log, logs);
    const weights = weightsOf(e.exercise, e.sets);
    const single = singleWeight(e.exercise, e.sets);
    return {
      name: e.name,
      asked: labelOf(e, share[i], asked),
      reps: e.sets.map(repsOf).join(' · '),
      ...(weights ? { weights } : single !== undefined ? { weight: single } : {}),
      heavier: top !== undefined && before !== undefined && top.load > before,
    };
  });
  return [...rows, ...(asked?.leftOut ?? []).map((e) => ({ name: e.name, asked: text.sets.partOf(0, e.sets), reps: '', heavier: false }))];
}
