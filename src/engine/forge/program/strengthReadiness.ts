// "Klaar voor je doel" for Sterker worden with a target weight. The meter Krachttrend is per main exercise the gap in
// weeks of work: the estimated maximum of your best set of the last 4 weeks next to that of your goal. The growth per
// week depends on the level on that exercise, from the length of your own history. Beginner is never chosen here,
// because a short history in the app does not say that you just started. One exercise is never converted to another,
// and the sentence never says "je max is".

import type { TrainingGoal } from '../../../models/goals';
import type { SessionLog } from '../../../models/training';
import { STRENGTH_GROWTH, growthPer, type GrowthChoice, type StrengthLevel } from '../../../data/goalGrowth';
import { EXERCISES } from '../../../data/exercises';
import { matchExercise } from '../exercises/exerciseMatch';
import { addDays, daysBetween, localDateOf } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { computeGoalReadiness, readinessInputOf, type ExternalValue, type GoalReadiness, type ReadinessOptions } from '../../goals/goalReadiness';
import { fillFromWeeks, weeksOfWork } from '../../goals/goalGap';
import { EPLEY_DIVISOR, estimateSet } from './strengthModel/setEstimate';
import { kgLabel } from '../../../utils/kg';
import { effectiveStrengthData } from '../exercises/exerciseCorrection';

const STRENGTH_WINDOW_DAYS = 28;
// From this many days of history on an exercise it counts as "ervaren".
const EXPERIENCED_DAYS = 730;

// The share of each meter in the total.
const STRENGTH_WEIGHTS: Record<string, number> = { krachttrend: 0.6, hardeSets: 0.4 };

export function strengthLevelFor(historyDays: number): StrengthLevel {
  return historyDays > EXPERIENCED_DAYS ? 'ervaren' : 'gevorderd';
}

const norm = (s: string) => s.trim().toLowerCase();

// An exercise is recognised by its id in the list, its name or an alias, so a log under another name ("Barbell Back
// Squat") still counts for the goal "Kniebuiging". An old stored name that the list does not know keeps working
// through the plain comparison of names.
function listId(name: string): string | undefined {
  const byId = EXERCISES.find((e) => e.id === name.trim());
  return byId?.id ?? matchExercise(name);
}
const epley = (kg: number, reps: number) => kg * (1 + reps / EPLEY_DIVISOR);

interface ExerciseRead {
  exercise: string;
  text: string;
  share: number;
  weeks: number;
  level: StrengthLevel;
  historyDays: number;
}

/**
 * What the meter counts as your strength on this exercise now: the best estimate of the last four weeks, with what you
 * had left in a set counted in. `first` is the day of your first log of it.
 */
export function strengthNow(exerciseName: string, logs: readonly SessionLog[], date: string): { best: number; first: string } | undefined {
  const name = norm(exerciseName);
  const targetId = listId(exerciseName);
  const from = addDays(date, -STRENGTH_WINDOW_DAYS);
  let best: number | undefined;
  let first: string | undefined;
  for (const log of logs) {
    const data = effectiveStrengthData(log);
    if (log.completedDate > date || !data) continue;
    for (const ex of data) {
      const same = norm(ex.exerciseName) === name || norm(ex.exerciseId) === name
        || (targetId !== undefined && (listId(ex.exerciseId) === targetId || listId(ex.exerciseName) === targetId));
      if (!same) continue;
      if (!first || log.completedDate < first) first = log.completedDate;
      if (log.completedDate < from) continue;
      for (const set of ex.sets) {
        if (set.rirAssumed) continue;
        const est = estimateSet(set, {});
        if (!est || est.weight < 1) continue;
        if (best === undefined || est.strengthKg > best) best = est.strengthKg;
      }
    }
  }
  return best === undefined || !first ? undefined : { best, first };
}

/** The strength a target asks for, on the same scale as `strengthNow`. */
export const strengthNeeded = (target: { kg: number; reps: number }): number => epley(target.kg, target.reps);

function readExercise(target: { exercise: string; kg: number; reps: number }, logs: SessionLog[], date: string, growth: GrowthChoice): ExerciseRead | undefined {
  const now = strengthNow(target.exercise, logs, date);
  if (!now) return undefined;
  const { best, first } = now;
  const historyDays = Math.max(0, daysBetween(first, date));
  const level = strengthLevelFor(historyDays);
  const need = strengthNeeded(target);
  const weeks = weeksOfWork({ now: best, need, lowerIsBetter: false, weeklyGain: growthPer(STRENGTH_GROWTH[level], growth) });
  const kgNow = best / (1 + target.reps / EPLEY_DIVISOR);
  const missingKg = Math.round((target.kg - kgNow) * 2) / 2;
  // "Gehaald" comes from the same source as the meter: only when no weeks of work are left. When there is still work
  // but the gap rounds to zero, the text says so.
  const text = weeks === 0
    ? `${target.exercise}: gehaald`
    : missingKg <= 0
    ? `${target.exercise} nog minder dan een halve kilo voor ${target.reps} herhalingen`
    : `${target.exercise} nog ${kgLabel(missingKg)} voor ${target.reps} herhalingen`;
  return { exercise: target.exercise, text, share: fillFromWeeks(weeks), weeks, level, historyDays };
}

function readAll(goal: TrainingGoal, logs: SessionLog[], date: string, growth: GrowthChoice): ExerciseRead[] {
  const targets = (goal.details?.strengthTargets ?? []).filter((t) => t.kg > 0 && t.reps > 0);
  return targets.flatMap((t) => readExercise(t, logs, date, growth) ?? []);
}

/** "ongeveer 1 week werk", "ongeveer 6 weken werk", "minder dan een week werk". */
export function weeksWorkSaid(weeks: number): string {
  const n = Math.round(weeks);
  return n < 1 ? 'minder dan een week werk' : `ongeveer ${n} ${n === 1 ? 'week' : 'weken'} werk`;
}

function noteOf(reads: ExerciseRead[], growth: GrowthChoice): string | undefined {
  if (reads.length === 0) return undefined;
  const parts: string[] = [];
  for (const level of ['ervaren', 'gevorderd', 'beginner'] as const) {
    const list = reads.filter((r) => r.level === level);
    if (list.length === 0) continue;
    const pct = formatNumberNL(growthPer(STRENGTH_GROWTH[level], growth) * 100, 2);
    parts.push(level === 'ervaren'
      ? `Voor het tempo geldt ervaren (${pct}% per week) voor ${list.map((r) => r.exercise).join(' en ')}, omdat je die oefening al meer dan twee jaar logt.`
      : `Voor het tempo geldt gevorderd (${pct}% per week) voor ${list.map((r) => r.exercise).join(' en ')}: je geschiedenis daarop is korter dan twee jaar, en dan telt er geen beginnerswinst. Begin je net, dan gaat het sneller.`);
  }
  const weeks = reads.filter((r) => r.weeks > 0).map((r) => `${r.exercise} ${weeksWorkSaid(r.weeks)}`);
  if (weeks.length > 0) parts.push(`Bij ${growth === 'careful' ? 'voorzichtige' : 'gemiddelde'} groei: ${weeks.join(', ')}. Een schatting, geen voorspelling.`);
  return parts.join(' ');
}

export type StrengthReadiness = GoalReadiness;

export interface StrengthReadinessOptions {
  naming: { the: string; your: string };
  since?: string;
  /** 'equal' lets the meters weigh the same; otherwise 60% and 40%. */
  weighting?: 'speed' | 'equal';
  /** "Groei bij het rekenen": average (the advice) or careful. */
  growth?: GrowthChoice;
}

/**
 * Without target weights, or without a set in the last 4 weeks, the meter Krachttrend is missing, and the text says
 * so.
 */
export function computeStrengthReadiness(goal: TrainingGoal, logs: SessionLog[], today: string, options: StrengthReadinessOptions): StrengthReadiness | undefined {
  const input = readinessInputOf(goal);
  if (!input) return undefined;
  const growth = options.growth ?? 'average';
  const external: ReadinessOptions['external'] = (id, date): ExternalValue | undefined => {
    if (id !== 'krachttrend') return undefined;
    const reads = readAll(goal, logs, date, growth);
    if (reads.length === 0) return undefined;
    return { share: reads.reduce((s, r) => s + r.share, 0) / reads.length, text: reads.map((r) => r.text).join(', ') };
  };
  const r = computeGoalReadiness(input, logs, today, {
    naming: options.naming, since: options.since ?? localDateOf(goal.createdAt), external, weights: options.weighting === 'equal' ? undefined : STRENGTH_WEIGHTS,
  });
  // Volhouden is never filled on the tab Ascend, so it is not named as missing.
  const missing = r.missing.filter((m) => m.key !== 'volhouden');
  const missingSentence = missing.length > 0
    ? `Hier is nog niets van gemeten: ${missing.map((m) => `je ${m.label.toLowerCase()}`).join(', ').replace(/, ([^,]*)$/, ' en $1')}.`
    : undefined;
  const note = noteOf(readAll(goal, logs, today, growth), growth);
  return { ...r, missing, missingSentence: r.meters.length > 0 ? missingSentence : r.missingSentence, derivedNote: note ?? r.derivedNote };
}
