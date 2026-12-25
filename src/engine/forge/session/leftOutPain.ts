// "Never with pain" for an exercise that comes back by itself. Stricter than the hint in Forge (painForge.ts), because
// here nobody asks you: a spot rules out every exercise that could load it, also when that muscle only helps along.

import { exerciseKey } from '../program/strengthHistory';
import type { Exercise, MovementPattern, MuscleGroup } from '../../../models/exercise';
import type { InjuryNote } from '../../../models/injury';
import { isOpenOn, isSoreness } from '../../body/injuryKind';
import { isLegSpot } from '../../body/legSpots';
import { LEG_MUSCLES, servesMuscle, topMuscles } from '../muscles/muscleVolume';

const LOWER_BODY: ReadonlySet<MovementPattern> = new Set(['squat', 'hinge', 'lunge_step', 'calf', 'shin', 'hip', 'isolation_leg']);
// Also leg work that holds a weight in the hands or carries it on the shoulders.
const HELD_WEIGHT: ReadonlySet<MovementPattern> = new Set(['squat', 'hinge', 'lunge_step', 'calf']);
const LEGS: readonly MuscleGroup[] = ['quadriceps', 'hamstrings', 'glutes', 'calves', 'tibialis', 'hip_abductors', 'hip_adductors'];
const UPPER_SPOTS = ['schouder', 'elleboog', 'pols', 'onderarm', 'nek', 'bovenrug', 'borst'];

/** A spot the app does not know counts for every exercise: with pain it rather does nothing. */
export function painLoads(exercise: Exercise, spot: string): boolean {
  const lower = LOWER_BODY.has(exercise.pattern);
  if (isLegSpot(spot)) return lower || exercise.loadsLegs || LEGS.some((m) => servesMuscle(exercise, m));
  const name = spot.toLowerCase();
  if (UPPER_SPOTS.some((s) => name.includes(s))) return !lower || HELD_WEIGHT.has(exercise.pattern);
  // Lower back and belly brace in nearly everything you do standing or pulling.
  return true;
}

export const openPainSpots = (injuries: readonly InjuryNote[], today: string): string[] =>
  injuries.filter((n) => isOpenOn(n, today) && !isSoreness(n)).map((n) => n.bodyPart);

// The open spots of now, set on every refresh like the registers of the planning, so that Forge, Week, Vandaag and the
// sheet drop the exercise at the same moment, and have it back once the complaint is closed.
let openSpots: readonly string[] = [];
export function setLeftOutPain(injuries: readonly InjuryNote[], today: string): void {
  openSpots = openPainSpots(injuries, today);
}

// The days of this moment on which a training may get no extra leg sets, because a hard run or a race is close. The
// planning sees only the template, so it can move an upper body training with a squat in it to the day before a run.
let tightLegDays: ReadonlySet<string> = new Set();
export function setLeftOutLegDays(days: ReadonlySet<string>): void {
  tightLegDays = days;
}

/** One item on one day, as the register below names it. */
export const leftOutItemKey = (item: { slot: string; fromId?: string }, date: string): string => `${date} ${item.fromId ?? ''} ${item.slot}`;

// The items whose place holds another exercise now (`leftOutReplaced.ts`). They lapse everywhere at once.
let replaced: ReadonlySet<string> = new Set();
export function setLeftOutReplaced(items: ReadonlySet<string>): void {
  replaced = items;
}
export const isReplaced = (item: { slot: string; fromId?: string }, date: string): boolean => replaced.has(leftOutItemKey(item, date));

/** Why an exercise waits now: an open complaint, or legs that must stay fresh. */
export type LeftOutWait = 'pain' | 'legs';

const isLegWork = (exercise: Exercise | undefined) => !!exercise && topMuscles(exercise).some((m) => LEG_MUSCLES.has(m));

/** What holds back an exercise with this name on this day. An unknown exercise is held back by any pain. */
export function waitReason(slot: string, name: string | undefined, date: string): LeftOutWait | undefined {
  if (openSpots.length === 0 && !tightLegDays.has(date)) return undefined;
  const exercise = name === undefined ? undefined : exerciseKey(slot, name).exercise;
  if (openSpots.length > 0 && (!exercise || openSpots.some((s) => painLoads(exercise, s)))) return 'pain';
  return tightLegDays.has(date) && isLegWork(exercise) ? 'legs' : undefined;
}
