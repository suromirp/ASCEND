import { exerciseById } from '../../../../data/exercises';
import type { Exercise, MovementPattern } from '../../../../models/exercise';
import { COMPOUND_PATTERNS } from '../warmup';
import { leftAlone, warmNow } from '../warmupLater';
import type { ResolvedStrengthSettings } from '../../program/strengthSettings/strengthSettingsShape';
import type { RestLength, RestSwitch } from '../../program/strengthSettings/strengthChoices';
import type { WorkoutExercise } from './workoutRow';

const COMPOUND = COMPOUND_PATTERNS;
const SMALL: Set<MovementPattern> = new Set(['calf', 'shin', 'core', 'hip']);

// Seconds of rest after a set, as starting values: longer rest keeps more reps on heavy compound lifts. Your own
// value per exercise wins.
const REST_BARBELL_COMPOUND = 180;
const REST_COMPOUND = 120;
const REST_COMPOUND_LOW_REPS = 150;
const REST_ISOLATION = 90;
const REST_SMALL = 60;

// Heavy calf sets (8 reps or fewer) are heavy on purpose, for running and the mountains.
const REST_HEAVY_CALF = 90;
// Shorter and longer: about a quarter less or more, rounded to quarter minutes. Never below 1:00, and not below 2:00
// for a compound exercise with the barbell.
const REST_SCALE: Record<RestLength, number> = { shorter: 0.75, advice: 1, longer: 1.25 };
const REST_MIN = 60;
const REST_MIN_BARBELL = 120;

function scaleRest(seconds: number, length: RestLength, heavyBarbell: boolean): number {
  if (length === 'advice') return seconds;
  const scaled = Math.round((seconds * REST_SCALE[length]) / 15) * 15;
  return length === 'shorter' ? Math.max(scaled, heavyBarbell ? Math.min(seconds, REST_MIN_BARBELL) : Math.min(seconds, REST_MIN)) : scaled;
}

const isHeavyBarbell = (exercise: Exercise | undefined): boolean => !!exercise && exercise.resistance === 'barbell' && COMPOUND.has(exercise.pattern);

function adviceRest(exercise: Exercise | undefined, repsHigh?: number): number {
  if (!exercise) return repsHigh !== undefined && repsHigh <= 8 ? REST_COMPOUND : REST_ISOLATION;
  if (exercise.pattern === 'calf' && repsHigh !== undefined && repsHigh <= 8) return REST_HEAVY_CALF;
  if (SMALL.has(exercise.pattern)) return REST_SMALL;
  if (!COMPOUND.has(exercise.pattern)) return REST_ISOLATION;
  // Three minutes only for heavy work with the barbell; with 10 reps or more two minutes are enough.
  if (exercise.resistance === 'barbell' && (repsHigh === undefined || repsHigh <= 8)) return REST_BARBELL_COMPOUND;
  return repsHigh !== undefined && repsHigh <= 6 ? REST_COMPOUND_LOW_REPS : REST_COMPOUND;
}

export function estimatedRest(exercise: Exercise | undefined, repsHigh?: number, length: RestLength = 'advice'): number {
  return scaleRest(adviceRest(exercise, repsHigh), length, isHeavyBarbell(exercise));
}

// After the last warm-up set the rest is short, in seconds: one value after a build-up, a shorter one after a single
// set.
export const REST_AFTER_WARMUP = 90;
export const REST_AFTER_RAMP = 60;

export function restFor(exerciseId: string, exercise: Exercise | undefined, repsHigh: number | undefined, own: Record<string, number>, length: RestLength = 'advice'): number {
  return own[exerciseId] ?? estimatedRest(exercise, repsHigh, length);
}

/** How to rest after the last work set of an exercise when another one is still open; `restAfterLast` applies it. */
export interface RestRule {
  length: RestLength;
  switchTo: RestSwitch;
  own: Record<string, number>;
}

export const restRuleOf = (s: Pick<ResolvedStrengthSettings, 'restLength' | 'restSwitch' | 'restSeconds'>): RestRule => ({ length: s.restLength, switchTo: s.restSwitch, own: s.restSeconds });

const REST_SWITCH_HEAVY = 90;
const REST_SWITCH_LIGHT = 60;

export function restAfterLast(workout: WorkoutExercise[], ex: WorkoutExercise, rule: RestRule): number | undefined {
  const mine = workout.find((e) => e.slot === ex.slot) ?? ex;
  const work = mine.rows.filter((r) => r.kind === 'work');
  if (work.length === 0 || work.some((r) => !r.done)) return ex.restSec;
  const at = workout.findIndex((e) => e.slot === mine.slot);
  const open = (e: WorkoutExercise) => e.rows.some((r) => !leftAlone(r, warmNow(workout, e)));
  // An exercise you skipped earlier and that is still open counts as next too, after the rest of the list.
  const next = [...workout.slice(at + 1), ...workout.slice(0, Math.max(at, 0))].find(open);
  if (!next || next.slot === mine.slot) return ex.restSec;
  if (rule.switchTo === 'none') return undefined;
  if (rule.switchTo === 'previous') return ex.restSec;
  const own = rule.own[next.exerciseId] ?? rule.own[mine.exerciseId];
  if (own !== undefined) return own;
  const before = exerciseById(mine.exerciseId);
  const after = exerciseById(next.exerciseId);
  const same = !before || !after || after.primary.some((m) => before.primary.includes(m));
  if (same) {
    const warmups = next.rows.some((r) => r.kind === 'warmup' && !leftAlone(r, warmNow(workout, next)));
    return warmups ? Math.min(next.restSec, REST_AFTER_WARMUP) : next.restSec;
  }
  // Heavy comes from the advice without scale and without your own time, so that shorter or longer does not shift the
  // rest at a switch.
  const heavy = adviceRest(before) >= REST_COMPOUND;
  const switchRest = scaleRest(heavy ? REST_SWITCH_HEAVY : REST_SWITCH_LIGHT, rule.length, false);
  return Math.min(switchRest, next.restSec);
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
