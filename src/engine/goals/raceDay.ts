// The sheet Racedag for a 10 km race: one row in the last week, and a short look back the day after. Text only: it
// plans nothing, stores nothing and gives no opinion on the goal time. The expected time comes from raceReadiness.ts,
// so that this sheet and the goal card never name a different number.

import { ladderText } from '../../text/ladder';
import { racePrepText } from '../../text/racePrep';
import { inDutch } from '../../text/language';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { WeatherForecast } from '../../models/weather';
import { daysBetween, formatDateNL, weekdayLongNL } from '../../utils/dates';
import { GOAL_KINDS } from '../../data/goalKinds';
import type { GrowthChoice } from '../../data/goalGrowth';
import { clothingAdvice } from '../weather/clothing';
import { goalDetailsOf, goalKindOf } from './goalLabels';
import { awaitsClosing, readGoalClosing } from './goalClosingState';
import { formatPace, raceOutlook } from '../running/racePaces';
import { formatRaceTime } from '../running/racePrediction';
import { isStaleRunDetail } from '../running/detail/buildRunDetail';
import { isOnOwnNumbers } from '../running/runClimb';
import { logSport } from '../history/sports';
import { idHasRole, type RoleCarrier } from '../planning/templateRoles';
import { clockNL, sessionWeather, usualStartHour } from '../weather/weather';

const RACE_DAY_DAYS_BEFORE = 7;
/**
 * A goal has no start time. With the race in the plan this is the hour the app uses for that session everywhere
 * (weather.ts#usualStartHour), otherwise 10:00, because most 10 km races start in the morning. The sheet always says
 * which hour it uses.
 */
export const RACE_START_HOUR = 10;
// In minutes before the start: 10 to 15 minutes easy and a few short strides, done 5 to 10 minutes before the start.
// A rest of 5 to 15 minutes keeps the warm-up (Bishop 2003, a review); the rest is common practice, not a study of
// the 10 km.
const WARMUP_START_BEFORE_MIN = 25;
// Somebody on the ladder of walking and jogging runs about twenty minutes without a break, so a long warm-up would use up
// the race. Common practice, no study.
const GENTLE_WARMUP_BEFORE_MIN = 15;

/** Absent means on. */
export const raceDayOn = (s: { raceDay?: boolean } | undefined): boolean => s?.raceDay !== false;

type RaceDayPhase = 'before' | 'today' | 'after';

export interface RaceDayMoment {
  goal: TrainingGoal;
  raceDate: string;
  phase: RaceDayPhase;
  /** Days until the race: 0 on the day itself, -1 on the day after. */
  days: number;
}

export function isTenKmGoal(goal: TrainingGoal): boolean {
  return goalKindOf(goal) === 'run_race' && goalDetailsOf(goal).variant === '10k';
}

/**
 * The 10 km goal the sheet belongs to now: the race is 0 to 7 days away, or was yesterday. Archived and paused goals
 * do not count. A goal already marked as reached counts on the race day and the day after, not before. A coming race
 * goes before a look back.
 */
export function raceDayMoment(goals: readonly TrainingGoal[], today: string): RaceDayMoment | undefined {
  const moments: RaceDayMoment[] = [];
  for (const goal of goals) {
    if (goal.status !== 'active' && goal.status !== 'completed') continue;
    if (!goal.targetDate || !isTenKmGoal(goal)) continue;
    const days = daysBetween(today, goal.targetDate);
    const phase: RaceDayPhase | undefined = days === 0 ? 'today' : days > 0 && days <= RACE_DAY_DAYS_BEFORE ? 'before' : days === -1 ? 'after' : undefined;
    if (!phase) continue;
    if (phase === 'before' && goal.status !== 'active') continue;
    // The day after, a goal that waits for closing or is closed gets no look back: the closing row or the result on
    // Ascend takes over.
    if (phase === 'after' && (awaitsClosing(goal, today) || readGoalClosing(goal.closing))) continue;
    moments.push({ goal, raceDate: goal.targetDate, phase, days });
  }
  const rank = (m: RaceDayMoment) => (m.days >= 0 ? m.days : 100);
  return moments.sort((a, b) => rank(a) - rank(b))[0];
}

type Templates = Iterable<RoleCarrier> | ReadonlyMap<string, RoleCarrier>;

const raceSessionsOn = (planned: readonly PlannedSession[], raceDate: string, templates?: Templates) =>
  planned.filter((s) => s.scheduledDate === raceDate && s.status !== 'skipped' && idHasRole(s.templateId, 'race', templates));

/** The log on the day of the race, of the race session or of a race template. With more than one, the longest. */
export function raceLogFor(logs: readonly SessionLog[], planned: readonly PlannedSession[], raceDate: string, templates?: Templates): SessionLog | undefined {
  const raceSessions = new Set(raceSessionsOn(planned, raceDate, templates).map((s) => s.id));
  return logs
    .filter((l) => l.completedDate === raceDate && ((l.plannedSessionId !== undefined && raceSessions.has(l.plannedSessionId)) || idHasRole(l.templateId, 'race', templates)))
    .sort((a, b) => b.durationMinutes - a.durationMinutes)[0];
}

/**
 * A loose run on the race day that is not linked to the race yet, usually a watch log. The look back then points to
 * linking, instead of waiting for a log that is already there.
 */
export function looseRunOn(logs: readonly SessionLog[], raceDate: string, templates?: Templates): SessionLog | undefined {
  return logs.find((l) => l.completedDate === raceDate && l.plannedSessionId === undefined && !idHasRole(l.templateId, 'race', templates) && logSport(l) === 'running');
}

function raceStartHour(planned: readonly PlannedSession[], templates: readonly SessionTemplate[], logs: SessionLog[], raceDate: string): number {
  const session = raceSessionsOn(planned, raceDate, templates)[0];
  const template = session ? templates.find((t) => t.id === session.templateId) : undefined;
  return template ? usualStartHour(template, logs, raceDate).hour : RACE_START_HOUR;
}

/**
 * The minutes of a watch log are whole. The seconds come from the run detail (moving plus standing still, the clock
 * time) when it fits the log, otherwise from the profile (moving seconds), otherwise from the best effort over the
 * whole distance. Without any of them only whole minutes, never shown as mm:ss.
 */
export interface RaceTime {
  seconds: number;
  exact: boolean;
}

export function raceTimeOf(log: SessionLog, raceKm: number): RaceTime | undefined {
  if (!(log.durationMinutes > 0)) return undefined;
  const km = log.cardioData?.distanceKm ?? log.outdoorData?.distanceKm;
  const rd = log.runDetail;
  if (rd && km !== undefined && !isStaleRunDetail(rd, km, log.durationMinutes) && rd.movingSec > 0) return { seconds: Math.round(rd.movingSec + rd.pauseSec), exact: true };
  // Own numbers put back: the profile and the best effort are still those of the source.
  if (isOnOwnNumbers(log)) return { seconds: Math.round(log.durationMinutes) * 60, exact: false };
  if (log.detail && log.detail.movingSec > 0) return { seconds: Math.round(log.detail.movingSec), exact: true };
  const effort = log.bestEffort;
  if (effort && effort.minutes > 0 && Math.abs(effort.km - raceKm) < 0.05) return { seconds: Math.round(effort.minutes * 60), exact: true };
  return { seconds: Math.round(log.durationMinutes) * 60, exact: false };
}

const timeSaid = (t: RaceTime) => (t.exact ? formatRaceTime(t.seconds / 60) : `${Math.round(t.seconds / 60)} minuten`);
const paceSaid = (t: RaceTime, km: number) => (t.exact ? `${exactPace(t.seconds / 60, km)} per km` : `ongeveer ${formatPace(t.seconds / km)} per km`);

interface RaceDaySection {
  label: string;
  lines: string[];
}

export interface RaceDayView {
  phase: RaceDayPhase;
  /** The race has been run: the day after, or on the race day as soon as the log is there. */
  review: boolean;
  row: { eyebrow: string; title: string; line: string };
  sheet: { eyebrow: string; title: string; line: string; sections: RaceDaySection[] };
}

export interface RaceDayInput {
  moment: RaceDayMoment;
  /** In minutes, from raceReadiness.ts#expectedRaceTime. */
  expectedMinutes?: number;
  /** The forecast at home. Absent without a connection or without a place. */
  forecast?: WeatherForecast;
  /** False means that no place for the weather was chosen, so there is no forecast to load. */
  weatherPlace?: boolean;
  /** How fast you want to count on growing, as the goal card does. */
  growth?: GrowthChoice;
  startHour?: number;
  /** Still building up from walking and jogging. */
  gentle?: boolean;
  raceLog?: SessionLog;
  /** Only when there is no race log. */
  looseRun?: SessionLog;
}

const kmText = (km: number) => String(Math.round(km * 10) / 10).replace('.', ',');
// To the second: a goal time divided by the distance is a sum, not an estimate.
function exactPace(minutes: number, km: number): string {
  const s = Math.round((minutes * 60) / km);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
const dayText = (iso: string) => `${weekdayLongNL(iso)} ${formatDateNL(iso).replace(/ \d{4}$/, '')}`;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const hhmm = (minutesOfDay: number) => clockNL(`${String(Math.floor(minutesOfDay / 60)).padStart(2, '0')}:${String(minutesOfDay % 60).padStart(2, '0')}`);

export const RACE_DAY_TEXT = {
  eyebrow: 'Racedag',
  reviewEyebrow: 'Terugblik',
  reviewLabel: 'Je race',
  rowLine: 'Weer, inlopen en je tempo',
  start: (km: string, hour: number) => `${km} km. Gerekend met een start om ${hhmm(hour * 60)}.`,
  noForecast: 'Geen weer: de voorspelling laadde niet.',
  noPlace: 'Geen weer: er is nog geen plaats voor het weer gekozen.',
  notYet: 'Het weer volgt zodra de voorspelling zo ver reikt.',
  warmup: [
    '10 tot 15 minuten rustig joggen.',
    'Daarna 3 tot 4 versnellingen van 15 seconden.',
  ],
  noTarget: 'Geen doeltijd. Vul er een in bij je doel voor een tempo per km.',
  noExpected: 'Geen verwachte tijd: er telt nog geen testloop mee.',
  firstKm: (at: 'target' | 'expected') => `Loop de eerste kilometer niet sneller dan je ${at === 'target' ? 'doeltempo' : 'verwachte tempo'}.`,
  noLog: 'Nog geen log van je race. Komt hij binnen, dan staat je tijd hier.',
  looseRun: 'Je loop van die dag hangt nog niet aan je race. Koppel hem op Vandaag of in je Logboek voor de terugblik.',
  textOnly: 'Alleen tekst: je planning verandert niet.',
} as const;

function whenLine(days: number): string {
  if (days === 0) return 'Vandaag';
  if (days === 1) return 'Morgen';
  if (days === -1) return 'Gisteren';
  return `Over ${days} dagen`;
}

function weatherSection(input: RaceDayInput, hour: number, minutes: number): RaceDaySection {
  const { forecast, moment } = input;
  const label = `Weer thuis rond ${hhmm(hour * 60)}`;
  if (!forecast) return { label, lines: [input.weatherPlace === false ? RACE_DAY_TEXT.noPlace : RACE_DAY_TEXT.noForecast] };
  const w = sessionWeather({ forecast, date: moment.raceDate, startHour: hour, durationMinutes: minutes });
  if (!w) return { label, lines: [RACE_DAY_TEXT.notYet] };
  const clothes = clothingAdvice({
    kind: 'race', minutes, feelsC: w.feelsC, windKmh: w.windKmh, gustKmh: w.gustKmh, precipMm: w.precipMm,
    precipProb: w.precipProb, uvIndex: w.uvIndex, dark: !!w.daylight?.lampNeeded,
    snow: w.watch.includes('sneeuw') || w.bad.includes('zware sneeuw'),
  });
  return { label, lines: [`${capital(w.line)}.`, ...clothes.lines] };
}

function paceSection(km: number, targetMinutes: number | undefined, expectedMinutes: number | undefined, daysLeft: number, growth: GrowthChoice | undefined): RaceDaySection {
  const lines: string[] = [];
  lines.push(targetMinutes ? `Doeltijd ${formatRaceTime(targetMinutes)}: ${exactPace(targetMinutes, km)} per km.` : RACE_DAY_TEXT.noTarget);
  lines.push(expectedMinutes ? `Verwacht ${formatRaceTime(expectedMinutes)}: ongeveer ${formatPace((expectedMinutes * 60) / km)} per km.` : RACE_DAY_TEXT.noExpected);
  // Starting at a goal pace you cannot hold yet spoils the race. The line judges nothing: whether the goal time fits is
  // for the goal card, with the same measure.
  const tooFast = targetMinutes !== undefined && expectedMinutes !== undefined && !raceOutlook(expectedMinutes, targetMinutes, daysLeft / 7, growth).holds;
  if (tooFast) lines.push(inDutch(() => racePrepText.startCalmer));
  else if (targetMinutes || expectedMinutes) lines.push(RACE_DAY_TEXT.firstKm(targetMinutes ? 'target' : 'expected'));
  return { label: 'Tempo per km', lines };
}

function reviewLines(input: RaceDayInput, time: RaceTime | undefined, km: number, targetMinutes: number | undefined): string[] {
  const log = input.raceLog;
  if (!log || !time) return [input.looseRun ? RACE_DAY_TEXT.looseRun : RACE_DAY_TEXT.noLog];
  const ran = log.cardioData?.distanceKm ?? log.outdoorData?.distanceKm;
  const lines = [ran && ran > 0 ? `Je liep ${kmText(ran)} km in ${timeSaid(time)}, ${paceSaid(time, ran)}.` : `Je liep ${timeSaid(time)}.`];
  if (targetMinutes) lines.push(`Je doeltijd was ${formatRaceTime(targetMinutes)}, ${exactPace(targetMinutes, km)} per km.`);
  if (log.rpe) lines.push(`Zwaarte: ${log.rpe} van 10.`);
  return lines;
}

export function raceDayView(input: RaceDayInput): RaceDayView {
  const { moment } = input;
  const d = goalDetailsOf(moment.goal);
  const km = d.distanceKm && d.distanceKm > 0 ? d.distanceKm : 10;
  const target = d.targetMinutes && d.targetMinutes > 0 ? d.targetMinutes : undefined;
  const expected = input.expectedMinutes && input.expectedMinutes > 0 ? input.expectedMinutes : undefined;
  // An empty name, or the name of the kind, says nothing.
  const own = moment.goal.name.trim();
  const name = own && own !== GOAL_KINDS.run_race.label ? own : `Je ${kmText(km)} km`;
  const date = capital(dayText(moment.raceDate));
  const when = whenLine(moment.days);

  const time = input.raceLog ? raceTimeOf(input.raceLog, km) : undefined;
  if (moment.phase === 'after' || (moment.phase === 'today' && time)) {
    const line = time ? `${when}, ${timeSaid(time)}` : input.looseRun ? `${when}, nog niet gekoppeld` : `${when}, nog zonder log`;
    return {
      phase: moment.phase,
      review: true,
      row: { eyebrow: RACE_DAY_TEXT.reviewEyebrow, title: name, line },
      sheet: { eyebrow: RACE_DAY_TEXT.reviewEyebrow, title: name, line: date, sections: [{ label: RACE_DAY_TEXT.reviewLabel, lines: reviewLines(input, time, km, target) }] },
    };
  }

  const hour = input.startHour ?? RACE_START_HOUR;
  const minutes = Math.round(target ?? expected ?? 60);
  // The rest of the sheet is Dutch only.
  const gentle = input.gentle ? inDutch(() => ladderText.raceDay) : undefined;
  const sections: RaceDaySection[] = [
    { label: 'Start', lines: [RACE_DAY_TEXT.start(kmText(km), hour)] },
    weatherSection(input, hour, minutes),
    { label: 'Inlopen', lines: [...(gentle?.warmup ?? RACE_DAY_TEXT.warmup), `Begin rond ${hhmm(hour * 60 - (gentle ? GENTLE_WARMUP_BEFORE_MIN : WARMUP_START_BEFORE_MIN))}, klaar 5 tot 10 minuten voor de start.`] },
    ...(gentle ? [{ label: gentle.onTheWay, lines: [gentle.walk] }] : []),
    paceSection(km, target, expected, moment.days, input.growth),
  ];
  return {
    phase: moment.phase,
    review: false,
    row: { eyebrow: RACE_DAY_TEXT.eyebrow, title: name, line: `${when} · ${RACE_DAY_TEXT.rowLine.toLowerCase()}` },
    sheet: { eyebrow: RACE_DAY_TEXT.eyebrow, title: name, line: `${when}, ${dayText(moment.raceDate)}`, sections },
  };
}

export interface RaceDayAppInput {
  on: boolean;
  goals: readonly TrainingGoal[];
  /** Only for this goal. */
  goalId?: string;
  today: string;
  logs: SessionLog[];
  planned: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  forecast?: WeatherForecast;
  weatherPlace: boolean;
  /** Whether the plan still builds up from walking and jogging on that day. */
  gentleOn?: (raceDate: string) => boolean;
  /** The expected time over `km` on `today`. */
  growth?: GrowthChoice;
  expectedMinutes: (km: number) => number | undefined;
}

export function raceDayForApp(i: RaceDayAppInput): RaceDayView | undefined {
  if (!i.on) return undefined;
  const moment = raceDayMoment(i.goalId ? i.goals.filter((g) => g.id === i.goalId) : i.goals, i.today);
  if (!moment) return undefined;
  const raceLog = moment.phase === 'before' ? undefined : raceLogFor(i.logs, i.planned, moment.raceDate, i.templates);
  const km = goalDetailsOf(moment.goal).distanceKm ?? 10;
  return raceDayView({
    moment,
    expectedMinutes: moment.phase === 'after' ? undefined : i.expectedMinutes(km),
    growth: i.growth,
    forecast: i.forecast,
    weatherPlace: i.weatherPlace,
    startHour: raceStartHour(i.planned, i.templates, i.logs, moment.raceDate),
    gentle: i.gentleOn?.(moment.raceDate),
    raceLog,
    looseRun: raceLog || moment.phase === 'before' ? undefined : looseRunOn(i.logs, moment.raceDate, i.templates),
  });
}
