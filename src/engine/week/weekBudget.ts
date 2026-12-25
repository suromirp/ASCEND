// The week budget without a goal: how many minutes and strength trainings a week asks for, and how many you did. It is
// worked out from the logs and the direction, and never stored. A moderate minute counts 1 and a vigorous one 2, as in
// the physical activity guideline. Vigorous comes from the heart rate (zone 4 and up), else your own RPE (7 and up),
// else the intended effort. Strength is a count of its own, and recovery counts nowhere.

import { ADVICE_DIRECTION, DIRECTIONS, GUIDELINE_MINUTES, GUIDELINE_STRENGTH, MINUTES_CEILING, type DirectionId, type WaveShape } from '../../data/directions';
import type { SessionLog } from '../../models/training';
import { logDay, type PlannedById } from '../history/logDay';
import { addDays } from '../../utils/dates';
import { parseDirection, startMinutes } from '../goals/direction';
import type { HeartRateSettings } from '../body/heartRateZones';
import { minutesByZone } from '../body/intensityMinutes';
import { waveMinutes, type WaveWeek } from '../planning/waves';

export const HARD_RPE = 7;

/** What you changed on the week budget (`AppSettings.weekBudget`). Empty is the advice. */
export interface WeekBudgetChoice {
  minutes?: number;
  strength?: number;
  // Vigorous minutes count double, which is the default.
  doubleHard: boolean;
}

const MIN_CHOICE_MINUTES = 30;
const MAX_CHOICE_MINUTES = MINUTES_CEILING;
const MAX_CHOICE_STRENGTH = 4;

/** An unknown or senseless stored value falls back to the advice. */
export function resolveWeekBudget(raw: unknown): WeekBudgetChoice {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const minutes = typeof r.minutes === 'number' && Number.isFinite(r.minutes) ? Math.round(r.minutes) : undefined;
  const strength = typeof r.strength === 'number' && Number.isInteger(r.strength) ? r.strength : undefined;
  return {
    ...(minutes !== undefined && minutes >= MIN_CHOICE_MINUTES && minutes <= MAX_CHOICE_MINUTES ? { minutes } : {}),
    ...(strength !== undefined && strength >= 1 && strength <= MAX_CHOICE_STRENGTH ? { strength } : {}),
    doubleHard: r.doubleHard !== false,
  };
}

export interface CountOptions {
  hr?: HeartRateSettings;
  // The heart rate numbers a run of that day counts with, instead of `hr`: a number the app adjusts later never
  // re-counts the weeks a plan stands on.
  hrOn?: (day: string) => HeartRateSettings | undefined;
  doubleHard: boolean;
  // The intended effort, 1 to 10, for a log without heart rate and without RPE.
  intendedRpe?: (log: SessionLog) => number | undefined;
  // With the planned sessions, a log counts on the day of its planned training (`logDay`), as in Week.
  plannedById?: PlannedById;
}

const dayOfLog = (log: SessionLog, plannedById?: PlannedById): string => (plannedById ? logDay(log, plannedById) : log.completedDate);

export interface CountedDetail {
  // As logged, in minutes.
  duration: number;
  // The part that counts for the week budget.
  counted: number;
  // The vigorous minutes.
  hard: number;
}

const NONE: CountedDetail = { duration: 0, counted: 0, hard: 0 };

/** What a training counts in minutes. Strength and recovery do not count here. */
export function countedDetail(log: SessionLog, opts: CountOptions): CountedDetail {
  if (log.type === 'strength' || log.type === 'recovery') return NONE;
  const duration = Math.max(0, log.durationMinutes || 0);
  if (duration === 0) return NONE;
  const weight = opts.doubleHard ? 2 : 1;
  const zones = minutesByZone(log, opts.hrOn ? opts.hrOn(log.completedDate) : opts.hr);
  if (zones) {
    return { duration, counted: zones.easy + zones.middle + zones.hard * weight, hard: zones.hard };
  }
  const rpe = typeof log.rpe === 'number' ? log.rpe : opts.intendedRpe?.(log);
  const hard = typeof rpe === 'number' && rpe >= HARD_RPE;
  return { duration, counted: hard ? duration * weight : duration, hard: hard ? duration : 0 };
}

// A minimum variant, only the core of the training, does not count.
function countsAsStrength(log: SessionLog): boolean {
  return log.type === 'strength' && log.variant !== 'minimum';
}

export function strengthCount(logs: readonly SessionLog[], weekStart: string, plannedById?: PlannedById): number {
  const end = addDays(weekStart, 7);
  return logs.filter((l) => dayOfLog(l, plannedById) >= weekStart && dayOfLog(l, plannedById) < end && countsAsStrength(l)).length;
}

interface WeekItem {
  log: SessionLog;
  kind: 'minutes' | 'strength';
  detail: CountedDetail;
}

function weekItems(logs: readonly SessionLog[], weekStart: string, opts: CountOptions): WeekItem[] {
  const end = addDays(weekStart, 7);
  return logs
    .filter((l) => dayOfLog(l, opts.plannedById) >= weekStart && dayOfLog(l, opts.plannedById) < end)
    .sort((a, b) => dayOfLog(a, opts.plannedById).localeCompare(dayOfLog(b, opts.plannedById)) || a.completedAt.localeCompare(b.completedAt))
    .flatMap((log): WeekItem[] => {
      if (countsAsStrength(log)) return [{ log, kind: 'strength', detail: NONE }];
      const detail = countedDetail(log, opts);
      return detail.counted > 0 ? [{ log, kind: 'minutes', detail }] : [];
    });
}

export function countedMinutesOfWeek(logs: readonly SessionLog[], weekStart: string, opts: CountOptions): number {
  return weekItems(logs, weekStart, opts).reduce((sum, i) => sum + i.detail.counted, 0);
}

/** The average of the `weeks` weeks before `beforeMonday`, or nothing when you did nothing in those weeks. */
export function recentAverage(logs: readonly SessionLog[], beforeMonday: string, opts: CountOptions, weeks = 4): number | undefined {
  let total = 0;
  for (let w = 1; w <= weeks; w++) total += countedMinutesOfWeek(logs, addDays(beforeMonday, -7 * w), opts);
  return total > 0 ? total / weeks : undefined;
}

export interface WeekBudget {
  minutes: number;
  strength: number;
  // The light week of a wave.
  light: boolean;
}

export interface BudgetContext {
  choice?: WeekBudgetChoice;
  // The average of the four weeks before the wave, for the direction Fitter worden.
  history?: number;
  wave?: Pick<WaveWeek, 'week' | 'light'>;
  // The wave after your setting Golven (`waveShapeFor`). Without it, the one of the direction.
  shape?: WaveShape | null;
}

/**
 * The budget of a week for a direction. Your own values (`choice`) replace the advice as the base, and a wave puts
 * its build and light week on top.
 */
export function budgetFor(id: DirectionId, ctx: BudgetContext = {}): WeekBudget {
  const spec = DIRECTIONS[id];
  const base = ctx.choice?.minutes ?? startMinutes(id, ctx.history);
  const strength = ctx.choice?.strength ?? spec.strength.value;
  const shape = ctx.shape === undefined ? spec.wave.value : ctx.shape;
  if (shape && ctx.wave) {
    return { minutes: Math.min(MINUTES_CEILING, waveMinutes(base, shape, ctx.wave.week)), strength, light: ctx.wave.light };
  }
  return { minutes: base, strength, light: false };
}

/**
 * Below the guideline is a choice and not a mistake. With strength training off, the budget counts no strength and
 * only the minutes are tested.
 */
export function belowGuideline(budget: Pick<WeekBudget, 'minutes' | 'strength'>, strengthOn = true): boolean {
  return budget.minutes < GUIDELINE_MINUTES || (strengthOn && budget.strength < GUIDELINE_STRENGTH);
}

export interface WeekProgress {
  minutes: number;
  target: number;
  strengthDone: number;
  strengthTarget: number;
  // A share from 0 to 1, for the ring.
  fraction: number;
  remaining: number;
  items: WeekItem[];
}

export function weekProgress(logs: readonly SessionLog[], weekStart: string, budget: Pick<WeekBudget, 'minutes' | 'strength'>, opts: CountOptions): WeekProgress {
  const items = weekItems(logs, weekStart, opts);
  const minutes = Math.round(items.reduce((sum, i) => sum + i.detail.counted, 0));
  const target = budget.minutes;
  return {
    minutes,
    target,
    strengthDone: items.filter((i) => i.kind === 'strength').length,
    strengthTarget: budget.strength,
    fraction: target > 0 ? Math.min(1, minutes / target) : 0,
    remaining: Math.max(0, target - minutes),
    items,
  };
}

/**
 * What is still planned this week and counts, in counted minutes: from today, not logged, not skipped and without
 * strength or recovery. `minutesOf` is the length as the planning gives it. A vigorous minute counts double when
 * that is on.
 */
export function plannedRestOfWeek(
  sessions: readonly { id: string; templateId: string; scheduledDate: string; status: string }[],
  templates: ReadonlyMap<string, { type: string; intendedRpe?: number }>,
  minutesOf: (session: { id: string; templateId: string; scheduledDate: string }) => number,
  today: string,
  weekStart: string,
  loggedIds: ReadonlySet<string>,
  doubleHard: boolean,
): number {
  const end = addDays(weekStart, 6);
  let total = 0;
  for (const s of sessions) {
    if (s.scheduledDate < today || s.scheduledDate > end || s.status === 'skipped' || loggedIds.has(s.id)) continue;
    const t = templates.get(s.templateId);
    if (!t || t.type === 'strength' || t.type === 'recovery') continue;
    const hard = doubleHard && (t.intendedRpe ?? 0) >= HARD_RPE;
    total += Math.max(0, minutesOf(s)) * (hard ? 2 : 1);
  }
  return Math.round(total);
}

/**
 * The budget as the setting shows it: your direction, or the advice, with your own values on top, without a wave
 * and without history.
 */
export function settingBudget(s: { direction?: unknown; weekBudget?: unknown }): { id: DirectionId; chosen: boolean; budget: WeekBudget; choice: WeekBudgetChoice } {
  const chosen = parseDirection(s.direction);
  const id = chosen ?? ADVICE_DIRECTION;
  const choice = resolveWeekBudget(s.weekBudget);
  return { id, chosen: chosen !== undefined, budget: budgetFor(id, { choice }), choice };
}

/** With strength training off, the text names only the minutes. */
export const budgetText = (b: Pick<WeekBudget, 'minutes' | 'strength'>, strengthOn = true): string =>
  strengthOn ? `${b.minutes} min, ${b.strength}\u00d7 kracht` : `${b.minutes} min`;
