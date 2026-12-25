// Starting again gently after a pause. After so many days without a strength log (28 is the advice) the app proposes
// fewer sets for the first weeks: half in week one, three quarters in week two, then the normal block. Only sets: the
// weight after a pause comes from prescribe.ts, so the two never add up. The mark is that of the light week
// (`lightWeeks`, with `from: 'pauze'`), so the planner does not move and only Forge and Week per spier read it.

import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { addDays, daysBetween, mondayOfWeek } from '../../../utils/dates';
import { isoMoment } from './strengthSettings/storedValues';
import { normalizeStrengthSettings, resolveStrengthSettings } from './strengthSettings/strengthSettings';
import { RESTART_DAYS_ADVICE, type ForgePlanEntry } from './strengthSettings/forgePlan';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { lightRow, lightSets, shareWord, withLightWeek } from './lightWeek';
import { activeStrengthStrategy } from './strengthProgram';
import { dayMonth } from './strengthBlock';

// Half of the sets in week one, three quarters in week two.
export const RESTART_WEEKS: readonly number[] = [0.5, 0.75];
// Above this age the pause counts after fewer days. Without an age the choice of the setting holds.
const RESTART_OLDER_AGE = 65;
const RESTART_OLDER_DAYS = 14;
// Longer than 8 weeks is a long pause; longer than a year gets a line of its own.
const LONG_DAYS = 56;
const VERY_LONG_DAYS = 365;
// After more days than this without strength the proposal of Forge starts 5% lighter (LIGHTER_AFTER_DAYS in
// prescribe.ts).
const FORGE_LIGHTER_AFTER_DAYS = 28;
// How far ahead a planned strength training makes the proposal appear.
const AHEAD_DAYS = 6;

const RESTART_EYEBROW = 'Kracht';
const RESTART_TITLE = 'Rustig terug beginnen';
export const RESTART_ROW_TITLE = 'Rustig terug beginnen';
export const RESTART_TOGGLE = 'Begin rustig terug';
export const RESTART_STOP = 'Stoppen met rustig terug';
export const RESTART_KEEP_LINE = 'Je niveau en je mijlpalen blijven zoals ze zijn.';
export const RESTART_LONG_LINE = 'Na zo\'n lange pauze is dit een voorzichtig begin. Kies gerust lichter, de app rekent mee met wat je doet.';
export const RESTART_DECLINE_LINE = 'Liever niet: je traint meteen met al je sets.';
// Without a number, because the threshold can be set.
const RESTART_WHY_LINE = 'Na een pauze zakt je kracht een beetje. Het komt snel terug.';

export interface RestartPlan {
  days: number;
  /** The share of the sets per week. */
  weeks: number[];
  /** Longer than 8 weeks. */
  long: boolean;
  /** Longer than a year. */
  veryLong: boolean;
}

/** The threshold in days: the choice, and at most 14 above 65 years. */
export function restartThreshold(chosen: number = RESTART_DAYS_ADVICE, age?: number): number {
  return typeof age === 'number' && age > RESTART_OLDER_AGE ? Math.min(chosen, RESTART_OLDER_DAYS) : chosen;
}

/** Undefined below the threshold. */
export function restartPlan(daysSince: number, threshold: number): RestartPlan | undefined {
  if (!Number.isFinite(daysSince) || daysSince < threshold) return undefined;
  return { days: daysSince, weeks: [...RESTART_WEEKS], long: daysSince > LONG_DAYS, veryLong: daysSince > VERY_LONG_DAYS };
}

/** The day of your last strength log up to and including today; running does not count. */
export function lastStrengthDate(logs: readonly Pick<SessionLog, 'type' | 'completedDate'>[], today: string): string | undefined {
  let last: string | undefined;
  for (const l of logs) {
    if (l.type !== 'strength' || !l.completedDate || l.completedDate > today) continue;
    if (!last || l.completedDate > last) last = l.completedDate;
  }
  return last;
}

// The first planned strength training from today, within a week, that is not done yet.
function nextStrengthSession(args: {
  planned: readonly PlannedSession[];
  templates: readonly { id: string; type?: SessionTemplate['type'] }[];
  logs: readonly Pick<SessionLog, 'plannedSessionId'>[];
  today: string;
}): PlannedSession | undefined {
  const strength = new Set(args.templates.filter((t) => t.type === 'strength').map((t) => t.id));
  const logged = new Set(args.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const until = addDays(args.today, AHEAD_DAYS);
  return [...args.planned]
    .filter((s) => strength.has(s.templateId) && (s.status === 'planned' || s.status === 'moved') && !logged.has(s.id) && s.scheduledDate >= args.today && s.scheduledDate <= until)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
}

export interface RestartDue {
  /** The block that gets the rows. */
  blockId: string;
  /** Your last strength log identifies this pause; Liever niet remembers it. */
  lastDate: string;
  days: number;
  threshold: number;
  weeks: number[];
  veryLong: boolean;
  /** The Monday of the week of the first planned strength training. */
  weekStart: string;
  /** The first planned strength training, for the example. */
  next: Pick<PlannedSession, 'id' | 'templateId' | 'scheduledDate'>;
  /** Forge already starts 5% lighter after this pause. */
  forgeLighter: boolean;
}

const entriesOf = (model: unknown): [string, ForgePlanEntry][] => Object.entries(normalizeStrengthSettings(model)?.forgePlan ?? {});

// Already answered: Liever niet for the same last strength log, or a row from a pause that was written after that
// log, also when you stopped later.
function answered(model: unknown, lastDate: string): boolean {
  for (const [, entry] of entriesOf(model)) {
    if (entry.restartAsked && entry.restartAsked >= lastDate) return true;
    if ((entry.lightWeeks ?? []).some((r) => r.from === 'pauze' && r.at.slice(0, 10) > lastDate)) return true;
  }
  return false;
}

/**
 * Only with the setting on, a block, a pause of at least the threshold, a strength training planned within a week,
 * and a pause that is not answered yet.
 */
export function restartDue(args: {
  model: unknown;
  logs: readonly SessionLog[];
  planned: readonly PlannedSession[];
  templates: readonly { id: string; type?: SessionTemplate['type'] }[];
  strategies: readonly StrengthProgramStrategy[];
  today: string;
  age?: number;
}): RestartDue | undefined {
  const { model, logs, planned, templates, strategies, today, age } = args;
  const s = resolveStrengthSettings(normalizeStrengthSettings(model));
  if (!s.restartAfterBreak) return undefined;
  const strategy = activeStrengthStrategy([...strategies]);
  if (!strategy) return undefined;
  const lastDate = lastStrengthDate(logs, today);
  if (!lastDate) return undefined;
  const days = daysBetween(lastDate, today);
  const threshold = restartThreshold(s.restartDays, age);
  const plan = restartPlan(days, threshold);
  if (!plan || answered(model, lastDate)) return undefined;
  const next = nextStrengthSession({ planned, templates, logs, today });
  if (!next) return undefined;
  return {
    blockId: strategy.id,
    lastDate,
    days,
    threshold,
    weeks: plan.weeks,
    veryLong: plan.veryLong,
    weekStart: mondayOfWeek(next.scheduledDate),
    next: { id: next.id, templateId: next.templateId, scheduledDate: next.scheduledDate },
    forgeLighter: s.lighterAfterBreak && days > FORGE_LIGHTER_AFTER_DAYS,
  };
}

// "6 weken", "10 dagen", "meer dan een jaar".
function agoWords(days: number): string {
  if (days > VERY_LONG_DAYS) return 'meer dan een jaar';
  if (days < 14) return `${days} dagen`;
  return `${Math.floor(days / 7)} weken`;
}

// "Deze week: de helft van je sets. Volgende week: driekwart."
function restartPlanLine(weeks: readonly number[], weekStart: string, today: string): string {
  const thisWeek = weekStart === mondayOfWeek(today);
  const parts = weeks.map((f, i) => {
    const lead = i === 0 ? (thisWeek ? 'Deze week' : `De week van ${dayMonth(weekStart, today)}`) : i === 1 ? (thisWeek ? 'Volgende week' : 'De week erna') : `Week ${i + 1}`;
    return i === 0 ? `${lead}: ${shareWord(f)} van je sets.` : `${lead}: ${shareWord(f)}.`;
  });
  return `${parts.join(' ')} Daarna je gewone blok.`;
}

/** The example takes the first exercise that really loses sets. */
export function restartExample(slots: readonly Pick<ExercisePrescription, 'exerciseName' | 'sets' | 'setTargets'>[], factor: number): string | undefined {
  for (const slot of slots) {
    const sets = slot.setTargets && slot.setTargets.length > 0 ? slot.setTargets.length : slot.sets;
    const fewer = lightSets(sets, factor);
    if (Number.isFinite(sets) && fewer < sets) return `${slot.exerciseName}: ${fewer} ${fewer === 1 ? 'set' : 'sets'} in plaats van ${sets}.`;
  }
  return undefined;
}

export interface RestartView {
  eyebrow: string;
  title: string;
  /** "Je laatste krachttraining was 6 weken geleden." */
  fact: string;
  planLine: string;
  example?: string;
  weightLine: string;
  /** Why, the long pause, and your level. */
  lines: string[];
}

/** `slots` are the exercises of the next training as Forge gives them. */
export function restartView(due: RestartDue, args: { today: string; slots: readonly Pick<ExercisePrescription, 'exerciseName' | 'sets' | 'setTargets'>[] }): RestartView {
  const example = restartExample(args.slots, due.weeks[0] ?? 1);
  return {
    eyebrow: RESTART_EYEBROW,
    title: RESTART_TITLE,
    fact: `Je laatste krachttraining was ${agoWords(due.days)} geleden.`,
    planLine: restartPlanLine(due.weeks, due.weekStart, args.today),
    ...(example ? { example } : {}),
    weightLine: due.forgeLighter ? 'Je gewicht begint 5% lichter, zoals altijd na een pauze van meer dan vier weken.' : 'Je gewicht blijft zoals Forge het uitrekent.',
    lines: [
      RESTART_WHY_LINE,
      ...(due.veryLong ? [RESTART_LONG_LINE] : []),
      RESTART_KEEP_LINE,
    ],
  };
}

// A row from a pause that still holds (not stopped), in whichever block.
const activeRestartRows = (model: unknown) =>
  entriesOf(model).flatMap(([, e]) => (e.lightWeeks ?? []).filter((r) => r.from === 'pauze' && !r.undoneAt));

/** With a restart week in this week or later, the end of the block offers no light week. */
export function restartWeekActive(model: unknown, today: string): boolean {
  const monday = mondayOfWeek(today);
  return activeRestartRows(model).some((r) => mondayOfWeek(r.weekStart) >= monday);
}

/**
 * Akkoord: one row per week with `from: 'pauze'`, at the end of the list. `blockId` goes first, because at the end of
 * a block the rows belong in the new one. A week that already has an active row from a pause (two taps, two tabs)
 * gets no second one.
 */
export function restartAccepted(model: StrengthSettings | undefined, due: Pick<RestartDue, 'weekStart' | 'weeks'> & { blockId?: string }, now: string, blockId?: string): StrengthSettings {
  const id = blockId ?? due.blockId;
  let next: StrengthSettings = { ...(model ?? {}) };
  if (!id) return next;
  const taken = new Set(activeRestartRows(model).map((r) => mondayOfWeek(r.weekStart)));
  due.weeks.forEach((f, i) => {
    const monday = addDays(mondayOfWeek(due.weekStart), 7 * i);
    if (taken.has(monday)) return;
    const row = lightRow({ weekStart: monday, setsFactor: f, from: 'pauze', at: now });
    if (row) next = withLightWeek(next, id, row);
  });
  return next;
}

/** Liever niet: the day of your last strength log, so it does not come back for this pause. */
export function restartDeclined(model: StrengthSettings | undefined, due: Pick<RestartDue, 'blockId' | 'lastDate'>): StrengthSettings {
  if (!due.blockId || !/^\d{4}-\d{2}-\d{2}$/.test(due.lastDate)) return { ...(model ?? {}) };
  const plan = model?.forgePlan ?? {};
  return { ...(model ?? {}), forgePlan: { ...plan, [due.blockId]: { ...(plan[due.blockId] ?? {}), restartAsked: due.lastDate } } };
}

/**
 * Stopping: `undoneAt` on every row from a pause of this week and later. Weeks that have passed and a light week from
 * the end of the block stay. Counts from the later of today and `trainingDate`, the day of the training where you
 * tapped Stoppen, so a week that has passed never gets `undoneAt`.
 */
export function restartStopped(model: StrengthSettings | undefined, today: string, at: string, trainingDate?: string): StrengthSettings {
  const when = isoMoment(at);
  const plan = model?.forgePlan;
  if (!when || !plan) return { ...(model ?? {}) };
  const from = trainingDate && trainingDate > today ? trainingDate : today;
  const monday = mondayOfWeek(from);
  const hit = (r: { from: string; undoneAt?: string; weekStart: string }) => r.from === 'pauze' && !r.undoneAt && mondayOfWeek(r.weekStart) >= monday;
  const out: Record<string, ForgePlanEntry> = {};
  for (const [id, entry] of Object.entries(plan)) {
    out[id] = entry.lightWeeks?.some(hit) ? { ...entry, lightWeeks: entry.lightWeeks.map((r) => (hit(r) ? { ...r, undoneAt: when } : r)) } : entry;
  }
  return { ...(model ?? {}), forgePlan: out };
}
