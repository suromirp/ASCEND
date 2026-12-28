// The weeks behind you and the ones in the plan, as the pictures of "Je stand" draw them. Only what was logged counts
// as done; a planned week never raises what you can do now. Pure.

import type { SessionLog, SessionTemplate } from '../../../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../../../utils/dates';
import { logDay, plannedByIdOf, withoutLog } from '../../history/logDay';
import { loggedMinutes } from '../../history/sessionStatus';
import { isWalkOrTripLog, logSport } from '../../history/sports';
import { programEndDate } from '../../planning/programLayout';
import { plannedMinutesOf, walkJogOn } from '../../planning/substitutions';
import { hasRole } from '../../planning/templateRoles';
import { hikeRoad } from '../../planning/hikeRoad';
import { runRoad, type RoadPlan } from '../../running/runRoad';
import type { StandingInputs } from './answerTypes';

/** Weeks behind you in a picture; more makes the road ahead too small. */
const BACK_WEEKS = 11;

export type DoneSport = 'running' | 'hiking';

/** How far back "nu" reaches: the windows of the meters on Ascend (data/goalKinds.ts), so both name the same training. */
const NOW_DAYS: Record<DoneSport, number> = { running: 42, hiking: 56 };

export interface WeekLine {
  /** One value per week from `from`; null is a week without one. */
  values: (number | null)[];
  from: string;
  /** The index of the week of today. */
  nowIndex: number;
  /** The first one in the picture, and the longest one you did lately with its week. */
  first?: number;
  /** The longest one in the picture, also when it was a while ago. */
  peak?: number;
  longest?: { minutes: number; index: number };
  /** The longest one still in the plan. */
  ahead?: number;
  /** The plan reaches the last week before the goal. */
  complete: boolean;
}

export const kmOf = (l: Pick<SessionLog, 'cardioData' | 'outdoorData'>): number => (l.outdoorData ?? l.cardioData)?.distanceKm ?? 0;

const dayOf = (i: Pick<StandingInputs, 'plannedSessions'>) => {
  const byId = plannedByIdOf(i.plannedSessions);
  return (l: SessionLog) => logDay(l, byId);
};

/** Where a picture starts: your first log or the start of the plan, at most twelve weeks with this one. */
function firstWeek(i: StandingInputs, days: readonly string[]): string {
  const now = mondayOfWeek(i.today);
  const oldest = days.reduce((a, b) => (b < a ? b : a), i.today);
  const limit = addDays(now, -7 * BACK_WEEKS);
  const start = mondayOfWeek(oldest);
  return start < limit ? limit : start;
}

function raceIds(templates: readonly SessionTemplate[]): Set<string> {
  return new Set(templates.filter((t) => hasRole(t, 'race')).map((t) => t.id));
}

export function longestWeeks(i: StandingInputs, sport: DoneSport, until: string): WeekLine | undefined {
  const day = dayOf(i);
  const races = raceIds(i.templates);
  const done = i.logs.filter((l) => (sport === 'hiking' ? isWalkOrTripLog(l) : logSport(l) === sport) && !races.has(l.templateId) && day(l) <= i.today)
    .flatMap((l) => { const minutes = loggedMinutes(l); return minutes === undefined ? [] : [{ day: day(l), minutes }]; });
  const from = firstWeek(i, done.map((d) => d.day));
  const now = mondayOfWeek(i.today);
  const nowIndex = daysBetween(from, now) / 7;
  const values: (number | null)[] = Array.from({ length: nowIndex + 1 }, () => null);
  for (const d of done) {
    const at = daysBetween(from, mondayOfWeek(d.day)) / 7;
    if (at >= 0) values[at] = Math.max(values[at] ?? 0, d.minutes);
  }
  const behind = values.flatMap((m, index) => (m === null ? [] : [{ minutes: m, index }]));
  const lately = done.filter((d) => daysBetween(d.day, i.today) <= NOW_DAYS[sport]).map((d) => ({ minutes: d.minutes, index: daysBetween(from, mondayOfWeek(d.day)) / 7 }));
  const plan: RoadPlan = { program: i.program, templates: i.templates, sessions: i.plannedSessions };
  const run = sport === 'running' ? runRoad(plan, until, i.today, i.logs) : undefined;
  const hike = sport === 'hiking' ? hikeRoad(plan, until, i.today, i.logs) : undefined;
  const road = run ?? hike;
  // A road to a trek has runs in the weeks without a hike; those are no hike.
  const ahead = run ? run.weeks.map((w) => w.minutes) : (hike?.weeks ?? []).map((w) => w.hike?.minutes ?? null);
  const coming = ahead.slice(1);
  // The picture ends where the plan is longest: the easier weeks before the day are no step back.
  const top = Math.max(0, ...coming.map((m) => m ?? 0));
  coming.splice(coming.findLastIndex((m) => m === top) + 1);
  const still = [...(ahead[0] !== null && ahead[0] !== undefined && ahead[0] > (values[nowIndex] ?? 0) ? [ahead[0]] : []), ...coming.filter((m) => m !== null)];
  if (behind.length === 0 && still.length === 0) return undefined;
  return {
    values: [...values, ...coming], from, nowIndex,
    ...(behind.length > 0 ? { first: behind[0].minutes, peak: Math.max(...behind.map((b) => b.minutes)) } : {}),
    ...(lately.length > 0 ? { longest: lately.reduce((a, b) => (b.minutes > a.minutes || (b.minutes === a.minutes && b.index > a.index) ? b : a)) } : {}),
    ...(still.length > 0 ? { ahead: Math.max(...still) } : {}),
    complete: !!road && !road.stops && !!i.program && mondayOfWeek(until) <= programEndDate(i.program),
  };
}

export interface JogLine extends WeekLine {
  first: number;
  longest: { minutes: number; index: number };
  /** The first run of the plan without a walk in it. */
  whole?: { date: string; minutes: number };
}

/** While you walk and jog in turn: how long you jog in one go. Undefined once that is behind you, or before the first one. */
export function jogWeeks(i: StandingInputs): JogLine | undefined {
  const day = dayOf(i);
  const byId = new Map(i.templates.map((t) => [t.id, t]));
  const planned = plannedByIdOf(i.plannedSessions);
  const jogOn = (templateId: string, date: string) => { const t = byId.get(templateId); return t ? walkJogOn(t, date, i.program)?.jog : undefined; };
  const done = i.logs.flatMap((l) => {
    // Another sport in that place, or only the shortest version, is no jog of that length.
    if (logSport(l) !== 'running' || l.variant === 'minimum') return [];
    const jog = jogOn(l.templateId, planned.get(l.plannedSessionId ?? '')?.scheduledDate ?? day(l));
    return jog && day(l) <= i.today ? [{ day: day(l), jog }] : [];
  });
  // What the plan holds after the goal is no road toward it.
  const until = i.goal?.targetDate;
  const open = withoutLog(i.plannedSessions, i.logs).filter((s) => s.scheduledDate >= i.today && (!until || s.scheduledDate < until) && s.status !== 'skipped');
  const next = open.flatMap((s) => { const jog = jogOn(s.templateId, s.scheduledDate); return jog ? [{ day: s.scheduledDate, jog }] : []; });
  if (done.length === 0 || next.length === 0) return undefined;
  const from = firstWeek(i, done.map((d) => d.day));
  const nowIndex = daysBetween(from, mondayOfWeek(i.today)) / 7;
  const at = (d: string) => daysBetween(from, mondayOfWeek(d)) / 7;
  const last = Math.max(nowIndex, ...next.map((n) => at(n.day)));
  const values: (number | null)[] = Array.from({ length: last + 1 }, () => null);
  const put = (d: string, jog: number) => { const n = at(d); if (n >= 0) values[n] = Math.max(values[n] ?? 0, jog); };
  done.forEach((d) => put(d.day, d.jog));
  next.filter((n) => at(n.day) > nowIndex).forEach((n) => put(n.day, n.jog));
  const behind = values.slice(0, nowIndex + 1).flatMap((m, index) => (m === null ? [] : [{ minutes: m, index }]));
  if (behind.length === 0) return undefined;
  const lastJog = next.reduce((late, n) => (n.day > late ? n.day : late), next[0].day);
  const whole = open.filter((s) => s.scheduledDate > lastJog).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
    .flatMap((s) => { const t = byId.get(s.templateId); return t && hasRole(t, 'easy_pace') && !hasRole(t, 'start_only') ? [{ date: s.scheduledDate, minutes: plannedMinutesOf(s, t, i.program) }] : []; })[0];
  if (whole) values.push(whole.minutes);
  return {
    values, from, nowIndex, first: behind[0].minutes, longest: behind.reduce((a, b) => (b.minutes >= a.minutes ? b : a)),
    ahead: Math.max(...next.map((n) => n.jog)), complete: false, ...(whole ? { whole } : {}),
  };
}

export interface WeekVolume { weeks: number[]; now: number; before?: number; unit: 'km' | 'min' }

/** Running per week over the last four finished weeks, beside the four before. In minutes when not every run has a distance. */
export function runVolume(i: StandingInputs): WeekVolume | undefined {
  const day = dayOf(i);
  const monday = mondayOfWeek(i.today);
  const from = addDays(monday, -56);
  const runs = i.logs.filter((l) => logSport(l) === 'running' && day(l) >= from && day(l) < monday);
  if (runs.length === 0) return undefined;
  const unit = runs.every((l) => kmOf(l) > 0) ? 'km' : 'min';
  const weeks = Array.from({ length: 8 }, () => 0);
  for (const l of runs) weeks[daysBetween(from, mondayOfWeek(day(l))) / 7] += unit === 'km' ? kmOf(l) : loggedMinutes(l) ?? 0;
  // Not divided by the weeks before you ran at all.
  const oldest = i.logs.filter((l) => logSport(l) === 'running').map(day).reduce((a, b) => (b < a ? b : a));
  const began = oldest <= from ? 0 : daysBetween(from, mondayOfWeek(oldest)) / 7;
  const mean = (list: number[], of = list.length) => list.reduce((n, v) => n + v, 0) / of;
  const now = mean(weeks.slice(4), 8 - Math.max(4, began));
  // Beside four whole weeks only: a start in the middle would look like growth.
  const before = weeks.slice(0, 4).every((v) => v > 0) ? mean(weeks.slice(0, 4)) : undefined;
  return now > 0 ? { weeks: weeks.slice(4), now, unit, ...(before === undefined ? {} : { before }) } : undefined;
}

/** The training that fell away most often in the finished weeks, from two times on. */
export function mostMissed(i: Pick<StandingInputs, 'adherence' | 'templates'>): { name: string; /** Per finished week, the oldest first. */ missed: boolean[] } | undefined {
  const count = new Map<string, number>();
  for (const r of i.adherence.reviews) for (const id of new Set(r.missedTemplateIds)) count.set(id, (count.get(id) ?? 0) + 1);
  const [id, times] = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? [];
  const name = i.templates.find((t) => t.id === id)?.name;
  if (!name || !id || !times || times < 2) return undefined;
  return { name, missed: [...i.adherence.reviews].sort((a, b) => a.weekStart.localeCompare(b.weekStart)).map((r) => r.missedTemplateIds.includes(id)) };
}
