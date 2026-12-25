// "MacroFactor is leidend voor kracht" is one of the exceptions to append-only logs: the duration, sets and reps in
// reserve of the file take over in a log that exists. Feel, effort, pain and notes are never read here. The old numbers
// stay on the log in `manualMeasured`, so that engine/integrations/watchAlign.ts#restoreManual can put them back.

import type { SessionLog, SessionTemplate } from '../../models/training';
import type { ExerciseSetLog, ManualMeasured, ManualStrength } from '../../models/sessionMeasures';
import { formatNumberNL } from '../../utils/number';
import { plausibleStrengthMinutes } from '../history/logDuration';
import type { MacroFactorWorkout } from './macrofactorImport';
import { isWorkSet } from '../forge/session/workSets';
import { formatHoursMinutesNL } from '../../utils/dates';
import { legacySetShape, strengthDataFor, strengthRirFor } from './macrofactorSets';

export const isStrengthTakeover = (log: SessionLog): boolean => !!log.manualMeasured?.strength;

const setCount = (data: ExerciseSetLog[] | undefined): number | undefined => (data ? data.reduce((n, e) => n + e.sets.filter(isWorkSet).length, 0) : undefined);

export interface StrengthChange {
  /** Present only when the minutes differ. */
  duration?: { before: number; after: number };
  /** The number of sets on each side; `before` is absent when the log had no sets at all. */
  exercises?: { before: number | undefined; after: number };
  /** Reps in reserve, for a leg session only (strengthRirFor). */
  rir?: { before: number | undefined; after: number };
}

export function strengthChangeFor(log: SessionLog, workout: MacroFactorWorkout, template: SessionTemplate): StrengthChange | undefined {
  const change: StrengthChange = {};
  const after = plausibleStrengthMinutes(workout.durationSec ? Math.max(1, Math.round(workout.durationSec / 60)) : undefined);
  if (after) {
    if (after !== log.durationMinutes) change.duration = { before: log.durationMinutes, after };
  }
  const data = strengthDataFor(workout, template);
  if (JSON.stringify(legacySetShape(data, log.strengthData)) !== JSON.stringify(legacySetShape(log.strengthData))) change.exercises = { before: setCount(log.strengthData), after: setCount(data)! };
  const rir = strengthRirFor(workout, template);
  if (rir !== undefined && rir !== log.strengthRir) change.rir = { before: log.strengthRir, after: rir };
  return change.duration || change.exercises || change.rir ? change : undefined;
}

/** The same log when nothing changes, or when the watch already put a takeover on it. */
export function applyStrengthTakeover(
  log: SessionLog,
  workout: MacroFactorWorkout,
  template: SessionTemplate,
  now: Date,
  clearedProgressIds: string[] = [],
): SessionLog {
  if (log.manualMeasured) return log;
  const change = strengthChangeFor(log, workout, template);
  if (!change) return log;
  const values: ManualMeasured['values'] = {};
  const strength: ManualStrength = { workoutId: workout.externalId };
  const next: SessionLog = { ...log };
  if (change.duration) {
    values.durationMinutes = change.duration.before;
    next.durationMinutes = change.duration.after;
  }
  if (change.exercises) {
    strength.strengthData = log.strengthData ?? null;
    next.strengthData = strengthDataFor(workout, template);
  }
  if (change.rir) {
    strength.strengthRir = log.strengthRir ?? null;
    next.strengthRir = change.rir.after;
  }
  // A log without an id is tied to the workout, so that the workout is never offered again. A strength entry from the
  // watch keeps its own id, because the activity stays tied to it.
  if (log.externalId === undefined) {
    strength.tied = { source: log.source };
    next.externalId = workout.externalId;
    next.source = 'macrofactor';
  }
  next.manualMeasured = {
    at: now.toISOString(),
    values,
    strength,
    ...(clearedProgressIds.length > 0 ? { clearedProgressIds } : {}),
  };
  return next;
}

const setsText = (n: number) => `${n} ${n === 1 ? 'set' : 'sets'}`;

export function describeStrengthChange(change: StrengthChange): string {
  const parts: string[] = [];
  if (change.duration) parts.push(`duur ${formatHoursMinutesNL(change.duration.before)} wordt ${formatHoursMinutesNL(change.duration.after)}`);
  if (change.exercises) {
    const { before, after } = change.exercises;
    parts.push(before === undefined ? `${setsText(after)} komen erbij` : before === after ? `de oefeningen en gewichten worden die van MacroFactor` : `${setsText(before)} wordt ${setsText(after)}`);
  }
  if (change.rir) {
    const { before, after } = change.rir;
    const n = (v: number) => formatNumberNL(v, v % 1 === 0 ? 0 : 1);
    parts.push(before === undefined ? `herhalingen in reserve ${n(after)} komt erbij` : `herhalingen in reserve ${n(before)} wordt ${n(after)}`);
  }
  return parts.join(', ');
}
