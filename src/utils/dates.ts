import { PHASE_TAPER, WAVE_LENGTH, phaseWaveLength, type HeldWeekDays, type Program, type ResolvedProgramPosition } from '../models/program';
import type { Weekday } from '../models/goalEngineConfig';
import { formatClock } from './clock';
import { coreText } from '../text/core';

export function toISODate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

/**
 * The local date of a stored moment. A moment is stored as UTC, so its first ten characters give the UTC date: just
 * after midnight in the Netherlands that is still yesterday. A plain date is returned as it is.
 */
export function localDateOf(moment: string): string {
  if (!moment.includes('T')) return moment.slice(0, 10);
  const d = new Date(moment);
  return Number.isNaN(d.getTime()) ? moment.slice(0, 10) : toISODate(d);
}

/** Local time as HH:MM. */
export function localTimeOf(moment: string): string {
  const d = new Date(moment);
  if (Number.isNaN(d.getTime())) return moment.slice(11, 16);
  return formatClock(d);
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// The planner asks for the same few hundred dates hundreds of thousands of times at the start, so these functions
// remember their result per input. A cache starts again when it is full.
const DATE_CACHE_LIMIT = 20000;

// Per date a small table from shift to result.
const addDaysCache = new Map<string, Map<number, string>>();
let addDaysCount = 0;
export function addDays(iso: string, days: number): string {
  let byDays = addDaysCache.get(iso);
  const known = byDays?.get(days);
  if (known !== undefined) return known;
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  const result = toISODate(d);
  if (addDaysCount >= DATE_CACHE_LIMIT) {
    addDaysCache.clear();
    addDaysCount = 0;
    byDays = undefined;
  }
  if (!byDays) {
    byDays = new Map();
    addDaysCache.set(iso, byDays);
  }
  byDays.set(days, result);
  addDaysCount++;
  return result;
}

// Monday is 1, Sunday is 7.
const weekdayCache = new Map<string, number>();
export function isoWeekday(iso: string): number {
  const known = weekdayCache.get(iso);
  if (known !== undefined) return known;
  // 0 is Sunday.
  const jsDay = parseISODate(iso).getDay();
  const result = jsDay === 0 ? 7 : jsDay;
  if (weekdayCache.size >= DATE_CACHE_LIMIT) weekdayCache.clear();
  weekdayCache.set(iso, result);
  return result;
}

const WEEKDAY_ORDER: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** The one mapping from a date to a Weekday of the availability. */
export function weekdayOf(iso: string): Weekday {
  return WEEKDAY_ORDER[isoWeekday(iso) - 1];
}

export function mondayOfWeek(iso: string): string {
  const weekday = isoWeekday(iso);
  return addDays(iso, -(weekday - 1));
}

export function weekDates(mondayIso: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(mondayIso, i));
}

// Days since 1970 in UTC. Without a time zone, so the cache stays right when the clock changes or you travel with the
// app open. An invalid date gives NaN.
const dayNumberCache = new Map<string, number>();
function dayNumberOf(iso: string): number {
  const known = dayNumberCache.get(iso);
  if (known !== undefined) return known;
  const [y, m, d] = iso.split('-').map(Number);
  const day = Date.UTC(y, m - 1, d) / (1000 * 60 * 60 * 24);
  if (dayNumberCache.size >= DATE_CACHE_LIMIT) dayNumberCache.clear();
  dayNumberCache.set(iso, day);
  return day;
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round(dayNumberOf(toIso) - dayNumberOf(fromIso));
}

// The names below end in NL and follow the language of the app: they are its one way to write a date.

export function weekdayShortNL(iso: string): string {
  return coreText.weekdaysShort[isoWeekday(iso) - 1];
}

/** "za", for inside a sentence. English keeps its capital there: "Sat". */
export function weekdayInTextNL(iso: string): string {
  return coreText.weekdaysInText[isoWeekday(iso) - 1];
}

export function weekdayLongNL(iso: string): string {
  return coreText.weekdaysLong[isoWeekday(iso) - 1];
}

/** "3 oktober", or "11 april 2027" for another year, so a goal date never reads as one of this year. */
export function formatDateNL(iso: string): string {
  const d = parseISODate(iso);
  const sameYear = d.getFullYear() === parseISODate(todayISO()).getFullYear();
  return `${d.getDate()} ${coreText.months[d.getMonth()]}${sameYear ? '' : ` ${d.getFullYear()}`}`;
}

/** "24 okt", with the year only when it differs from the year of `today`. */
export function formatShortDateNL(iso: string, today: string = todayISO()): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${coreText.monthsShort[m - 1]}${String(y) === today.slice(0, 4) ? '' : ` ${y}`}`;
}

/** "24 okt", never with a year: for a text that must be the same every year, such as a fingerprint or an axis. */
export function formatDayMonthNL(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${coreText.monthsShort[Number(iso.slice(5, 7)) - 1]}`;
}

/** "za 24 okt", never with a year. */
export function formatWeekdayDayMonthNL(iso: string): string {
  return `${weekdayInTextNL(iso)} ${formatDayMonthNL(iso)}`;
}

/** "za 24 oktober", with the year when it is not this year. */
export function formatWeekdayDateNL(iso: string): string {
  return `${weekdayInTextNL(iso)} ${formatDateNL(iso)}`;
}

/** The Monday of this week, or the day the program begins when that is still to come. */
export const firstMondayFor = (program: { startDate: string } | null | undefined, today: string): string => {
  const monday = mondayOfWeek(today);
  return program && program.startDate > monday ? program.startDate : monday;
};

/** "maandag 4 januari", without the year: only for a day that is never far away. */
export function longDayNL(iso: string): string {
  return `${weekdayLongNL(iso)} ${parseISODate(iso).getDate()} ${coreText.months[parseISODate(iso).getMonth()]}`;
}

/** "vandaag", or the day and the date. */
export function dayOrTodayNL(iso: string): string {
  return iso === todayISO() ? 'vandaag' : `${weekdayLongNL(iso)} ${formatDateNL(iso)}`;
}

export function formatShortDayNL(iso: string): string {
  const d = parseISODate(iso);
  const sameYear = d.getFullYear() === parseISODate(todayISO()).getFullYear();
  return `${weekdayInTextNL(iso)} ${d.getDate()} ${coreText.monthsShort[d.getMonth()]}${sameYear ? '' : ` ${d.getFullYear()}`}`;
}

export function formatMonthNL(iso: string): string {
  const d = parseISODate(iso);
  return `${coreText.months[d.getMonth()]} ${d.getFullYear()}`;
}

/** The first and last date of the month of `anchor`. */
export function monthBounds(anchor: string): { start: string; end: string } {
  const d = parseISODate(anchor);
  const start = toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
  const end = toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  return { start, end };
}

/** Moves whole months and lands on the 1st, so the day of `anchor` cannot skip a short month. */
export function shiftMonthAnchor(anchor: string, delta: number): string {
  const d = parseISODate(anchor);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + delta, 1));
}

// A repeated week carries the load of the week before. Only a week between the first and the last of a wave can
// repeat, never in the taper, and one repeat counts per wave. The later weeks of that wave run one step behind; the
// rest week and later waves stay on the calendar, so the goal date does not move.
function repeatShift(repeated: string[] | undefined, monday: string, weekInPhase: number, phaseId: string, length = WAVE_LENGTH): { shift: 0 | 1; repeated: boolean } {
  const none = { shift: 0 as const, repeated: false };
  if (!repeated?.length || phaseId === PHASE_TAPER) return none;
  const wave = ((weekInPhase - 1) % length) + 1;
  if (wave < 2 || wave > length - 1) return none;
  for (let k = 2; k <= wave; k++) {
    if (repeated.includes(addDays(monday, -7 * (wave - k)))) return { shift: 1, repeated: k === wave && repeated.includes(monday) };
  }
  return none;
}

function heldOn(program: Program, monday: string, dateIso: string): HeldWeekDays | undefined {
  let found: HeldWeekDays | undefined;
  for (const h of program.heldWeekDays ?? []) {
    if (h.week === monday && dateIso < h.until && (!found || h.until < found.until)) found = h;
  }
  return found;
}

function toggled(list: string[] | undefined, monday: string, on: boolean): string[] {
  const others = (list ?? []).filter((w) => w !== monday);
  return on ? [...others, monday] : others;
}

/** Phase and week of a date, from `startDate` and the week counts. Weeks are not stored, so this is the only source. */
export function resolveProgramWeek(program: Program, dateIso: string): ResolvedProgramPosition | null {
  const startMonday = mondayOfWeek(program.startDate);
  const targetMonday = mondayOfWeek(dateIso);
  const weekDiff = Math.floor(daysBetween(startMonday, targetMonday) / 7);
  const totalWeeksInProgram = program.phases.reduce((sum, p) => sum + p.weekCount, 0);

  if (weekDiff < 0 || weekDiff >= totalWeeksInProgram) return null;

  let remaining = weekDiff;
  for (let i = 0; i < program.phases.length; i++) {
    const phase = program.phases[i];
    if (remaining < phase.weekCount) {
      // After a change in the middle of this week the days before it keep how the week stood then.
      const held = heldOn(program, targetMonday, dateIso);
      const repeatedList = held ? toggled(program.repeatedWeeks, targetMonday, !!held.repeated) : program.repeatedWeeks;
      const restSkipped = held ? !!held.restSkipped : !!program.skippedRestWeeks?.includes(targetMonday);
      const repeat = repeatShift(repeatedList, targetMonday, remaining + 1, phase.id, phaseWaveLength(phase));
      return {
        phase,
        phaseIndex: i,
        weekInPhase: remaining + 1,
        weekInProgram: weekDiff + 1,
        totalWeeksInProgram,
        ...(restSkipped ? { restSkipped: true as const } : {}),
        ...(repeat.shift ? { loadShift: 1 as const } : {}),
        ...(repeat.repeated ? { repeated: true as const } : {}),
      };
    }
    remaining -= phase.weekCount;
  }
  return null;
}

/** "6 uur 25 min", "45 min", "0 min". */
export function formatHoursMinutesNL(totalMinutes: number): string {
  const m = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(m / 60);
  if (h === 0) return coreText.minutes(m);
  return m % 60 === 0 ? coreText.hours(h) : coreText.hoursMinutes(h, m % 60);
}
