// ASCEND: periods you are free or away (production feedback: "het moet
// mogelijk zijn om een soort vakantie te plannen in de app, dat je dus kan
// plannen dat je vrije dagen hebt"). Three kinds, all deterministic:
//
// - free_days: extra days you have time. Nothing is taken out. The planner
//   may put a long walk on such a day when the week stays within the rules
//   (engine/leaveBlock.ts).
// - no_training: a holiday without training. No training is planned on these
//   days. What was planned there moves to another day of that week or is let
//   go, by the same week check as everything else (engine/weekValidator.ts,
//   rule LEAVE-OFF).
// - trek: a block of walking days with a backpack. Every day is a mountain
//   hike; the day before and the day after stay light (rule LEAVE-LIGHT).
// - no_gym: you are away and can run, but have no gym. Runs stay, shorter and
//   easier; a gym session becomes a short one with your own weight or goes
//   (engine/noGym.ts).
//
// A period is a fact about your calendar. It is stored on its own and never
// changes the planning by itself: adding or removing one produces a proposal
// with Akkoord (engine/leaveProposal.ts). History, logged and past sessions
// and what you locked yourself are never touched.
//
// Pure: no React, no IndexedDB.

import type { LeaveKind, LeavePeriod, TrekDetails } from '../models/leave';
import { trekLightDaysBefore } from './trekTaper';
import { isNoGymDetails, noGymLine } from './noGymDetails';
import type { SessionTemplate } from '../models/training';
import { isGymStrengthTemplate } from './templateRoles';
import { addDays, daysBetween, formatWeekdayDateNL, formatWeekdayDayMonthNL } from '../utils/dates';

export const LEAVE_KINDS: LeaveKind[] = ['no_training', 'no_gym', 'trek', 'free_days'];

export const LEAVE_KIND_LABEL: Record<LeaveKind, string> = {
  free_days: 'Vrije dagen',
  no_training: 'Vakantie zonder training',
  trek: 'Tocht met rugzak',
  no_gym: 'Zonder sportschool',
};

// Short, for the band in the week and the list.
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

// A stored or imported record is only used when it is complete and sane;
// anything else is dropped by the caller (storage/backupNormalize.ts counts it).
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

// A highest point that can be asked for (integrations/openMeteo.ts#MIN_ELEVATION_M to MAX_ELEVATION_M).
export const TREK_HEIGHT_RANGE: [number, number] = [200, 4800];
export function isTrekHeight(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= TREK_HEIGHT_RANGE[0] && v <= TREK_HEIGHT_RANGE[1];
}

// `highestM` is not checked here: a damaged one is dropped by itself, the tocht stays.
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

// Achteraf vastleggen of verlengen (I-124, docs/beslissingen/2026-11-23-terugkeer-na-pauze.md): een periode die al
// voorbij is mag, tot zo ver terug als de instelling Periode achteraf vastleggen zegt. Het advies is 4 weken.
export type LeaveBackfill = 'four_weeks' | 'two_weeks' | 'eight_weeks' | 'off';
export const LEAVE_BACKFILL_CHOICES: readonly LeaveBackfill[] = ['four_weeks', 'two_weeks', 'eight_weeks', 'off'];
export const LEAVE_BACKFILL_ADVICE: LeaveBackfill = 'four_weeks';
const BACKFILL_WEEKS: Record<Exclude<LeaveBackfill, 'off'>, number> = { two_weeks: 2, four_weeks: 4, eight_weeks: 8 };

export function resolveLeaveBackfill(raw: unknown): LeaveBackfill {
  return LEAVE_BACKFILL_CHOICES.find((c) => c === raw) ?? LEAVE_BACKFILL_ADVICE;
}

// De vroegste eerste dag van een periode die al voorbij is, of niets als achteraf vastleggen uit staat.
export function earliestBackfillDay(today: string, backfill: LeaveBackfill = LEAVE_BACKFILL_ADVICE): string | undefined {
  return backfill === 'off' ? undefined : addDays(today, -7 * BACKFILL_WEEKS[backfill]);
}

// What you may fill in. Returns the message to show, or nothing when fine. A period that still runs or is still to
// come may start any day (as always). One that is over may be stored afterwards, from `earliestBackfillDay` on; an
// edited period may keep its own first day (`keepStart`), also when that lies further back.
export function validateLeaveDraft(
  draft: { kind?: LeaveKind; startDate?: string; endDate?: string },
  today: string,
  opts: { backfill?: LeaveBackfill; keepStart?: string } = {},
): string | undefined {
  if (!draft.kind) return 'Kies de soort periode.';
  if (!draft.startDate || !draft.endDate || !DATE_RE.test(draft.startDate) || !DATE_RE.test(draft.endDate)) return 'Kies een begin- en einddatum.';
  if (draft.endDate < draft.startDate) return 'De einddatum ligt voor de begindatum.';
  if (draft.endDate < today) {
    // Vrije dagen geven tijd voor wat nog komt; voorbij hebben ze geen betekenis.
    if (draft.kind === 'free_days') return 'Vrije dagen die al voorbij zijn veranderen niets meer. Kies een einddatum vanaf vandaag, of leg het vast als vakantie.';
    const backfill = opts.backfill ?? LEAVE_BACKFILL_ADVICE;
    const earliest = earliestBackfillDay(today, backfill);
    if (!earliest) return 'Deze periode is al voorbij. Achteraf vastleggen staat uit in Instellingen, Planning, Rond een vakantie.';
    const kept = opts.keepStart !== undefined && draft.startDate >= opts.keepStart;
    if (draft.startDate < earliest && !kept) {
      const weeks = BACKFILL_WEEKS[backfill as Exclude<LeaveBackfill, 'off'>];
      return `Dit begint meer dan ${weeks} weken geleden. Achteraf vastleggen kan vanaf ${formatWeekdayDateNL(earliest)}.`;
    }
  }
  if (dayCount({ startDate: draft.startDate, endDate: draft.endDate }) > MAX_DAYS) return `Langer dan ${MAX_DAYS} dagen? Controleer de datums.`;
  return undefined;
}

// Voor een periode die (deels) voorbij is: welke voorbije dagen nu als weg tellen. Er verschuift niets en een log
// blijft een gedane training (engine/leaveProposal.ts zet deze zin in het voorstel). Niets als er niets voorbij is.
// Bij bijwerken (`replaces`) alleen als er voorbije dagen bijkomen.
export function pastLeaveLine(period: Pick<LeavePeriod, 'kind' | 'startDate' | 'endDate'>, today: string, replaces?: Pick<LeavePeriod, 'kind' | 'startDate' | 'endDate'>): string | undefined {
  if (period.startDate >= today || period.kind === 'free_days') return undefined;
  const pastEnd = (p: Pick<LeavePeriod, 'endDate'>) => (p.endDate < today ? p.endDate : addDays(today, -1));
  const end = pastEnd(period);
  if (replaces && replaces.kind === period.kind && replaces.startDate <= period.startDate && pastEnd(replaces) >= end) return undefined;
  const span = describePeriodDates({ startDate: period.startDate, endDate: end });
  const what = period.kind === 'no_gym' ? 'Kracht in de sportschool telt op die dagen als weg, niet als gemist.' : 'Wat daar stond telt als weg, niet als gemist.';
  return `Voorbij: ${span}. ${what} Daar verschuift niets, en een training die je toen deed blijft gedaan.`;
}

// --- which day is what ----------------------------------------------------------
// 'off': no training. 'trek': a walking day. 'nogym': runs, no gym. 'free': extra
// time. Where periods overlap the strictest wins: a holiday without training
// beats a trek, a trek beats a period without a gym, and that beats free days.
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

// The days before and the day after a trek: light, unless that day is itself
// a holiday or a walking day (a free day or a day without a gym stays light). Before a tocht you want to be fresh for there
// are more light days (engine/trekTaper.ts); the day after is always one.
export interface LightDay { period: LeavePeriod; side: 'before' | 'after'; // Days from the light day to the tocht (before) or from the tocht (after).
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

// "De dag voor je tocht", "twee dagen voor je tocht": how far the light day is from the tocht.
const COUNT_WORD = ['', 'één', 'twee', 'drie', 'vier', 'vijf'];
function lightDayTitle(side: 'before' | 'after', distance: number): string {
  if (side === 'after') return 'Dag na je tocht';
  if (distance <= 1) return 'Dag voor je tocht';
  const word = COUNT_WORD[distance] ?? String(distance);
  return `${word.charAt(0).toUpperCase()}${word.slice(1)} dagen voor je tocht`;
}

// Nothing else may be planned on this day (a holiday or a walking day), e.g.
// by the weekly planning when it adds a training.
export function isLeaveBlockedDay(periods: LeavePeriod[] | undefined, date: string): boolean {
  const kind = leaveDays(periods).get(date)?.kind;
  return kind === 'off' || kind === 'trek';
}

// A day you said you are away (a holiday, a tocht, away without a gym). For the day as a whole: no rustiger instap
// voorstel, no "Deze week nog een keer?" (engine/reentry.ts, engine/repeatWeek.ts). Whether a training on such a day
// counts as missed is isAwayFor: away without a gym only lets go of what needs the gym. Free days are time you have,
// not time away: they count as usual.
export function isAwayDay(date: string, periods: LeavePeriod[] | undefined, days: Map<string, LeaveDay> = leaveDays(periods)): boolean {
  const kind = days.get(date)?.kind;
  return kind === 'off' || kind === 'trek' || kind === 'nogym';
}

// A holiday or a tocht: a pause from the plan. Nothing there counts as missed, nothing is caught up on it, and what
// was still open before it falls away (engine/missedTraining.ts#pauseSince). Away without a gym is no pause: you run.
export function isPauseDay(date: string, periods: LeavePeriod[] | undefined, days: Map<string, LeaveDay> = leaveDays(periods)): boolean {
  const kind = days.get(date)?.kind;
  return kind === 'off' || kind === 'trek';
}

// Een training op deze dag telt als weg, nooit als gemist (docs/beslissingen/2026-11-15-week-telling-zonder-sportschool.md):
// op een vakantie- of tochtdag alles; zonder sportschool alleen wat de sportschool nodig heeft
// (engine/templateRoles.ts#isGymStrengthTemplate). Een loop, wandeling of Eigen gewicht in die periode telt gewoon.
// De ene toets voor Week (de stand), de tellingen (engine/weekLogs.ts#leftOutOfCount), de weekterugblik, Niet gedaan?
// en het inhaaladvies. Zonder sjabloon (onbekend) telt alleen een vakantie- of tochtdag als weg.
export function isAwayFor(date: string, template: Pick<SessionTemplate, 'id' | 'type'> | undefined, periods: LeavePeriod[] | undefined, days: Map<string, LeaveDay> = leaveDays(periods)): boolean {
  const kind = days.get(date)?.kind;
  if (kind === 'off' || kind === 'trek') return true;
  return kind === 'nogym' && !!template && isGymStrengthTemplate(template);
}

// The away periods (no free days), in date order.
export function awayPeriods(periods: LeavePeriod[] | undefined): LeavePeriod[] {
  return sortPeriods((periods ?? []).filter((p) => p.kind !== 'free_days'));
}

// --- how it reads -----------------------------------------------------------------
export type LeaveLabelKind = LeaveDayKind | 'light';
export interface LeaveLabel {
  kind: LeaveLabelKind;
  title: string; // "Vakantie"
  line: string; // what it means for the day
  note?: string;
}

// `races`: de racedagen (engine/raceWindow.ts#raceDatesOf). Een racedag is nooit een lichte dag bij een tocht: hij
// zegt geen "Dag voor je tocht" (ontwerp Doel afsluiten, stap 0). Alleen het label; welke dag licht blijft, beslist
// de planner met `lightDays` en verandert hier niet.
export function leaveLabelOn(date: string, periods: LeavePeriod[] | undefined, opts: { races?: readonly string[] } = {}): LeaveLabel | undefined {
  const days = leaveDays(periods);
  const day = days.get(date);
  if (day) {
    const note = day.period.note?.trim() || day.period.trek?.name || undefined;
    if (day.kind === 'off') return { kind: 'off', title: 'Vakantie', line: 'Geen training', note };
    if (day.kind === 'trek') return { kind: 'trek', title: 'Tochtdag', line: 'Wandelen met je rugzak', note };
    if (day.kind === 'nogym') return { kind: 'nogym', title: 'Zonder sportschool', line: noGymLine(day.period), note };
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

// "ma 4 mei t/m wo 6 mei" or, for one day, "do 14 mei". `short`: "ma 4 mei" with
// the month in three letters, for a narrow line.
export function describePeriodDates(p: Pick<LeavePeriod, 'startDate' | 'endDate'>, short = false): string {
  return p.startDate === p.endDate ? dayText(p.startDate, short) : `${dayText(p.startDate, short)} t/m ${dayText(p.endDate, short)}`;
}

// Voor een korte titel: "10 nov", "10 tot 14 nov" of "28 okt tot 3 nov".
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

// The periods that touch a week (Monday as `weekStart`), in date order.
export function periodsInWeek(periods: LeavePeriod[] | undefined, weekStart: string): LeavePeriod[] {
  const end = addDays(weekStart, 6);
  return sortPeriods((periods ?? []).filter((p) => p.startDate <= end && p.endDate >= weekStart));
}

// ASCEND: vrije dagen en vakanties die je zelf instelde (AppSettings.leavePeriods) als register voor de
// plaatsing van het krachtblok en de reparatie van de weekcontrole (I-463). Een vrije dag, een vakantie en een
// tochtdag krijgen daar geen training erbij of heen. Zonder sportschool telt niet mee: dan loop je gewoon.
// Het register wordt bij elke verversing gezet (state/planningSync.ts#setPlanningRegisters), zoals het weekendblok,
// zodat de plaatsing zonder extra argument in elke aanroeper dezelfde dagen ziet.
//
// Puur: geen React, geen IndexedDB.
// Let op het verschil met isLeaveBlockedDay: die sluit alleen vakantie en tocht voor alles, ook voor wat de leave-stap zelf
// plaatst. Dit register sluit ook je vrije dagen, maar alleen voor de plaatsing van het krachtblok en de reparatie
// (besluit 2026-12-16-vrije-dag-is-dicht-voor-trainingen.md); de leave-stap mag er een wandeling voorstellen.
let blocked: Set<string> | null = null;

export function setPlanLeave(periods: LeavePeriod[] | undefined): void {
  blocked = periods?.length ? new Set([...leaveDays(periods)].filter(([, d]) => d.kind !== 'nogym').map(([date]) => date)) : null;
}

// Mag er op deze dag niets nieuws geplaatst worden omdat je hem zelf vrij maakte?
export function isPlanLeaveDay(date: string): boolean {
  return !!blocked?.has(date);
}

// Een vrije dag die je zelf instelde (soort free_days, niet overstemd door een vakantie of tocht): dicht voor een
// nieuwe training, ook voor de rustdag van een Rustiger instap (I-463).
export function isOwnFreeDay(date: string, periods: LeavePeriod[] | undefined): boolean {
  return leaveDays(periods).get(date)?.kind === 'free';
}
