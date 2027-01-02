// Periods in which you are free or away. A period is a fact about your calendar and never changes the planning by
// itself: adding or removing one gives a proposal with Akkoord. History, logged and past sessions, and what you locked
// yourself, are never touched.

import type { LeaveKind, LeavePeriod, TrekDetails } from '../../models/leave';
import { trekLightDaysBefore } from '../goals/trekTaper';
import { isNoGymDetails, noGymLine, onlyStrengthOff } from '../forge/exercises/noGymDetails';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { isGymStrengthTemplate } from '../planning/templateRoles';
import { lightWeekText } from '../../text/lightWeek';
import { addDays, daysBetween, formatWeekdayDateNL, formatWeekdayDayMonthNL } from '../../utils/dates';

export const LEAVE_KINDS: LeaveKind[] = ['no_training', 'no_gym', 'trek', 'free_days'];

export const LEAVE_KIND_LABEL: Record<LeaveKind, string> = {
  free_days: 'Vrije dagen',
  no_training: 'Vakantie zonder training',
  trek: 'Tocht met rugzak',
  no_gym: 'Zonder sportschool',
};

/** What a period is called: the name of a trek, else its kind. */
export function leaveName(period: LeavePeriod): string {
  return period.trek?.name ?? (onlyStrengthOff(period) ? lightWeekText.own.band : LEAVE_KIND_LABEL[period.kind]);
}

/** Short, for the band in the week and the list. */
export const LEAVE_KIND_SHORT: Record<LeaveKind, string> = {
  free_days: 'Vrije dag',
  no_training: 'Vakantie',
  trek: 'Tochtdag',
  no_gym: 'Zonder sportschool',
};

export const LEAVE_KIND_HINT: Record<LeaveKind, string> = {
  no_training: 'Geen training op deze dagen. Wat er stond, schuift naar een andere dag of vervalt.',
  trek: 'Een tocht van meerdere dagen met je rugzak. Elke dag is een wandeldag. De dag ervoor en erna blijft licht.',
  no_gym: 'Je bent weg en kunt lopen, maar er is geen sportschool. Lopen blijft, korter en rustiger. Kracht in de sportschool wordt een korte sessie met je eigen gewicht of vervalt.',
  free_days: 'Je hebt extra tijd. Er gaat niets uit je planning. Past er een lange wandeling, dan volgt een voorstel.',
};

const MAX_DAYS = 90;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isLeaveKind(v: unknown): v is LeaveKind {
  return v === 'free_days' || v === 'no_training' || v === 'trek' || v === 'no_gym';
}

/** A stored or imported record is used only when it is complete and sane. The caller drops anything else. */
export function isLeavePeriod(v: unknown): v is LeavePeriod {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.id === 'string' && p.id.length > 0 &&
    isLeaveKind(p.kind) &&
    typeof p.startDate === 'string' && DATE_RE.test(p.startDate) &&
    typeof p.endDate === 'string' && DATE_RE.test(p.endDate) &&
    p.endDate >= p.startDate &&
    (p.note === undefined || typeof p.note === 'string') &&
    (p.trek === undefined || isTrekDetails(p.trek)) &&
    (p.noGym === undefined || isNoGymDetails(p.noGym))
  );
}

/** The heights in metres that the weather service can be asked for. */
export const TREK_HEIGHT_RANGE: [number, number] = [200, 4800];
export function isTrekHeight(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= TREK_HEIGHT_RANGE[0] && v <= TREK_HEIGHT_RANGE[1];
}

/** `highestM` is not checked here: a damaged one is dropped by itself and the trek stays. */
export function isTrekDetails(v: unknown): v is TrekDetails {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const t = v as Record<string, unknown>;
  return (
    typeof t.name === 'string' && t.name.trim().length > 0 &&
    (t.terrain === 'flat_trail' || t.terrain === 'uneven_trail' || t.terrain === 'mountain' || t.terrain === 'snow') &&
    (t.packKg === undefined || (typeof t.packKg === 'number' && Number.isFinite(t.packKg) && t.packKg >= 0)) &&
    typeof t.tent === 'boolean' &&
    (t.importance === 'training' || t.importance === 'goal')
  );
}

export function sortPeriods(periods: LeavePeriod[]): LeavePeriod[] {
  return [...periods].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id));
}

export function dayCount(p: Pick<LeavePeriod, 'startDate' | 'endDate'>): number {
  return daysBetween(p.startDate, p.endDate) + 1;
}

function periodDates(p: Pick<LeavePeriod, 'startDate' | 'endDate'>): string[] {
  const n = Math.min(Math.max(dayCount(p), 0), MAX_DAYS * 2);
  return Array.from({ length: n }, (_, i) => addDays(p.startDate, i));
}

/** How far back a period that is already over may still be stored or made longer. */
export type LeaveBackfill = 'four_weeks' | 'two_weeks' | 'eight_weeks' | 'off';
export const LEAVE_BACKFILL_CHOICES: readonly LeaveBackfill[] = ['four_weeks', 'two_weeks', 'eight_weeks', 'off'];
const LEAVE_BACKFILL_ADVICE: LeaveBackfill = 'four_weeks';
const BACKFILL_WEEKS: Record<Exclude<LeaveBackfill, 'off'>, number> = { two_weeks: 2, four_weeks: 4, eight_weeks: 8 };

export function resolveLeaveBackfill(raw: unknown): LeaveBackfill {
  return LEAVE_BACKFILL_CHOICES.find((c) => c === raw) ?? LEAVE_BACKFILL_ADVICE;
}

/** The earliest first day of a period that is already over, or nothing when storing afterwards is off. */
export function earliestBackfillDay(today: string, backfill: LeaveBackfill = LEAVE_BACKFILL_ADVICE): string | undefined {
  return backfill === 'off' ? undefined : addDays(today, -7 * BACKFILL_WEEKS[backfill]);
}

/**
 * Returns the message to show, or nothing when the draft is fine. A period that still runs or is yet to come may
 * start on any day. One that is over may be stored from `earliestBackfillDay` on. An edited period may keep its own
 * first day (`keepStart`), also when that lies further back.
 */
export function validateLeaveDraft(
  draft: { kind?: LeaveKind; startDate?: string; endDate?: string },
  today: string,
  opts: { backfill?: LeaveBackfill; keepStart?: string } = {},
): string | undefined {
  if (!draft.kind) return 'Kies de soort periode.';
  if (!draft.startDate || !draft.endDate || !DATE_RE.test(draft.startDate) || !DATE_RE.test(draft.endDate)) return 'Kies een begin- en einddatum.';
  if (draft.endDate < draft.startDate) return 'De einddatum ligt voor de begindatum.';
  if (draft.endDate < today) {
    // Free days give time for what is still to come, so once past they mean nothing.
    if (draft.kind === 'free_days') return 'Vrije dagen die al voorbij zijn veranderen niets meer. Kies een einddatum vanaf vandaag, of leg het vast als vakantie.';
    const backfill = opts.backfill ?? LEAVE_BACKFILL_ADVICE;
    const earliest = earliestBackfillDay(today, backfill);
    if (!earliest) return 'Deze periode is al voorbij. Achteraf vastleggen staat uit in Instellingen, Mijn week, Rond een vakantie.';
    const kept = opts.keepStart !== undefined && draft.startDate >= opts.keepStart;
    if (draft.startDate < earliest && !kept) {
      const weeks = BACKFILL_WEEKS[backfill as Exclude<LeaveBackfill, 'off'>];
      return `Dit begint meer dan ${weeks} weken geleden. Achteraf vastleggen kan vanaf ${formatWeekdayDateNL(earliest)}.`;
    }
  }
  if (dayCount({ startDate: draft.startDate, endDate: draft.endDate }) > MAX_DAYS) return `Langer dan ${MAX_DAYS} dagen? Controleer de datums.`;
  return undefined;
}

/**
 * The sentence in the proposal about the past days that now count as away. Nothing moves, and a log stays a done
 * training. With `replaces` only when past days are added.
 */
export function pastLeaveLine(period: Pick<LeavePeriod, 'kind' | 'startDate' | 'endDate'>, today: string, replaces?: Pick<LeavePeriod, 'kind' | 'startDate' | 'endDate'>): string | undefined {
  if (period.startDate >= today || period.kind === 'free_days') return undefined;
  const pastEnd = (p: Pick<LeavePeriod, 'endDate'>) => (p.endDate < today ? p.endDate : addDays(today, -1));
  const end = pastEnd(period);
  if (replaces && replaces.kind === period.kind && replaces.startDate <= period.startDate && pastEnd(replaces) >= end) return undefined;
  const span = describePeriodDates({ startDate: period.startDate, endDate: end });
  const what = period.kind === 'no_gym' ? 'Kracht in de sportschool telt op die dagen als weg, niet als gemist.' : 'Wat daar stond telt als weg, niet als gemist.';
  return `Voorbij: ${span}. ${what} Daar verschuift niets, en een training die je toen deed blijft gedaan.`;
}

// 'off' has no training, 'trek' is a walking day, 'nogym' has runs but no gym, 'free' is extra time. Where periods
// overlap, the strictest wins.
type LeaveDayKind = 'off' | 'trek' | 'nogym' | 'free';
export interface LeaveDay {
  kind: LeaveDayKind;
  period: LeavePeriod;
}
const RANK: Record<LeaveDayKind, number> = { off: 4, trek: 3, nogym: 2, free: 1 };
const DAY_KIND: Record<LeaveKind, LeaveDayKind> = { no_training: 'off', trek: 'trek', no_gym: 'nogym', free_days: 'free' };

export function leaveDays(periods: LeavePeriod[] | undefined): Map<string, LeaveDay> {
  const map = new Map<string, LeaveDay>();
  for (const period of sortPeriods(periods ?? [])) {
    const kind = DAY_KIND[period.kind];
    for (const date of periodDates(period)) {
      const was = map.get(date);
      if (!was || RANK[kind] > RANK[was.kind]) map.set(date, { kind, period });
    }
  }
  return map;
}

/**
 * The days before a trek and the one day after it are light, unless that day is itself a holiday or a walking day.
 * A free day or a day without a gym stays light. Before a trek you want to be fresh for, there are more light days.
 */
// `distance` counts the days from the light day to the trek (before) or from the trek (after).
export interface LightDay { period: LeavePeriod; side: 'before' | 'after';
  distance: number }

export function lightDays(periods: LeavePeriod[] | undefined, days: Map<string, LeaveDay> = leaveDays(periods)): Map<string, LightDay> {
  const map = new Map<string, LightDay>();
  for (const period of periods ?? []) {
    if (period.kind !== 'trek') continue;
    const before = trekLightDaysBefore(dayCount(period), period.trek?.importance);
    const dates: [string, 'before' | 'after', number][] = [
      [addDays(period.endDate, 1), 'after', 1],
      ...Array.from({ length: before }, (_, i): [string, 'before' | 'after', number] => [addDays(period.startDate, -(i + 1)), 'before', i + 1]),
    ];
    for (const [date, side, distance] of dates) {
      const day = days.get(date);
      if (day && day.kind !== 'free' && day.kind !== 'nogym') continue;
      if (!map.has(date)) map.set(date, { period, side, distance });
    }
  }
  return map;
}

// How far the light day is from the trek, for example "Twee dagen voor je tocht".
const COUNT_WORD = ['', 'één', 'twee', 'drie', 'vier', 'vijf'];
function lightDayTitle(side: 'before' | 'after', distance: number): string {
  if (side === 'after') return 'Dag na je tocht';
  if (distance <= 1) return 'Dag voor je tocht';
  const word = COUNT_WORD[distance] ?? String(distance);
  return `${word.charAt(0).toUpperCase()}${word.slice(1)} dagen voor je tocht`;
}

/** Nothing else may be planned on this day, for example by the weekly planning when it adds a training. */
export function isLeaveBlockedDay(periods: LeavePeriod[] | undefined, date: string): boolean {
  const kind = leaveDays(periods).get(date)?.kind;
  return kind === 'off' || kind === 'trek';
}

/**
 * A day you said you are away, for the day as a whole: no calmer return and no question to repeat the week. Whether
 * a training on such a day counts as missed is `isAwayFor`. Free days are time you have, so they count as usual.
 */
export function isAwayDay(date: string, periods: LeavePeriod[] | undefined, days: Map<string, LeaveDay> = leaveDays(periods)): boolean {
  const kind = days.get(date)?.kind;
  return kind === 'off' || kind === 'trek' || kind === 'nogym';
}

/**
 * A holiday or a trek is a pause from the plan: nothing there counts as missed, nothing is caught up on it, and
 * what was still open before it falls away. A period without a gym is no pause, because you still run.
 */
export function isPauseDay(date: string, periods: LeavePeriod[] | undefined, days: Map<string, LeaveDay> = leaveDays(periods)): boolean {
  const kind = days.get(date)?.kind;
  return kind === 'off' || kind === 'trek';
}

/**
 * Whether a training on this day counts as away and never as missed. On a holiday or trek day that is everything,
 * without a gym only what needs the gym. This is the one test for every count. Without a known template, only a
 * holiday or trek day counts as away.
 */
export function isAwayFor(date: string, template: Pick<SessionTemplate, 'id' | 'type'> | undefined, periods: LeavePeriod[] | undefined, days: Map<string, LeaveDay> = leaveDays(periods)): boolean {
  const kind = days.get(date)?.kind;
  if (kind === 'off' || kind === 'trek') return true;
  return kind === 'nogym' && !!template && isGymStrengthTemplate(template);
}

/** The periods without the free days, in date order. */
export function awayPeriods(periods: LeavePeriod[] | undefined): LeavePeriod[] {
  return sortPeriods((periods ?? []).filter((p) => p.kind !== 'free_days'));
}

export type LeaveLabelKind = LeaveDayKind | 'light';
export interface LeaveLabel {
  kind: LeaveLabelKind;
  // For example "Vakantie".
  title: string;
  // What it means for the day.
  line: string;
  note?: string;
}

/**
 * `races` holds the race days. A race day never says "Dag voor je tocht". This is only the label: the planner
 * decides with `lightDays` which day stays light.
 */
export function leaveLabelOn(date: string, periods: LeavePeriod[] | undefined, opts: { races?: readonly string[] } = {}): LeaveLabel | undefined {
  const days = leaveDays(periods);
  const day = days.get(date);
  if (day) {
    const note = day.period.note?.trim() || day.period.trek?.name || undefined;
    if (day.kind === 'off') return { kind: 'off', title: 'Vakantie', line: 'Geen training', note };
    if (day.kind === 'trek') return { kind: 'trek', title: 'Tochtdag', line: 'Wandelen met je rugzak', note };
    if (day.kind === 'nogym') return { kind: 'nogym', title: leaveName(day.period), line: noGymLine(day.period), note };
    return { kind: 'free', title: 'Vrije dag', line: 'Extra tijd', note };
  }
  const light = lightDays(periods, days).get(date);
  if (light && !opts.races?.includes(date)) {
    return { kind: 'light', title: lightDayTitle(light.side, light.distance), line: 'Houd het licht', note: light.period.note?.trim() || light.period.trek?.name || undefined };
  }
  return undefined;
}

const MONTHS_SHORT = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const dayText = (iso: string, short = false) => (short ? formatWeekdayDayMonthNL(iso) : formatWeekdayDateNL(iso));

/**
 * For example "ma 4 mei t/m wo 6 mei", or "do 14 mei" for one day. `short` gives the month in three letters, for a
 * narrow line.
 */
export function describePeriodDates(p: Pick<LeavePeriod, 'startDate' | 'endDate'>, short = false): string {
  return p.startDate === p.endDate ? dayText(p.startDate, short) : `${dayText(p.startDate, short)} t/m ${dayText(p.endDate, short)}`;
}

/** For a short title: "10 nov", "10 tot 14 nov" or "28 okt tot 3 nov". */
export function describePeriodCompact(p: Pick<LeavePeriod, 'startDate' | 'endDate'>): string {
  const day = (iso: string) => Number(iso.slice(8, 10));
  const month = (iso: string) => MONTHS_SHORT[Number(iso.slice(5, 7)) - 1];
  if (p.startDate === p.endDate) return `${day(p.startDate)} ${month(p.startDate)}`;
  const sameMonth = p.startDate.slice(0, 7) === p.endDate.slice(0, 7);
  return `${day(p.startDate)}${sameMonth ? '' : ` ${month(p.startDate)}`} tot ${day(p.endDate)} ${month(p.endDate)}`;
}

export function describeDayCount(p: Pick<LeavePeriod, 'startDate' | 'endDate'>): string {
  const n = dayCount(p);
  return `${n} ${n === 1 ? 'dag' : 'dagen'}`;
}

/** The periods that touch a week, in date order. `weekStart` is its Monday. */
export function periodsInWeek(periods: LeavePeriod[] | undefined, weekStart: string): LeavePeriod[] {
  const end = addDays(weekStart, 6);
  return sortPeriods((periods ?? []).filter((p) => p.startDate <= end && p.endDate >= weekStart));
}

// A register of the days you made free yourself, for placing the strength block and for the repair of the week check.
// Without a gym does not count, because you still run then. The register is set at every refresh
// (`setPlanningRegisters`), so every caller sees the same days without an extra argument. `isLeaveBlockedDay` differs:
// it closes only holidays and treks, but for everything. The leave step may still propose a walk on a free day
// (2026-12-16-free-day-closed-for-trainings.md).
let blocked: Set<string> | null = null;
// The days the week check takes a training away from: a holiday, a trek, and for a heavy one the light days around it.
let watched: { all: Set<string>; heavy: Set<string> } | null = null;

export function setPlanLeave(periods: LeavePeriod[] | undefined): void {
  blocked = periods?.length ? new Set([...leaveDays(periods)].filter(([, d]) => d.kind !== 'nogym').map(([date]) => date)) : null;
  watched = periods?.length ? { all: new Set([...leaveDays(periods)].filter(([, d]) => d.kind === 'off' || d.kind === 'trek').map(([date]) => date)), heavy: new Set(lightDays(periods).keys()) } : null;
}

/** A training you put back on such a day yourself keeps your lock, or the planning would take it away again. */
export const needsYourLock = (date: string, heavy: boolean): boolean => !!watched && (watched.all.has(date) || (heavy && watched.heavy.has(date)));

/** The same as `trekWalkOn`, from the register. Moving another training never pushes such a walk away. */
export const isTrekWalk = (s: PlannedSession): boolean => s.leave?.role === 'placed' && !!watched?.all.has(s.scheduledDate);

/** A walk that a trek put on a day of that trek. It belongs to the trek and does not trade days. */
export const trekWalkOn = (s: PlannedSession, periods: LeavePeriod[] | undefined): boolean =>
  s.leave?.role === 'placed' && (periods ?? []).some((p) => p.kind === 'trek' && p.startDate <= s.scheduledDate && p.endDate >= s.scheduledDate);

export function isPlanLeaveDay(date: string): boolean {
  return !!blocked?.has(date);
}

/**
 * A free day you set yourself and that no holiday or trek overrules. It is closed for a new training, also for the
 * rest day of a calmer return.
 */
export function isOwnFreeDay(date: string, periods: LeavePeriod[] | undefined): boolean {
  return leaveDays(periods).get(date)?.kind === 'free';
}

/** Whether you put a training on this day yourself. A holiday then shows that training and not an empty day. */
export const ownTrainingOn = (date: string, sessions: readonly PlannedSession[]): boolean =>
  sessions.some((s) => s.scheduledDate === date && s.status !== 'skipped' && s.lock?.by === 'user');
