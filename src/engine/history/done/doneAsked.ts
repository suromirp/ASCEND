// How many exercises of a strength training got every set the training asked for. The asked sets are the ones Forge
// opens with: the time limit, a light week and the build-up included.

import type { Program } from '../../../models/program';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { GoalMilestone, TrainingGoal } from '../../../models/goals';
import type { LegEaseDay } from '../../../models/legEase';
import type { ExerciseSetLog, SetLog } from '../../../models/sessionMeasures';
import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { effectiveStrengthData } from '../../forge/exercises/exerciseCorrection';
import { hasMountainGoal } from '../../forge/muscles/mountainMuscles';
import { lightPlanOn, lightSlot } from '../../forge/program/lightWeek';
import { logOrigin } from '../../forge/program/prescriptionCheck';
import { prescribedSets } from '../../forge/program/prescribedSets';
import { activeStrengthStrategy } from '../../forge/program/strengthProgram';
import { exerciseKey } from '../../forge/program/strengthHistory';
import { rampOn, rampSets, rampSlot } from '../../forge/program/strengthRamp';
import { resolveStrengthSettings } from '../../forge/program/strengthSettings/strengthSettings';
import { forgeShown, type ForgeShownArgs } from '../../forge/session/forgeShown';
import { slimStrategy } from '../../forge/session/forgeSlim';
import { parseReps } from '../../forge/session/forgeWorkout/workoutRow';
import { isExtraSlot } from '../../forge/session/sessionExtras';
import { isWorkSet } from '../../forge/session/workSets';

export interface AskedInput {
  log: SessionLog;
  logs: readonly SessionLog[];
  today: string;
  plannedSessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  program: Program | null | undefined;
  strategies: readonly StrengthProgramStrategy[];
  goals: readonly TrainingGoal[];
  goalMilestones: readonly GoalMilestone[];
  settings: ForgeShownArgs['settings'] & { legEaseDays?: LegEaseDay[] };
}

function askedSlots(input: AskedInput): ExercisePrescription[] {
  const { log, today, program, settings } = input;
  const row = input.plannedSessions.find((s) => s.id === log.plannedSessionId);
  const template = input.templates.find((t) => t.id === row?.templateId);
  // Another app asked its own sets, and without a planned training nothing was asked.
  if (!row || !template || template.type !== 'strength' || logOrigin(log) !== 'forge') return [];
  const date = row.scheduledDate;
  const model = settings.strengthModel;
  // As it stood before this training, because this log changes what is asked next.
  const logs = input.logs.filter((l) => l.id !== log.id && l.completedAt < log.completedAt);
  const templates = [...input.templates];
  const slim = slimStrategy(activeStrengthStrategy([...input.strategies]), templates, { program, date });
  const mountainGoal = resolveStrengthSettings(model).mountainMuscles && hasMountainGoal(input.goals, input.goalMilestones);
  const { slots } = forgeShown({ template, date, variant: log.variant, program, settings, logs, mountainGoal, row, week: { plannedSessionId: row.id, planned: input.plannedSessions, templates, today, ...slim } }).capped;
  const light = lightPlanOn(model, date, program);
  if (light) return slots.map((s) => lightSlot(s, light.setsFactor));
  const ramp = rampOn({ model, strategyId: slim.strategyId, logs, date, program, templateId: template.id });
  if (!ramp) return slots;
  const sets = rampSets(slots, ramp.ratio, ramp.cap);
  return slots.map((s) => rampSlot(s, ramp.ratio, sets?.[s.id]));
}

// A stretch you only tick off by the clock is never in the sets of a log.
const isTimed = (slot: ExercisePrescription) => parseReps(slot.reps)?.timedSec !== undefined && exerciseKey(slot.id, slot.exerciseName).exercise?.measure !== 'hold';

export interface AskedDone {
  full: number;
  total: number;
  /** The asked exercises with at least one work set. */
  trained: number;
  /** Asked sets and how many of those you did. A set you added on top is in neither. */
  sets: { done: number; asked: number };
  /** The asked sets of every exercise that was asked, by slot. */
  slots: ReadonlyMap<string, number>;
  /** What you left out, so that every exercise that counts can be seen. */
  leftOut: readonly { name: string; sets: number }[];
}

const rowOf = (set: SetLog) => /^(.+):([^:]+)$/.exec(set.rowId ?? '');

/** The slot of the training an exercise was done in, from the rows Forge wrote. */
export const slotOf = (entry: ExerciseSetLog): string | undefined => entry.sets.map((s) => rowOf(s)?.[1]).find((slot) => slot !== undefined);

/**
 * Undefined when it is not certain what was asked; then nobody may say what is missing or that nothing is. The plan is
 * made again from the settings of now, while Forge kept the ones it opened with. So it only counts when the rows in the
 * log fit it: every asked slot was done or left out, and there is no slot or row that this plan does not have.
 */
export function askedDone(input: AskedInput): AskedDone | undefined {
  const asked = new Map(askedSlots(input).filter((s) => prescribedSets(s) > 0 && !isTimed(s)).map((s) => [s.id, prescribedSets(s)]));
  if (asked.size === 0) return undefined;
  const done = new Map<string, { rows: Set<number>; sets: number }>();
  for (const e of effectiveStrengthData(input.log) ?? []) {
    const sets = e.sets.filter((s) => isWorkSet(s) && s.reps > 0);
    if (sets.length === 0) continue;
    const slot = slotOf(e);
    // Made by hand: the rows of Forge were never there.
    if (!slot) return undefined;
    if (isExtraSlot(slot)) continue;
    const rows = new Set(sets.flatMap((s) => /^s(\d+)$/.exec(rowOf(s)?.[2] ?? '')?.[1] ?? []).map(Number));
    if (!asked.has(slot) || Math.max(-1, ...rows) >= (asked.get(slot) ?? 0)) return undefined;
    // Two entries in one place are one exercise of the plan.
    const before = done.get(slot);
    done.set(slot, { rows: new Set([...(before?.rows ?? []), ...rows]), sets: (before?.sets ?? 0) + sets.length });
  }
  const leftOut = new Map((input.log.leftOut ?? []).map((f) => [f.slot, f.name]));
  if ([...leftOut.keys()].some((slot) => !asked.has(slot))) return undefined;
  let full = 0;
  let trained = 0;
  const count = { done: 0, asked: 0 };
  for (const [slot, sets] of asked) {
    const own = done.get(slot);
    if (!own && !leftOut.has(slot)) return undefined;
    count.asked += sets;
    if (!own) continue;
    // A set you added is in neither number, so only the rows of the plan count.
    count.done += own.rows.size;
    trained++;
    if (own.rows.size === sets) full++;
    // A set you added in the place of one of the plan cannot be told from a plan with fewer sets.
    else if (own.sets >= sets) return undefined;
  }
  // "Lichter" can be switched off after the training opened with it, and then fewer sets were asked than here.
  if (full < asked.size && input.settings.legEaseDays?.some((d) => d.plannedSessionId === input.log.plannedSessionId)) return undefined;
  const missing = [...leftOut].filter(([slot]) => !done.has(slot)).map(([slot, name]) => ({ name: exerciseKey(slot, name).exercise?.name ?? name, sets: asked.get(slot) ?? 0 }));
  return { full, total: asked.size, trained, sets: count, slots: asked, leftOut: missing };
}
