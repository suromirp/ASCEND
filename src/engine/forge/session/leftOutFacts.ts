// Which exercises of a finished Forge session were left out, whether they may come back, and what already comes back
// in a training. The choice itself is in leftOutExercise.ts.

import type { ForgeAddItem, LeftOutFact, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import type { InjuryNote } from '../../../models/injury';
import type { IllnessEpisode } from '../../../models/illness';
import type { Program } from '../../../models/program';
import { exerciseById } from '../../../data/exercises';
import { leftOutText } from '../../../text/leftOut';
import { mondayOfWeek } from '../../../utils/dates';
import { recoveryDurationAdjustments } from '../../body/illness';
import { quietWeeks } from '../../body/quietWeeks';
import type { PauseContext } from '../../history/sessionStatus';
import { heldBack, leftOutHoldsFor, validForgeAdd } from '../../history/sessionMerge';
import { dayRules } from '../../week/dayRules';
import { lightWeekOn } from '../program/lightWeek';
import { exerciseKey } from '../program/strengthHistory';
import { forgeSlotsFor, LEFT_OUT_PREFIX } from './forgeSlots';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import type { LeftOutInput } from './leftOutExercise';
import { openPainSpots, type LeftOutWait } from './leftOutPain';
import { isExtraSlot } from './sessionExtras';
import type { SupersetPair } from './superset';
import { supersetsFor } from './supersetStore';

type Model = Parameters<typeof forgeSlotsFor>[1];

/**
 * The exercises without one ticked work set. Nothing when no work set was ticked at all, because then the sets were
 * kept somewhere else. An exercise you added today is not of the plan.
 */
export function leftOutOf(workout: readonly WorkoutExercise[]): LeftOutFact[] {
  const done = (e: WorkoutExercise) => e.rows.some((r) => r.kind === 'work' && r.done);
  if (!workout.some(done)) return [];
  return workout.filter((e) => !e.timed && !isExtraSlot(e.slot) && e.rows.some((r) => r.kind === 'work') && !done(e)).map((e) => ({ slot: e.slot, name: e.swappedFrom ?? e.name }));
}

export interface LeftOutSituation {
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  injuries: readonly InjuryNote[];
  illness: IllnessEpisode[] | undefined;
  reentryWeeks: unknown;
  program: Program | null;
  model: unknown;
  pause: PauseContext;
  today: string;
}

/**
 * What the choice needs, or nothing: a loose training, a shorter version, and a day when you were ill, building up
 * again or in a light week bring nothing back, because then doing less was the plan.
 */
export function leftOutInput(log: SessionLog, s: LeftOutSituation): LeftOutInput | undefined {
  const source = s.sessions.find((x) => x.id === log.plannedSessionId);
  if (!source || !log.leftOut || log.leftOut.length === 0 || log.variant !== 'full') return undefined;
  const day = log.completedDate;
  const within = (r: { from: string; until: string }) => r.from <= day && day <= r.until;
  if (dayRules({ today: s.today, illness: s.illness }).ill(day) || recoveryDurationAdjustments(s.illness).some(within)) return undefined;
  if (lightWeekOn(s.model, day, s.program) || quietWeeks({ program: s.program, reentryWeeks: s.reentryWeeks, around: day }).some(within)) return undefined;

  const dayOf = new Map(s.sessions.map((x) => [x.id, x.scheduledDate]));
  const sameWeek = (l: SessionLog) => mondayOfWeek(dayOf.get(l.plannedSessionId ?? '') ?? l.completedDate) === mondayOfWeek(source.scheduledDate);
  const earlier = new Set(s.logs.filter((l) => l.id !== log.id && sameWeek(l)).flatMap((l) => (l.leftOut ?? []).map((f) => keyOf(f))));
  const painSpots = [
    ...(log.painReports ?? []).map((p) => p.area),
    ...(log.painAreas ?? []),
    ...openPainSpots(s.injuries, s.today),
  ];
  return { source, logId: log.id, slots: log.leftOut.map((f) => f.slot), painSpots, earlier, pause: s.pause };
}

// A slot is not an exercise of our own list, so in practice the name decides, also for one that came back.
const keyOf = (f: LeftOutFact) => exerciseKey(f.slot, f.name).key;

/** The supersets of the training they come from, for two exercises that both come back here. */
export function leftOutPairs(host: Pick<PlannedSession, 'forgeAdd'> | undefined, model: Parameters<typeof supersetsFor>[0]): SupersetPair[] {
  const items = (host?.forgeAdd?.kind === 'catchup' ? host.forgeAdd.add : []).flatMap((i) => ('templateId' in i ? [i] : []));
  return [...new Set(items.map((i) => i.templateId))].flatMap((id) => supersetsFor(model, id)
    .filter((pair) => pair.every((slot) => items.some((i) => i.templateId === id && i.slot === slot)))
    .map(([a, b]) => [`${LEFT_OUT_PREFIX}${a}`, `${LEFT_OUT_PREFIX}${b}`] as const));
}

/** The line on the receiving row in Week, short enough for 360 px. */
export function comesBackNote(host: PlannedSession, ctx: ComesBackContext): string | undefined {
  const rows = comesBackIn(host, ctx);
  return rows.length === 0 ? undefined : leftOutText.weekNote(rows.length);
}

interface ComesBackContext {
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  model: Model;
}

/** One exercise that comes back in a training, with the day it was left out. */
export interface ComesBack {
  item: ForgeAddItem & { slot: string; fromId: string };
  name: string;
  sets: number;
  leftOutOn: string;
  /** How much longer the training gets by it. */
  minutes?: number;
}

/** What comes back in this training now. The same test as Forge, so a lapsed one is not named. */
export function comesBackIn(host: PlannedSession, ctx: ComesBackContext): ComesBack[] {
  const holds = leftOutHoldsFor(ctx.sessions, ctx.logs);
  return rowsOf(host, ctx, (i) => holds(i, host.scheduledDate));
}

/** What waits, and why, for the sheet: without it an exercise that was announced just disappears. */
export function waitsNow(host: PlannedSession, ctx: ComesBackContext): (ComesBack & { why: LeftOutWait })[] {
  const held = heldBack(host, ctx.sessions, ctx.logs);
  return held.flatMap((h) => rowsOf(host, ctx, (i) => h.slot === i.slot && h.fromId === i.fromId).map((r) => ({ ...r, why: h.why })));
}

function rowsOf(host: PlannedSession, ctx: ComesBackContext, wanted: (item: { slot: string; fromId?: string }) => boolean): ComesBack[] {
  const add = host.forgeAdd;
  if (add?.kind !== 'catchup' || !validForgeAdd(add)) return [];
  return add.add.flatMap((i) => {
    if (!('slot' in i) || i.fromId === undefined || !wanted(i)) return [];
    const log = ctx.logs.find((l) => l.id === i.fromId);
    const template = ctx.templates.find((t) => t.id === ('templateId' in i ? i.templateId : host.templateId));
    const slot = template && forgeSlotsFor(template, ctx.model, host.scheduledDate).find((s) => s.id === i.slot);
    if (!log || !slot) return [];
    const { key } = exerciseKey(slot.id, slot.exerciseName);
    return [{ item: { ...i, fromId: i.fromId }, name: exerciseById(key)?.name ?? slot.exerciseName, sets: 'plus' in i ? i.plus : i.sets, leftOutOn: log.completedDate, ...(i.minutes ? { minutes: i.minutes } : {}) }];
  });
}

/** The exercises in Forge that came back, by their slot there. One that only gave more sets to an own exercise is none. */
export function comesBackSlots(host: PlannedSession | undefined, ctx: ComesBackContext): ReadonlyMap<string, ComesBack> {
  return new Map((host ? comesBackIn(host, ctx) : []).flatMap((r) => ('templateId' in r.item ? [[`${LEFT_OUT_PREFIX}${r.item.slot}`, r] as const] : [])));
}
