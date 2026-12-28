// How many exercises of a strength training got every set the training asked for. The asked sets are the ones Forge
// opens with: the time limit, a light week, the build-up and "Lichter" included.

import type { Program } from '../../../models/program';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { GoalMilestone, TrainingGoal } from '../../../models/goals';
import type { LegEaseDay } from '../../../models/legEase';
import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { decisionFor, easeSlots } from '../../body/legDayEase';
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
import { isWorkSet } from '../../forge/session/workSets';
import { resolveLegEaseHow } from '../../settings/legEaseSettings';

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
  settings: ForgeShownArgs['settings'] & { legEaseDays?: LegEaseDay[]; legEaseHow?: unknown };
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
  const eased = decisionFor(settings.legEaseDays, date, row.id)?.choice === 'lichter' ? easeSlots(slots, resolveLegEaseHow(settings)).slots : slots;
  const light = lightPlanOn(model, date, program);
  if (light) return eased.map((s) => lightSlot(s, light.setsFactor));
  const ramp = rampOn({ model, strategyId: slim.strategyId, logs, date, program, templateId: template.id });
  if (!ramp) return eased;
  const sets = rampSets(slots, ramp.ratio, ramp.cap);
  return eased.map((s) => rampSlot(s, ramp.ratio, sets?.[s.id]));
}

// A stretch you only tick off by the clock is never in the sets of a log.
const isTimed = (slot: ExercisePrescription) => parseReps(slot.reps)?.timedSec !== undefined && exerciseKey(slot.id, slot.exerciseName).exercise?.measure !== 'hold';

export interface AskedDone {
  full: number;
  total: number;
  /** The asked sets of the exercises you did a part of, by exercise key. */
  short: ReadonlyMap<string, number>;
}

/** Undefined when it is not known what was asked; then nobody may say that everything is done. */
export function askedDone(input: AskedInput): AskedDone | undefined {
  const asked = askedSlots(input).filter((s) => prescribedSets(s) > 0 && !isTimed(s));
  if (asked.length === 0) return undefined;
  const did = (effectiveStrengthData(input.log) ?? []).map((e) => ({ key: exerciseKey(e.exerciseId, e.exerciseName).key, sets: e.sets.filter((s) => isWorkSet(s) && s.reps > 0).length }));
  const short = new Map<string, number>();
  const open = asked.filter((slot) => {
    const at = did.findIndex((d) => d.key === exerciseKey(slot.id, slot.exerciseName).key);
    if (at < 0) return true;
    const [own] = did.splice(at, 1);
    if (own.sets >= prescribedSets(slot)) return false;
    short.set(own.key, prescribedSets(slot));
    return true;
  });
  // An exercise you swapped for today has another name; what is left goes together in the order of the training.
  const missing = open.filter((slot) => {
    const found = did.findIndex((d) => d.sets >= prescribedSets(slot));
    if (found < 0) return true;
    did.splice(found, 1);
    return false;
  });
  return { full: asked.length - missing.length, total: asked.length, short };
}
