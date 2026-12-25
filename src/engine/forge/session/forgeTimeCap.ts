// The setting "Hoogstens per krachttraining". The advice is to show everything and not to shorten (0): each exercise
// shows its role, and one line under the clock says when only accessory work is left. With a limit Forge takes away
// accessory sets, never the core. This is only about the content of one session, never the planning or a log.

import type { ExercisePrescription, ExercisePriority, SessionTemplate } from '../../../models/training';
import { cleanExerciseName } from '../exercises/exerciseMatch';
import { MOUNTAIN_MUSCLES } from '../muscles/mountainMuscles';
import { servesMuscle } from '../muscles/muscleVolume';
import { exerciseKey } from '../program/strengthHistory';
import { isLegHeavyTemplate } from '../../planning/scheduler';
import { joinNL } from '../../../utils/joinNL';
import type { Program } from '../../../models/program';
import { startLadderSets } from '../../planning/beginnerPlan';
import { resolveStartBuild } from '../../planning/beginnerStart';
import { capsTemplate, currentSessionCap } from '../../planning/sessionCap';
import { calmStrengthCap } from '../../today/calmStart';
import { todayISO } from '../../../utils/dates';
import { trimByBudget, type Budget, type TrimOrder, type WhenStuck } from '../muscles/muscleBudget';
import { prescribedSets, setsOf, withoutLastSet } from '../program/prescribedSets';
export { prescribedSets, setsOf };

/** In minutes; 0 is "Tonen, niet inkorten" (the advice), also for an old backup without the field. */
export const TIME_CAP_OPTIONS = [0, 45, 60, 75, 90] as const;
export type TimeCap = (typeof TIME_CAP_OPTIONS)[number];
const TIME_CAP_ADVICE: TimeCap = 0;
// Minutes for the line under the clock when nothing is shortened.
const REFERENCE_STRENGTH = 60;
const REFERENCE_LEGS = 75;

// The only place with these names.
const ROLE_LABEL: Record<ExercisePriority, string> = { core: 'Kern', accessory: 'Bijwerk', optional: 'Extra' };
export const roleLabel = (priority: ExercisePriority): string => ROLE_LABEL[priority];

// An exercise keeps at least this many sets before it goes away completely.
const KEEP_SETS = 2;

const pick = (raw: unknown, fallback: TimeCap): TimeCap => TIME_CAP_OPTIONS.find((m) => m === raw) ?? fallback;

export function resolveTimeCap(raw: { forgeCapStrength?: unknown; forgeCapLegs?: unknown } | undefined | null): { strength: TimeCap; legs: TimeCap } {
  return { strength: pick(raw?.forgeCapStrength, TIME_CAP_ADVICE), legs: pick(raw?.forgeCapLegs, TIME_CAP_ADVICE) };
}

/**
 * The limit in minutes, 0 for none: the lowest of your own setting, the time per training from the planning, and the
 * limit of the calm start. A leg day shows from its load, never from an id.
 */
export function capForTemplate(
  template: SessionTemplate,
  setting: { strength: TimeCap; legs: TimeCap },
  session: number = currentSessionCap(),
  date: string = todayISO(),
): number {
  if (template.type !== 'strength') return 0;
  const own = isLegHeavyTemplate(template) ? setting.legs : setting.strength;
  const plan = capsTemplate(template) ? session : 0;
  const calm = capsTemplate(template) ? calmStrengthCap(template.type, date) ?? 0 : 0;
  const caps = [own, plan, calm].filter((c) => c > 0);
  return caps.length > 0 ? Math.min(...caps) : 0;
}

/**
 * The minutes for the line under the clock: the limit if there is one, else a fixed reference. 0 for a training that
 * is no strength training.
 */
export function referenceMinutes(template: SessionTemplate, setting: { strength: TimeCap; legs: TimeCap }, date: string = todayISO()): number {
  if (template.type !== 'strength') return 0;
  const cap = capForTemplate(template, setting, currentSessionCap(), date);
  if (cap > 0) return cap;
  return isLegHeavyTemplate(template) ? REFERENCE_LEGS : REFERENCE_STRENGTH;
}

/**
 * Only when the active time is over the reference, every core work set is ticked, and accessory or extra work is
 * still open.
 */
export function overTimeLine(args: {
  activeSec: number;
  reference: number;
  exercises: readonly { slot: string; rows: readonly { kind: string; done: boolean }[] }[];
  priorityOf: (slot: string) => ExercisePriority;
}): string | undefined {
  const { activeSec, reference } = args;
  if (!(reference > 0) || activeSec <= reference * 60) return undefined;
  const open = new Set<ExercisePriority>();
  for (const ex of args.exercises) {
    const prio = args.priorityOf(ex.slot);
    const hasOpen = ex.rows.some((r) => r.kind === 'work' && !r.done);
    if (!hasOpen) continue;
    if (prio === 'core') return undefined;
    open.add(prio);
  }
  if (open.size === 0) return undefined;
  const what = open.size === 2 ? 'bijwerk en extra' : open.has('accessory') ? 'bijwerk' : 'extra';
  return `Je zit op ${Math.floor(activeSec / 60)} minuten. Wat nog komt is ${what}. Stoppen kan.`;
}

export interface TimeCapResult {
  slots: ExercisePrescription[];
  // In minutes; 0 is no limit.
  cap: number;
  // Before and after shortening, in minutes and not rounded.
  fromMinutes: number;
  minutes: number;
  // `setsRemoved` counts sets of exercises that stay; `dropped` names the exercises that went away completely.
  setsRemoved: number;
  dropped: string[];
  // Also without accessory work the training does not fit the limit, because the core stays.
  coreOver: boolean;
  // The prescriptions before shortening and the minutes per work set, for `capLineFor`.
  from: ExercisePrescription[];
  perSet: number;
  // Shortened by "Forge slim". Then the core can give up sets too, and the texts below count those.
  byBudget?: true;
}

/** What "Forge slim" passes: the target per muscle and the rest of the week without this session. */
export interface CapBudget {
  targets: Budget;
  weekSoFar: Budget;
  whenStuck?: WhenStuck;
  // Which set goes first; without it by fullness.
  order?: TrimOrder;
  // For mountain exercises: with equal fullness other sets go first.
  keep?: (slot: ExercisePrescription) => boolean;
}
const EPS = 1e-9;

/**
 * Shortens the prescriptions until they fit the limit.
 * The minutes per work set come from your logs (`minutesPerSet`), else from `fullMinutes` over the sets of the full
 * training. Counting per set keeps the limit in place when the learned duration drops because you often train
 * shortened.
 * `keep` protects exercises, so that they give up sets last. With `budget` the sets go by fullness, and `keep` is
 * only the tie-breaker.
 */
export function capSlots(args: { slots: ExercisePrescription[]; fullSlots?: ExercisePrescription[]; fullMinutes: number; minutesPerSet?: number; cap: number; keep?: (slot: ExercisePrescription) => boolean; budget?: CapBudget }): TimeCapResult {
  const { slots, fullMinutes, cap } = args;
  const fullSets = setsOf(args.fullSlots ?? slots);
  const perSet = args.minutesPerSet !== undefined && args.minutesPerSet > 0 ? args.minutesPerSet : fullSets > 0 && fullMinutes > 0 ? fullMinutes / fullSets : 0;
  const minutesOf = (list: readonly ExercisePrescription[]) => perSet * setsOf(list);
  const fromMinutes = minutesOf(slots);
  const none: TimeCapResult = { slots, cap, fromMinutes, minutes: fromMinutes, setsRemoved: 0, dropped: [], coreOver: false, from: slots, perSet };
  if (!(cap > 0) || perSet === 0 || fromMinutes <= cap) return none;
  if (args.budget) return capByBudget(slots, cap, perSet, fromMinutes, args.keep && !args.budget.keep ? { ...args.budget, keep: args.keep } : args.budget);

  // null is dropped; the order of the training stays.
  const list: (ExercisePrescription | null)[] = [...slots];
  const dropped: string[] = [];
  const now = () => minutesOf(list.filter((s): s is ExercisePrescription => s !== null));
  const TIERS = ['optional', 'accessory'] as const;
  const isKept = (i: number) => !!args.keep?.(slots[i]);
  // Within a tier the ordinary exercises and the protected ones are taken apart.
  const inTier = (tier: (typeof TIERS)[number], keep: boolean) => list.flatMap((s, i) => (s && s.priority === tier && isKept(i) === keep ? [i] : []));
  // Takes a set off the exercise with the most sets above `floor`; with equal numbers the last one.
  const trim = (indices: number[], floor: number): boolean => {
    let best = -1;
    for (const i of indices) if (prescribedSets(list[i]!) > floor && (best < 0 || prescribedSets(list[i]!) >= prescribedSets(list[best]!))) best = i;
    if (best < 0) return false;
    list[best] = withoutLastSet(list[best]!);
    return true;
  };
  const drop = (indices: number[]): boolean => {
    const i = indices.at(-1);
    if (i === undefined) return false;
    dropped.push(cleanExerciseName(list[i]!.exerciseName));
    list[i] = null;
    return true;
  };
  // First sets, tier by tier, until each exercise has two left. The protected ones only follow when all others are at
  // two, whatever their tier: a calf raise that is extra does not go before an ordinary accessory exercise.
  for (const keep of [false, true]) for (const tier of TIERS) while (now() > cap && trim(inTier(tier, keep), KEEP_SETS));
  // Only then whole exercises, from the back: first the ordinary ones, then the protected ones go to one set, and
  // those go away last of all.
  for (const tier of TIERS) while (now() > cap && drop(inTier(tier, false)));
  for (const tier of TIERS) while (now() > cap && trim(inTier(tier, true), 1));
  for (const tier of TIERS) while (now() > cap && drop(inTier(tier, true)));
  // Sets of an exercise that went away completely after all do not count as loose sets.
  const kept = list.filter((s): s is ExercisePrescription => s !== null);
  const keptIds = new Set(kept.map((s) => s.id));
  const removedFromKept = slots.filter((s) => keptIds.has(s.id)).reduce((n, s) => n + prescribedSets(s), 0) - setsOf(kept);
  const minutes = minutesOf(kept);
  return { slots: kept, cap, fromMinutes, minutes, setsRemoved: removedFromKept, dropped, coreOver: minutes > cap, from: slots, perSet };
}

// An exercise that comes to zero sets goes away.
function capByBudget(slots: ExercisePrescription[], cap: number, perSet: number, fromMinutes: number, budget: CapBudget): TimeCapResult {
  const maxSets = Math.floor(cap / perSet + EPS);
  const trim = trimByBudget({ slots, maxSets, targets: budget.targets, weekSoFar: budget.weekSoFar, whenStuck: budget.whenStuck, ...(budget.order ? { order: budget.order } : {}), ...(budget.keep ? { keep: budget.keep } : {}) });
  const keptIds = new Set(trim.slots.map((s) => s.id));
  const dropped = slots.filter((s) => !keptIds.has(s.id)).map((s) => cleanExerciseName(s.exerciseName));
  const setsRemoved = slots.filter((s) => keptIds.has(s.id)).reduce((n, s) => n + prescribedSets(s), 0) - setsOf(trim.slots);
  const minutes = perSet * setsOf(trim.slots);
  return { slots: trim.slots, cap, fromMinutes, minutes, setsRemoved, dropped, coreOver: minutes > cap + EPS, from: slots, perSet, byBudget: true };
}

// For a very light start as a beginner: at most `maxSets` work sets. First extra exercises go, from the back. Then
// sets go one by one, accessory work to two, the core to two, and then all to one. Only then accessory work goes. The
// core never goes away completely.
export function capWorkSets(slots: ExercisePrescription[], maxSets: number): ExercisePrescription[] {
  if (setsOf(slots) <= maxSets) return slots;
  const list: (ExercisePrescription | null)[] = [...slots];
  const total = () => setsOf(list.filter((s): s is ExercisePrescription => s !== null));
  const of = (tiers: readonly ExercisePriority[]) => list.flatMap((s, i) => (s && tiers.includes(s.priority) ? [i] : []));
  const dropLast = (tiers: readonly ExercisePriority[]): boolean => {
    const i = of(tiers).at(-1);
    if (i === undefined) return false;
    list[i] = null;
    return true;
  };
  const trim = (tiers: readonly ExercisePriority[], floor: number): boolean => {
    let best = -1;
    for (const i of of(tiers)) if (prescribedSets(list[i]!) > floor && (best < 0 || prescribedSets(list[i]!) >= prescribedSets(list[best]!))) best = i;
    if (best < 0) return false;
    list[best] = withoutLastSet(list[best]!);
    return true;
  };
  while (total() > maxSets && dropLast(['optional']));
  while (total() > maxSets && trim(['accessory'], KEEP_SETS));
  while (total() > maxSets && trim(['core'], KEEP_SETS));
  while (total() > maxSets && trim(['accessory', 'core'], 1));
  while (total() > maxSets && dropLast(['accessory']));
  return list.filter((s): s is ExercisePrescription => s !== null);
}

/**
 * The sets of that week of the ladder for beginners, measured against the work sets of the full plan (`fullSlots`).
 * Outside the ladder nothing changes.
 */
export function startLadderSlots(
  slots: ExercisePrescription[],
  fullSlots: readonly ExercisePrescription[],
  args: { program: Pick<Program, 'startDate' | 'phases'> | null | undefined; date: string; settings: { beginnerBuild?: unknown; beginnerLadder?: unknown } },
): ExercisePrescription[] {
  const max = startLadderSets(args.program, args.date, resolveStartBuild(args.settings), setsOf(fullSlots));
  return max === undefined ? slots : capWorkSets(slots, max);
}

const roundTo5 = (m: number) => Math.max(5, Math.round(m / 5) * 5);

/** Undefined when nothing was taken away. */
export function timeCapLine(r: TimeCapResult): string | undefined {
  if (r.setsRemoved === 0 && r.dropped.length === 0) return undefined;
  const parts: string[] = [];
  if (r.dropped.length > 0) parts.push(`${joinNL(r.dropped)} ${r.dropped.length === 1 ? 'valt' : 'vallen'} weg${r.setsRemoved > 0 ? ',' : ''}`);
  if (r.setsRemoved > 0) {
    // With Slim the core can give up sets too, so the text names no role. The sets then come from several exercises,
    // and the text says so, or it would clash with "2 sets weg" at one exercise.
    const sets = `${r.setsRemoved} ${r.setsRemoved === 1 ? 'set' : 'sets'}${r.byBudget ? '' : ' bijwerk'}`;
    const verb = `${r.setsRemoved === 1 ? 'valt' : 'vallen'} weg`;
    if (r.byBudget) parts.push(r.dropped.length > 0 ? `en ${sets} ${r.setsRemoved === 1 ? 'van een andere oefening' : 'verdeeld over de rest'}` : `${sets} ${verb}${r.setsRemoved === 1 ? '' : ', verdeeld over de oefeningen'}`);
    else parts.push(r.dropped.length > 0 ? `net als ${sets}` : `${sets} ${verb}`);
  }
  const head = `Ingekort tot ongeveer ${roundTo5(r.minutes)} minuten: ${parts.join(' ')}.`;
  return r.coreOver ? `${head} De kernsets blijven staan, ook al kom je dan boven de ${r.cap}.` : head;
}

/**
 * The line for what is really on the screen. A reopened draft keeps what you already did, so an exercise that
 * shortening dropped can still be there with ticked sets, and one that kept all its sets does not count as shortened.
 * Call it with the first state of the session.
 */
export function capLineFor(r: TimeCapResult, workout: readonly { slot: string; rows: readonly { kind: string }[] }[]): string | undefined {
  if (r.setsRemoved === 0 && r.dropped.length === 0) return undefined;
  const bySlot = new Map(workout.map((e) => [e.slot, e]));
  let setsRemoved = 0;
  let sets = 0;
  let coreSets = 0;
  const dropped: string[] = [];
  for (const slot of r.from) {
    const ex = bySlot.get(slot.id);
    // With Slim the core counts too.
    const counts = slot.priority !== 'core' || !!r.byBudget;
    if (!ex) {
      if (counts) dropped.push(cleanExerciseName(slot.exerciseName));
      continue;
    }
    const work = ex.rows.filter((row) => row.kind === 'work').length;
    sets += work;
    if (slot.priority === 'core') coreSets += work;
    if (counts) setsRemoved += Math.max(0, prescribedSets(slot) - work);
  }
  // Only when the core itself is above the limit; an exercise you left in place yourself is no core.
  return timeCapLine({ ...r, setsRemoved, dropped, minutes: r.perSet * sets, coreOver: r.perSet * coreSets > r.cap });
}

/**
 * The sets of this exercise that the time limit took and that are still gone, less what you added since. Sets you
 * removed yourself count as present, because you can put those back.
 * `effSlots` are the prescriptions after "Lichter", so that a set "Lichter" took does not count as taken by the time
 * limit.
 */
export function capRemovedFor(r: Pick<TimeCapResult, 'from' | 'slots' | 'byBudget'>, ex: { slot: string; rows: readonly { kind: string }[]; dropped?: readonly unknown[] }, effSlots?: readonly ExercisePrescription[]): number {
  const before = r.from.find((s) => s.id === ex.slot);
  const after = r.slots.find((s) => s.id === ex.slot);
  const shown = effSlots?.find((s) => s.id === ex.slot) ?? after;
  // With "Vast" the core is never shortened.
  if (!before || !after || (before.priority === 'core' && !r.byBudget)) return 0;
  const removed = prescribedSets(before) - prescribedSets(after);
  const now = ex.rows.filter((row) => row.kind === 'work').length + (ex.dropped?.length ?? 0);
  return Math.max(0, removed - Math.max(0, now - prescribedSets(shown ?? after)));
}

export const capRemovedLine = (n: number): string => `${n === 1 ? '1 set' : `${n} sets`} weg door je tijdsgrens`;

/**
 * Whether an exercise serves a mountain muscle (calf, shin, glutes) with a weight of at least 0.5, or is a balance
 * exercise. Balance exercises load the calf only lightly and are protected by their pattern. Forge only passes this
 * as `keep` for a mountain goal with "Spieren voor de berg" on.
 */
export function servesMountainMuscle(slot: Pick<ExercisePrescription, 'id' | 'exerciseName'>): boolean {
  const exercise = exerciseKey(slot.id, slot.exerciseName).exercise;
  return !!exercise && (exercise.pattern === 'balance' || MOUNTAIN_MUSCLES.some((m) => servesMuscle(exercise, m)));
}
