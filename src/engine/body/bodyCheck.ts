// The card "Hoe voelt je lijf?" is a question and never a change of the planning. All thresholds here are derived
// from research notes and the existing model, not measured on real data.

import type { InjuryKind, InjuryNote, InjurySeverity } from '../../models/injury';
import { MAX_WEEK_CHECKS, type MorningCheckIn, type TroubleSeverity, type WeeklyHealthCheck } from '../../models/checkIn';
import type { Stretch, SessionLog } from '../../models/training';
import type { LeavePeriod } from '../../models/leave';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { isOpenOn, isSoreness } from './injuryKind';
import { FATIGUE_THRESHOLDS, POLES_DESCENT_FACTOR } from './legFatigue';
import { significantPain } from './pain';
import { complaintPart } from './painComplaint';
import { checkInFor } from './wellbeing';
import { bodyText } from '../../text/body';
import { logSport } from '../history/sports';
import type { BodyCheckMode } from './bodyCheckSettings';
import { careForSpot, spotById, spotForComplaint, spotsForInjury, stretchesForSpot, stretchMinutes } from './bodyMap';
import type { BodySpot } from '../../data/bodySpots';


// A heavy week: the highest leg index of the week reaches the limit of "Wat vermoeid" and lies at least a quarter
// above the median of the four weeks before. A normal build week then does not ask every week.
export const HEAVY_LEG_INDEX = FATIGUE_THRESHOLDS.hard.fresh;
const HEAVY_VERSUS_MEDIAN = 1.25;
// Metres down in 7 days for level 1, 2 and 3. A descent that gives muscle soreness in studies is about 900 m.
export const DESCENT_LEVELS = [800, 1200, 1800] as const;
// Metres up in 7 days.
const CLIMB_LEVELS = [1200, 2000, 3000] as const;
// Kilograms times hours with a backpack in 7 days.
const PACK_LEVELS = [25, 45, 70] as const;
// Kilometres of running in 7 days against the average of the 4 weeks before.
const RUN_MIN_KM = 15;
const RUN_RATIO_LEVELS = [1.3, 1.6, 2] as const;
// From this weight a backpack counts for the knees when descending.
const PACK_ON_KNEES_KG = 5;
// Muscle soreness peaks 48 to 72 hours after descending, so the card comes two days after a trek or race.
export const AFTER_EVENT_FROM_DAYS = 2;
const AFTER_EVENT_UNTIL_DAYS = 6;
const TREK_MIN_MINUTES = 240;

type LoadGroupId = 'bovenbenen' | 'knieen' | 'kuiten' | 'schouders';

interface LoadGroup {
  id: LoadGroupId;
  label: string;
  spotIds: string[];
  // The spot the sheet opens on, the right one of a pair.
  openSpotId: string;
}

const LOAD_GROUPS: LoadGroup[] = [
  { id: 'bovenbenen', label: 'Bovenbenen', spotIds: ['dij-r', 'dij-l'], openSpotId: 'dij-r' },
  { id: 'knieen', label: 'Knieën', spotIds: ['knie-r', 'knie-l'], openSpotId: 'knie-r' },
  { id: 'kuiten', label: 'Kuiten', spotIds: ['kuit-r', 'kuit-l'], openSpotId: 'kuit-r' },
  { id: 'schouders', label: 'Schouders', spotIds: ['schouder-r', 'schouder-l', 'bovenrug'], openSpotId: 'schouder-r' },
];

export interface HotSpot {
  group: LoadGroup;
  level: 1 | 2 | 3;
  // One fact from the logs, in plain words.
  fact: string;
}

export interface WeekLoad {
  descentM: number;
  climbM: number;
  packHours: number;
  // The average weight of the backpack over those hours, in whole kilograms.
  packKg: number;
  runKm: number;
}

function levelOf(value: number, levels: readonly [number, number, number]): 0 | 1 | 2 | 3 {
  if (value >= levels[2]) return 3;
  if (value >= levels[1]) return 2;
  if (value >= levels[0]) return 1;
  return 0;
}

const isRun = (l: SessionLog): boolean => logSport(l) === 'running';

/** What was done in the 7 days up to and including `today`. */
export function weekLoad(logs: SessionLog[], today: string): WeekLoad {
  const since = addDays(today, -6);
  let descentM = 0;
  let climbM = 0;
  let packKgHours = 0;
  let packHours = 0;
  let runKm = 0;
  for (const l of logs) {
    if (l.completedDate < since || l.completedDate > today) continue;
    const o = l.outdoorData;
    if (o) {
      descentM += (o.elevationLossM ?? 0) * (o.poles ? POLES_DESCENT_FACTOR : 1);
      climbM += o.elevationGainM ?? 0;
      if ((o.backpackWeightKg ?? 0) > 0) {
        const h = l.durationMinutes / 60;
        packHours += h;
        packKgHours += h * (o.backpackWeightKg ?? 0);
      }
    }
    if (isRun(l)) runKm += o?.distanceKm ?? l.cardioData?.distanceKm ?? 0;
  }
  return { descentM, climbM, packHours, packKg: packHours > 0 ? Math.round(packKgHours / packHours) : 0, runKm };
}

function weeklyRunKm(logs: SessionLog[], today: string, weeksBack: number): number {
  return weekLoad(logs, addDays(today, -7 * weeksBack)).runKm;
}

const hoursText = (h: number): string => `${formatNumberNL(h, 1)} uur`;
const metersText = (m: number): string => `${formatNumberNL(Math.round(m / 10) * 10, 0)} m`;

/** The spots that worked hardest this week, at most three, with one fact each. */
export function weekHotSpots(logs: SessionLog[], today: string): HotSpot[] {
  const load = weekLoad(logs, today);
  const descent = levelOf(load.descentM, DESCENT_LEVELS);
  const climb = levelOf(load.climbM, CLIMB_LEVELS);
  const pack = levelOf(load.packKg * load.packHours, PACK_LEVELS);
  const before = [1, 2, 3, 4].map((w) => weeklyRunKm(logs, today, w));
  const avg = before.reduce((a, b) => a + b, 0) / before.length;
  const ratio = avg > 0 ? load.runKm / avg : load.runKm >= RUN_MIN_KM ? RUN_RATIO_LEVELS[0] : 0;
  const run = load.runKm >= RUN_MIN_KM ? levelOf(ratio, RUN_RATIO_LEVELS) : 0;

  const hot: HotSpot[] = [];
  const add = (id: LoadGroupId, level: 0 | 1 | 2 | 3, fact: string) => {
    if (level === 0) return;
    const group = LOAD_GROUPS.find((g) => g.id === id)!;
    const existing = hot.find((h) => h.group.id === id);
    if (existing) {
      if (level > existing.level) {
        existing.level = level;
        existing.fact = fact;
      }
      return;
    }
    hot.push({ group, level, fact });
  };

  add('bovenbenen', descent, `${metersText(load.descentM)} omlaag`);
  // Without a backpack descending counts one level less for the knees.
  const kneeLevel = load.packKg >= PACK_ON_KNEES_KG ? descent : (Math.max(descent - 1, 0) as 0 | 1 | 2 | 3);
  add('knieen', kneeLevel, load.packKg >= PACK_ON_KNEES_KG ? `dalen met ${load.packKg} kg rugzak` : `${metersText(load.descentM)} omlaag`);
  add('kuiten', climb, `${metersText(load.climbM)} omhoog`);
  add('kuiten', run, `${formatNumberNL(load.runKm, 0)} km hardlopen`);
  add('schouders', pack, `${hoursText(load.packHours)} met ${load.packKg} kg`);

  const order = LOAD_GROUPS.map((g) => g.id);
  return hot.sort((a, b) => b.level - a.level || order.indexOf(a.group.id) - order.indexOf(b.group.id)).slice(0, 3);
}

type BodyCheckReasonKind = 'pijn' | 'zwaar' | 'tocht' | 'wedstrijd';

export interface BodyCheckReason {
  kind: BodyCheckReasonKind;
  // The one sentence above the figure.
  line: string;
}

export interface BodyCheckEvent {
  date: string;
  kind: 'tocht' | 'wedstrijd';
}

/** Treks (a trek period, or a mountain hike of at least four hours) and races. */
export function bodyCheckEvents(input: { leavePeriods?: LeavePeriod[]; logs: SessionLog[] }): BodyCheckEvent[] {
  const events: BodyCheckEvent[] = [];
  for (const p of input.leavePeriods ?? []) if (p.kind === 'trek') events.push({ date: p.endDate, kind: 'tocht' });
  for (const l of input.logs) {
    if (l.templateId === 'tpl_race') events.push({ date: l.completedDate, kind: 'wedstrijd' });
    else if ((l.type === 'adventure' || l.templateId === 'tpl_mountain_hike') && l.durationMinutes >= TREK_MIN_MINUTES) events.push({ date: l.completedDate, kind: 'tocht' });
  }
  return events;
}

// Compares the highest leg index of this week with the median of the weekly maxima of the four weeks before.
function heavyWeek(legIndexOn: (date: string) => number, today: string): boolean {
  const maxOf = (end: string): number => Math.max(...Array.from({ length: 7 }, (_, i) => legIndexOn(addDays(end, -i))));
  const now = maxOf(today);
  if (now < HEAVY_LEG_INDEX) return false;
  const prior = [1, 2, 3, 4].map((w) => maxOf(addDays(today, -7 * w))).sort((a, b) => a - b);
  const median = (prior[1] + prior[2]) / 2;
  return now >= median * HEAVY_VERSUS_MEDIAN;
}

/** The two facts that matter most. */
export function heavyWeekLine(load: WeekLoad): string {
  const parts: string[] = [];
  if (load.descentM >= DESCENT_LEVELS[0]) parts.push(`${metersText(load.descentM)} omlaag`);
  if (load.packHours > 0 && load.packKg * load.packHours >= PACK_LEVELS[0]) parts.push(`${hoursText(load.packHours)} met ${load.packKg} kg rugzak`);
  if (parts.length < 2 && load.climbM >= CLIMB_LEVELS[0]) parts.push(`${metersText(load.climbM)} omhoog`);
  if (parts.length < 2 && load.runKm >= RUN_MIN_KM) parts.push(`${formatNumberNL(load.runKm, 0)} km hardlopen`);
  return parts.length > 0 ? `Een zware week: ${parts.slice(0, 2).join(', ')}.` : 'Een zware week voor je benen.';
}

export interface BodyCheckInput {
  today: string;
  logs: SessionLog[];
  notes: InjuryNote[];
  // The leg index on a day, passed in so that this module stays pure and each day is calculated once.
  legIndexOn: (date: string) => number;
  events: BodyCheckEvent[];
  checkIns?: MorningCheckIn[];
}

// A part you scored this morning is stated and no longer asked. The score has no side and no time, so it only answers
// when all the pain of this week is from before today, on that part and on one side. Pain never goes away silently.
function painScored(open: InjuryNote[], logs: SessionLog[], today: string, scored: MorningCheckIn['spot']): string | undefined {
  if (!scored) return undefined;
  const part = complaintPart(scored.area).toLowerCase();
  const pains = [
    ...open.map((n) => ({ date: n.date, part: n.bodyPart, side: n.side ?? / (links|rechts)$/.exec(n.bodyPart)?.[1] })),
    ...logs.flatMap((l) => significantPain(l).map((p) => ({ date: l.completedDate, part: complaintPart(p.area), side: p.side }))),
  ];
  const sides = new Set(pains.map((p) => p.side).filter(Boolean));
  const answered = sides.size < 2 && pains.every((p) => p.date < today && p.part.toLowerCase().startsWith(part));
  return answered ? bodyText.painScored(part, scored.score) : undefined;
}

/** In the order in which they count: pain, heavy week, trek, race. Empty means no reason. */
export function bodyCheckReasons(input: BodyCheckInput): BodyCheckReason[] {
  const { today, logs, notes, events } = input;
  const reasons: BodyCheckReason[] = [];

  const open = notes.filter((n) => isOpenOn(n, today) && !isSoreness(n)).sort((a, b) => (a.date < b.date ? 1 : -1));
  const since = addDays(today, -6);
  const recent = logs.filter((l) => l.completedDate >= since && l.completedDate <= today && significantPain(l).length > 0);
  if (open.length > 0 || recent.length > 0) {
    const asking = open[0] ? `Je meldde pijn aan je ${open[0].bodyPart.toLowerCase()}. Hoe is het nu?` : 'Een training gaf deze week pijn. Hoe voelt het nu?';
    reasons.push({ kind: 'pijn', line: painScored(open, recent, today, checkInFor(today, input.checkIns)?.spot) ?? asking });
  }

  const hot = weekHotSpots(logs, today);
  if (hot.some((h) => h.level === 3) || heavyWeek(input.legIndexOn, today)) reasons.push({ kind: 'zwaar', line: heavyWeekLine(weekLoad(logs, today)) });

  const after = events
    .filter((e) => daysBetween(e.date, today) >= AFTER_EVENT_FROM_DAYS && daysBetween(e.date, today) <= AFTER_EVENT_UNTIL_DAYS)
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (after) {
    reasons.push({
      kind: after.kind,
      line: after.kind === 'tocht' ? 'Je tocht is een paar dagen geleden. Spierpijn komt vaak nu pas.' : 'Je wedstrijd is een paar dagen geleden. Spierpijn komt vaak nu pas.',
    });
  }
  return reasons;
}

/** The Sunday and the Monday after it belong to the same week, like in the week review (reviewWeekFor). */
export function checkWeekStart(today: string): string {
  return mondayOfWeek(addDays(today, -1));
}

/** An answer closes the week; "Niet nu" brings the card back the next day. */
export function weekHandled(checks: WeeklyHealthCheck[] | undefined, weekStart: string, today: string): boolean {
  const c = checks?.find((x) => x.weekStart === weekStart);
  if (!c) return false;
  if (!c.laterOn) return true;
  return c.laterOn >= today;
}

export interface BodyCheckState {
  show: boolean;
  weekStart: string;
  reasons: BodyCheckReason[];
}

/**
 * Once per week: an answer closes the card, also when a second reason comes afterwards. "Elke week" also shows it
 * without a reason, on the day of the week review.
 */
export function bodyCheckState(input: BodyCheckInput & { mode: BodyCheckMode; checks: WeeklyHealthCheck[] | undefined; isReviewDay: boolean }): BodyCheckState {
  const weekStart = checkWeekStart(input.today);
  if (input.mode === 'uit') return { show: false, weekStart, reasons: [] };
  const reasons = bodyCheckReasons(input);
  const wanted = reasons.length > 0 || (input.mode === 'elke-week' && input.isReviewDay);
  return { show: wanted && !weekHandled(input.checks, weekStart, input.today), weekStart, reasons };
}

export interface CheckRow {
  key: string;
  label: string;
  fact: string;
  level: 1 | 2 | 3;
  // The spot the sheet opens on, and the spots that light up on the small figure.
  spotId: string;
  spotIds: string[];
  pain: boolean;
}

/** At most three rows: first the spot of an open pain report, then what worked hardest. */
export function bodyCheckRows(input: { notes: InjuryNote[]; logs: SessionLog[]; today: string; reasons: BodyCheckReason[] }): CheckRow[] {
  const rows: CheckRow[] = [];
  if (input.reasons.some((r) => r.kind === 'pijn')) {
    const open = input.notes.filter((n) => isOpenOn(n, input.today) && !isSoreness(n)).sort((a, b) => (a.date < b.date ? 1 : -1));
    for (const n of open) {
      const spot = spotForComplaint(n);
      if (!spot || rows.some((r) => r.spotIds.includes(spot.id))) continue;
      rows.push({ key: `pijn:${n.id}`, label: n.bodyPart, fact: `${n.severity}, open`, level: n.severity === 'ernstig' ? 3 : n.severity === 'matig' ? 2 : 1, spotId: spot.id, spotIds: spotsForInjury(n).map((s) => s.id), pain: true });
      if (rows.length >= 3) return rows;
    }
  }
  for (const h of weekHotSpots(input.logs, input.today)) {
    if (rows.length >= 3) break;
    if (rows.some((r) => r.spotIds.some((id) => h.group.spotIds.includes(id)))) continue;
    if (!spotById(h.group.openSpotId)) continue;
    rows.push({ key: `groep:${h.group.id}`, label: h.group.label, fact: h.fact, level: h.level, spotId: h.group.openSpotId, spotIds: h.group.spotIds, pain: false });
  }
  return rows;
}

export const KIND_CHOICES: { value: InjuryKind; label: string; line: string }[] = [
  { value: 'spierpijn', label: 'Spierpijn', line: 'Dof en zwaar, vaak aan beide kanten. Hoort bij een zware week.' },
  { value: 'stijf', label: 'Stijf', line: 'Je komt moeilijk op gang en het zakt als je warm bent.' },
  { value: 'pijn', label: 'Pijn', line: 'Op één punt, in een pees, gewricht of bot.' },
];

/**
 * The day the card offers itself with "Elke week": the day of the week review, also when that review is off. ISO
 * weekday: 1 is Monday, 7 is Sunday.
 */
export function isReviewDay(isoWeekday: number, day: 'both' | 'sunday' | 'monday'): boolean {
  if (day === 'sunday') return isoWeekday === 7;
  if (day === 'monday') return isoWeekday === 1;
  return isoWeekday === 7 || isoWeekday === 1;
}

export interface BodySuggestion {
  // One sentence that always says "kan helpen" and never "voorkomt".
  help: string;
  // What that sentence rests on, with the strength of the evidence.
  source?: string;
  // The first two stretches of the spot, with the minutes of those two.
  stretches: Stretch[];
  minutes: number;
  // Only with pain: when to see a physiotherapist or doctor, with the red flag of the spot apart.
  physio: string[];
  direct?: string;
}

const HELP_SORENESS = 'Spierpijn na veel dalen hoort erbij en gaat meestal binnen een week over. Rustig bewegen kan helpen, ook al is dat effect tijdelijk.';
const HELP_STIFF = 'Stijfheid zakt vaak als je warm bent. Rustig bewegen en de rekoefeningen hieronder kunnen helpen.';
const SOURCE_SORENESS = 'Munich consensus 2013 en Cheung e.a. 2003, bewijs: expertopinie en narratieve review.';

export function suggestionFor(spot: BodySpot, kind: InjuryKind): BodySuggestion {
  const stretches = stretchesForSpot(spot).slice(0, 2);
  const minutes = stretchMinutes(stretches);
  if (kind === 'pijn') {
    const care = careForSpot(spot);
    return { help: care.whenSore[0], stretches, minutes, physio: care.physioAll, direct: care.direct };
  }
  return { help: kind === 'stijf' ? HELP_STIFF : HELP_SORENESS, source: SOURCE_SORENESS, stretches, minutes, physio: [] };
}

// `weeklyHealthChecks` is only a mark for the week, with the spot and severity of a report for the week review.
// Muscle soreness and stiffness count as 'geen', because they block nothing. A second pain report keeps the more
// severe one, and `laterOn` only holds while the week is not answered.
const SEVERITY_RANK: Record<TroubleSeverity, number> = { mild: 1, matig: 2, ernstig: 3 };
const TROUBLE_SEVERITY: Record<InjurySeverity, TroubleSeverity> = { licht: 'mild', matig: 'matig', ernstig: 'ernstig' };

export type WeekAnswer =
  | { kind: 'fris' }
  | { kind: 'later'; today: string }
  | { kind: 'melding'; soreness: boolean; area: string; severity: InjurySeverity };

export function answerWeek(checks: WeeklyHealthCheck[] | undefined, weekStart: string, answer: WeekAnswer): WeeklyHealthCheck[] {
  const others = (checks ?? []).filter((c) => c.weekStart !== weekStart);
  const existing = (checks ?? []).find((c) => c.weekStart === weekStart);
  const answered = existing && !existing.laterOn ? existing : undefined;
  let next: WeeklyHealthCheck;
  if (answer.kind === 'later') {
    if (answered) return checks ?? [];
    next = { weekStart, trouble: 'geen', laterOn: answer.today };
  } else if (answer.kind === 'fris' || answer.soreness) {
    next = answered ?? { weekStart, trouble: 'geen' };
  } else {
    const severity = TROUBLE_SEVERITY[answer.severity];
    // A heavier answer of this week (could not train, trained less) stays.
    if (answered && (answered.trouble === 'niet_kunnen' || answered.trouble === 'minder')) return [...others, answered].sort((a, b) => a.weekStart.localeCompare(b.weekStart)).slice(-MAX_WEEK_CHECKS);
    const keep = answered?.severity !== undefined && SEVERITY_RANK[answered.severity] >= SEVERITY_RANK[severity];
    next = keep && answered ? answered : { weekStart, trouble: 'wel_gewoon', area: answer.area, severity };
  }
  return [...others, next].sort((a, b) => a.weekStart.localeCompare(b.weekStart)).slice(-MAX_WEEK_CHECKS);
}
