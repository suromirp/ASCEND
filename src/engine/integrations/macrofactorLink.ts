// Turns a workout from the file into a proposal; nothing is stored here. A workout without a log makes a new log, tied
// to a free planned session of that template in the same week. A log that exists is only filled in where a field is
// empty, except for the takeover of "MacroFactor is leidend voor kracht" (engine/integrations/macrofactorLead.ts).

import { dayNearest, madeOn } from '../history/dayCorrection';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { ExerciseSetLog } from '../../models/sessionMeasures';
import { daysBetween, formatDateNL, formatHoursMinutesNL, mondayOfWeek, todayISO } from '../../utils/dates';
import { nameKey, type MacroFactorWorkout } from './macrofactorImport';
import { isLegSession, strengthDataFor, strengthRirFor } from './macrofactorSets';
import { strengthChangeFor, type StrengthChange } from './macrofactorLead';
import { enrichStrengthData } from './macrofactorEnrich';
import { findSameWorkoutLog, logsOfWorkoutsInFile } from './macrofactorSame';
import type { SessionLogDraft } from './activityImport/activityDraft';
import { profileIdFromWorkoutName } from '../forge/exercises/machineWeights';
import type { GymProfile } from '../forge/program/strengthSettings/gymProfile';
import { plausibleStrengthMinutes } from '../history/logDuration';

export { isLegSession, strengthDataFor, strengthRirFor };

/**
 * From the name of the workout (as nameKey) to a template id. null means that the user said it is not part of ASCEND,
 * so it is never offered again.
 */
export type NameMapping = Record<string, string | null>;

function workoutMinutes(workout: MacroFactorWorkout, template: SessionTemplate, planned?: PlannedSession): number {
  // A workout left open for days in MacroFactor has no usable duration.
  const minutes = plausibleStrengthMinutes(workout.durationSec ? Math.max(1, Math.round(workout.durationSec / 60)) : undefined);
  if (minutes) return minutes;
  return planned?.plannedMinutes ?? template.durationVariants.full;
}

export function workoutToDraft(workout: MacroFactorWorkout, template: SessionTemplate, planned?: PlannedSession, profiles: GymProfile[] = []): SessionLogDraft {
  const minutes = workoutMinutes(workout, template, planned);
  const startMs = new Date(workout.start).getTime();
  const draft: SessionLogDraft = {
    plannedSessionId: planned?.id,
    templateId: template.id,
    type: template.type,
    completedDate: workout.date,
    completedAt: new Date(startMs + minutes * 60_000).toISOString(),
    variant: 'custom',
    durationMinutes: minutes,
    strengthData: strengthDataFor(workout, template),
    strengthRir: strengthRirFor(workout, template),
    // "Benen A @ naam" gives the gym profile of that name.
    gymProfileId: profileIdFromWorkoutName(workout.name, profiles),
    externalId: workout.externalId,
    source: 'macrofactor',
  };
  return Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== undefined)) as SessionLogDraft;
}

export type LogPatch = Partial<Pick<SessionLog, 'strengthData' | 'strengthRir' | 'externalId'>>;

/**
 * Runs again on the log as it is stored at that moment, so that a field filled in meanwhile is never overwritten. Empty
 * when there is nothing to add; the id alone is not worth a change.
 */
export function supplementPatch(log: SessionLog, workout: MacroFactorWorkout, template: SessionTemplate): LogPatch {
  const patch: LogPatch = {};
  if (!log.strengthData || log.strengthData.length === 0) patch.strengthData = strengthDataFor(workout, template);
  if (log.strengthRir === undefined) {
    const rir = strengthRirFor(workout, template);
    if (rir !== undefined) patch.strengthRir = rir;
  }
  if (Object.keys(patch).length > 0 && log.externalId === undefined) patch.externalId = workout.externalId;
  return patch;
}

type MacroFactorProposal =
  | { kind: 'new'; workout: MacroFactorWorkout; template: SessionTemplate; planned?: PlannedSession; draft: SessionLogDraft; doubt?: string; durationChosen?: true }
  | { kind: 'supplement'; workout: MacroFactorWorkout; template: SessionTemplate; log: SessionLog; patch: LogPatch; doubt?: string }
  // The numbers of the file take over; the old ones stay on the log (engine/integrations/macrofactorLead.ts).
  | { kind: 'takeover'; workout: MacroFactorWorkout; template: SessionTemplate; log: SessionLog; change: StrengthChange; doubt?: string }
  // The working sets equal those of the file, so only the empty reps in reserve and warm-up sets are added
  // (engine/integrations/macrofactorEnrich.ts).
  | { kind: 'enrich'; workout: MacroFactorWorkout; template: SessionTemplate; log: SessionLog; strengthData: ExerciseSetLog[]; doubt?: string }
  // The name is not linked to a template yet.
  | { kind: 'unmapped'; workout: MacroFactorWorkout };

// A longer strength workout is a fault in the file (a stopwatch left running).
const LONGEST_PLAUSIBLE_WORKOUT_MIN = 300;
const MOST_PLAUSIBLE_REPS = 300;
const MOST_PLAUSIBLE_WEIGHT_KG = 1000;

/**
 * One short sentence, or undefined when the row looks fine. Such a row is not part of "Alles verwerken" unless ticked.
 */
export function doubtAbout(workout: MacroFactorWorkout, today: string = todayISO(), skipDuration = false): string | undefined {
  if (workout.date > today) return `Deze training staat in de toekomst (${formatDateNL(workout.date)}).`;
  if (!skipDuration && workout.durationSec && workout.durationSec / 60 > LONGEST_PLAUSIBLE_WORKOUT_MIN) {
    return `De duur in het bestand is ${formatHoursMinutesNL(Math.round(workout.durationSec / 60))}. Dat lijkt te lang.`;
  }
  const odd = workout.exercises.some((e) => e.sets.some((s) => s.reps > MOST_PLAUSIBLE_REPS || Math.abs(s.weightKg ?? 0) > MOST_PLAUSIBLE_WEIGHT_KG));
  if (odd) return 'Een set heeft een onwaarschijnlijk gewicht of aantal herhalingen.';
  return undefined;
}

export interface MacroFactorPlan {
  proposals: MacroFactorProposal[];
  // Nothing to offer: already in the log, left out by the user, or not for ASCEND.
  alreadyDone: number;
}

// A log that came from a file, or that took over its numbers. Other logs can still be filled in.
const isMacroFactorLog = (l: SessionLog) => !!l.externalId?.startsWith('macrofactor:') || !!l.manualMeasured?.strength;

const sameWeek = (a: string, b: string) => mondayOfWeek(a) === mondayOfWeek(b);

function nearest<T>(items: T[], dateOf: (item: T) => string, day: string): T | undefined {
  return [...items].sort((a, b) => Math.abs(daysBetween(day, dateOf(a))) - Math.abs(daysBetween(day, dateOf(b))))[0];
}

/**
 * Oldest workout first, and each log and planned session is used once:
 * - a log of that template in the same week is the same training, so it is filled in, or taken over with `leads`;
 * - else a free planned session of that template in the same week;
 * - else it is saved on its own under that template.
 */
export function planMacroFactor(
  workouts: MacroFactorWorkout[],
  mapping: NameMapping,
  dismissed: string[],
  planned: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  leads = true,
  // Name keys linked "als losse krachttraining": never tied to a planned session.
  loose: string[] = [],
  today: string = todayISO(),
  profiles: GymProfile[] = [],
): MacroFactorPlan {
  // A log that was put on another day also counts on the day it was made with, but only for a workout around that day,
  // and it waits for the workout of exactly that day when the file has one. A workout on its chosen day goes first.
  const mayBeWorkout = (l: SessionLog, workout: MacroFactorWorkout, templateId: string): boolean => {
    const made = madeOn(l).date;
    if (l.dayCorrection && made !== workout.date && l.completedDate !== workout.date && workouts.some((w) => w.date === made && mapping[nameKey(w.name)] === templateId)) return false;
    return sameWeek(l.completedDate, workout.date) || (!!l.dayCorrection && Math.abs(daysBetween(made, workout.date)) <= 1);
  };
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const dismissedSet = new Set(dismissed);
  const storedIds = new Set(logs.flatMap((l) => [l.externalId, l.manualMeasured?.strength?.workoutId]).filter((id): id is string => !!id));
  const loggedPlanned = new Set(logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const claimedLogs = new Set<string>();
  // Logs that belong to another workout of this file, or that a renamed workout matched by its sets.
  const sameLogs = logsOfWorkoutsInFile(workouts, logs);
  const claimedPlanned = new Set<string>();
  const proposals: MacroFactorProposal[] = [];
  let alreadyDone = 0;

  for (const workout of [...workouts].sort((a, b) => a.start.localeCompare(b.start))) {
    if (dismissedSet.has(workout.externalId)) {
      alreadyDone++;
      continue;
    }
    if (storedIds.has(workout.externalId)) {
      const stored = logs.find((l) => l.externalId === workout.externalId || l.manualMeasured?.strength?.workoutId === workout.externalId);
      const storedTemplate = stored ? templateById.get(stored.templateId) : undefined;
      const strengthData = stored ? enrichStrengthData(stored, workout) : undefined;
      if (stored && storedTemplate && strengthData) proposals.push({ kind: 'enrich', workout, template: storedTemplate, log: stored, strengthData });
      else alreadyDone++;
      continue;
    }
    // A workout that was renamed in MacroFactor or moved to another program: the sets of a log on the same day say that
    // it is that workout and not a new one.
    const same = findSameWorkoutLog(workout, logs, sameLogs);
    if (same) {
      sameLogs.add(same.id);
      const sameTemplate = templateById.get(same.templateId);
      const strengthData = enrichStrengthData(same, workout);
      if (sameTemplate && strengthData) proposals.push({ kind: 'enrich', workout, template: sameTemplate, log: same, strengthData });
      else alreadyDone++;
      continue;
    }
    const key = nameKey(workout.name);
    if (!(key in mapping)) {
      proposals.push({ kind: 'unmapped', workout });
      continue;
    }
    const templateId = mapping[key];
    const template = templateId ? templateById.get(templateId) : undefined;
    if (templateId === null) {
      alreadyDone++;
      continue;
    }
    if (!template) {
      // The linked template is gone, so ask again.
      proposals.push({ kind: 'unmapped', workout });
      continue;
    }

    const sameTemplateLog = nearest(
      logs.filter((l) => l.templateId === template.id && !isMacroFactorLog(l) && !claimedLogs.has(l.id) && mayBeWorkout(l, workout, template.id)),
      (l) => dayNearest(l, workout.date),
      workout.date,
    );
    if (sameTemplateLog) {
      claimedLogs.add(sameTemplateLog.id);
      if (leads && !sameTemplateLog.manualMeasured) {
        const change = strengthChangeFor(sameTemplateLog, workout, template);
        if (change) proposals.push({ kind: 'takeover', workout, template, log: sameTemplateLog, change });
        else alreadyDone++;
        continue;
      }
      const patch = supplementPatch(sameTemplateLog, workout, template);
      if (Object.keys(patch).length === 0) alreadyDone++;
      else proposals.push({ kind: 'supplement', workout, template, log: sameTemplateLog, patch });
      continue;
    }

    const free = loose.includes(key) ? undefined : nearest(
      planned.filter(
        (s) => s.templateId === template.id && s.status !== 'skipped' && !loggedPlanned.has(s.id) && !claimedPlanned.has(s.id) && sameWeek(s.scheduledDate, workout.date),
      ),
      (s) => s.scheduledDate,
      workout.date,
    );
    if (free) claimedPlanned.add(free.id);
    proposals.push({ kind: 'new', workout, template, planned: free, draft: workoutToDraft(workout, template, free, profiles) });
  }
  const marked = proposals.map((p) => {
    if (p.kind === 'unmapped') return p;
    const doubt = doubtAbout(p.workout, today);
    return doubt ? { ...p, doubt } : p;
  });
  return { proposals: marked, alreadyDone };
}
