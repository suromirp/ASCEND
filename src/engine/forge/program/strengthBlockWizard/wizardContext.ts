import type { Program } from '../../../../models/program';
import type { PlannedSession, SessionTemplate } from '../../../../models/training';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../../../models/goalEngineConfig';
import { addDays, isoWeekday, mondayOfWeek, resolveProgramWeek } from '../../../../utils/dates';
import { otherOfTemplate } from '../../../body/legLoad';
import { isStrengthTemplate } from '../strengthTraining';
import type { DraftContext } from '../strengthBlockDraft';
import { resolveStrengthSettings } from '../strengthSettings/strengthSettings';
import type { StrengthSettings } from '../strengthSettings/strengthSettingsShape';
import type { RunDay } from '../weekFromRules';
import { openRestWeek } from '../lightWeek';
import { countedBudget } from '../../../week/timeBudget';

const counts = (s: Pick<PlannedSession, 'status'>): boolean => s.status !== 'skipped' && s.status !== 'optional';
const hasPlan = (planned: readonly Pick<PlannedSession, 'scheduledDate' | 'status'>[], monday: string): boolean =>
  planned.some((s) => s.scheduledDate >= monday && s.scheduledDate <= addDays(monday, 6) && counts(s));

// A block reaches the planning from week +2 on. When that week is still empty, the week of today is the best guess.
function blockWeek(planned: readonly Pick<PlannedSession, 'scheduledDate' | 'status'>[], today: string): string {
  const ahead = addDays(mondayOfWeek(today), 14);
  return hasPlan(planned, ahead) ? ahead : mondayOfWeek(today);
}

/** The first week the block reaches, or the one after it when that is a rest week. */
export function shownWeek(planned: readonly Pick<PlannedSession, 'scheduledDate' | 'status'>[], today: string, program?: Program | null): string {
  const first = blockWeek(planned, today);
  const next = addDays(first, 7);
  return openRestWeek(program, first) && hasPlan(planned, next) ? next : first;
}

/**
 * The running and hiking days that are heavy for the legs (0 is Monday), as still planned. A missed or optional
 * session does not count. It reads the first week the block reaches, or the one after it when that is a rest week,
 * because a rest week hides the heavy days that come back.
 */
export function runDaysOfWeek(args: {
  planned: readonly Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'status'>[];
  templates: readonly SessionTemplate[];
  today: string;
  program?: Program | null | undefined;
}): RunDay[] {
  const monday = shownWeek(args.planned, args.today, args.program);
  const end = addDays(monday, 6);
  const byId = new Map(args.templates.map((t) => [t.id, t]));
  const out = new Map<number, RunDay>();
  for (const s of args.planned) {
    if (s.scheduledDate < monday || s.scheduledDate > end || !counts(s)) continue;
    const template = byId.get(s.templateId);
    const other = template ? otherOfTemplate(template, false) : undefined;
    if (!other || (other.kind !== 'loop' && other.kind !== 'tocht') || other.legLoad !== 1) continue;
    const weekday = isoWeekday(s.scheduledDate) - 1;
    if (!out.has(weekday)) out.set(weekday, { weekday, kind: other.kind === 'tocht' ? 'tocht' : 'lang' });
  }
  return [...out.values()].sort((a, b) => a.weekday - b.weekday);
}

// The days of the first forecast week (0 is Monday) on which the planner puts no strength training: another training
// is there and the day has no time budget, or you never want two trainings on a day. The same test as dayHasRoomFor
// in scheduler.ts, so the wizard promises no week that the planner cannot place.
export const WEEKDAY_KEYS: readonly Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export function busyDaysOfWeek(args: {
  planned: readonly Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'status'>[];
  templates: readonly SessionTemplate[];
  today: string;
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>;
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'];
}): number[] {
  const monday = blockWeek(args.planned, args.today);
  const end = addDays(monday, 6);
  const byId = new Map(args.templates.map((t) => [t.id, t]));
  const out = new Set<number>();
  for (const s of args.planned) {
    if (s.scheduledDate < monday || s.scheduledDate > end || !counts(s)) continue;
    const template = byId.get(s.templateId);
    if (!template || isStrengthTemplate(template)) continue;
    const weekday = isoWeekday(s.scheduledDate) - 1;
    if (args.sameDayPairingPreference !== 'never' && countedBudget(args.dailyTimeBudget, WEEKDAY_KEYS[weekday])) continue;
    out.add(weekday);
  }
  return [...out].sort((a, b) => a - b);
}

/** The context of the draft: running days, the phase of your goal and the settings (without them the advice). */
export function wizardContext(args: { model: StrengthSettings | undefined; runs: readonly RunDay[]; busyDays?: readonly number[]; program?: Program | null; today: string }): DraftContext {
  const s = resolveStrengthSettings(args.model);
  const phaseId = args.program ? resolveProgramWeek(args.program, args.today)?.phase.id : undefined;
  return {
    runs: args.runs,
    ...(args.busyDays && args.busyDays.length > 0 ? { busyDays: args.busyDays } : {}),
    ...(phaseId ? { phaseId } : {}),
    focusPlaces: s.focusPlaces,
    setsPerSession: s.setsPerSession,
    spareLegs: s.spareLegs,
    fewerPlacesWhenRunning: s.fewerPlacesWhenRunning,
    repsFollowAim: s.repsFollowAim,
  };
}
