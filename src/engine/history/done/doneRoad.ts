// The road to the goal this training works on: a bar per week with what you did and what still stands, the test runs
// and the flag of the goal. A strength training stands on the road of its strength block. Only reads.

import type { Program } from '../../../models/program';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { TrainingGoal } from '../../../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { doneText as text } from '../../../text/doneScreen';
import { strengthBlockText } from '../../../text/strengthBlock';
import { coreText } from '../../../text/core';
import { addDays, daysBetween, formatDayMonthNL, mondayOfWeek } from '../../../utils/dates';
import { workSetsOfLog } from '../../forge/muscles/muscleBudget';
import { setsOf } from '../../forge/program/prescribedSets';
import { forgeSlotsFor } from '../../forge/session/forgeSlots';
import { leftOutHoldsFor, mergedGuestIds, topUpLapsedFor } from '../sessionMerge';
import { blockEndDate, strengthAfterEnd } from '../../forge/program/strengthBlock';
import { activeStrengthStrategy, blockWeeks } from '../../forge/program/strengthProgram';
import { goalKindOf } from '../../goals/goalLabels';
import { weeksUntil } from '../../goals/goalRoute';
import { plannedMinutesOf } from '../../planning/substitutions';
import { hasRole } from '../../planning/templateRoles';
import { anythingPlanned, logNumbers, looseSportName, nextCamp, servedGoal, weekCount, type CompletionInputs } from '../completionSummary';
import { logSport, templateSport } from '../sports';

export type RoadUnit = 'km' | 'hours' | 'sets';

export interface RoadBar {
  /** The Monday. */
  week: string;
  /** Against the tallest week, 0 to 1. */
  done: number;
  planned: number;
  now: boolean;
  test?: 'done' | 'ahead';
}

export interface DoneRoad {
  title: string;
  /** "12 weken" with "te gaan", or one line in the week of the goal. */
  left?: { value: string; unit: string };
  count?: { value: string; unit: string; done: number; total: number };
  bars?: { list: RoadBar[]; unit: string; hasTests: boolean; /** `end`: the name would leave the card, so it stands against the end. */
    axis: { at: number; text: string; end?: boolean }[]; flag?: { at: number; text: string }; label: string };
  notes: string[];
}

export interface RoadInput extends Pick<CompletionInputs, 'logs' | 'templates' | 'plannedSessions' | 'goals' | 'goalMilestones' | 'goalMilestoneProgress' | 'today' | 'counting'> {
  log: SessionLog;
  program: Program | null | undefined;
  strategies: readonly StrengthProgramStrategy[];
  /** What Forge gives per training: swaps, additions and what comes back. */
  model?: Parameters<typeof forgeSlotsFor>[1];
}

// More bars than this are too thin to see. Past weeks give way first.
const MAX_BARS = 44;
const PAST_WEEKS = 9;
const MIN_PAST_WEEKS = 2;
// Week labels under a strength block closer than this share of the width would touch, and one this near the end
// does not fit.
const AXIS_ROOM = 0.13;
// The same for the shorter month names: the short month at the start gives way when the next one is nearer than this,
// and a name that starts nearer the end than this is set against the end. A whole month is never left out, also on the
// longest road, where four weeks are less wide than this.
const MONTH_ROOM = 0.1;
// What comes after a strength block is only worth a line when its end is near.
const AFTER_BLOCK_DAYS = 14;
// The pace that turns planned minutes into km is the middle one of this many last runs.
const PACE_RUNS = 8;

const median = (xs: readonly number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/** What a week towards this goal is counted in. */
export function roadUnitOf(goal: TrainingGoal): RoadUnit {
  const kind = goalKindOf(goal);
  if (kind === 'stronger') return 'sets';
  return kind === 'run_race' || kind === 'trail' ? 'km' : 'hours';
}

interface Measure { ofLog: (l: SessionLog) => number; ofPlan: (s: PlannedSession, t: SessionTemplate) => number }

// Undefined for km without one run to take a pace from.
function measureOf(unit: RoadUnit, cycling: boolean, input: RoadInput): Measure | undefined {
  const minutes = (s: PlannedSession, t: SessionTemplate) => plannedMinutesOf(s, t, input.program);
  if (unit === 'sets') {
    // A template without exercises asks as many sets as you did in it last time.
    const last = new Map<string, number>();
    for (const l of [...input.logs].sort((a, b) => a.completedAt.localeCompare(b.completedAt))) if (l.type === 'strength' && workSetsOfLog(l) > 0) last.set(l.templateId, workSetsOfLog(l));
    // The sets Forge gives that day, also what comes back or was merged in; a merged training itself counts no more.
    const logged = new Set(input.logs.map((l) => l.plannedSessionId));
    const merged = mergedGuestIds(input.plannedSessions, logged, input.today);
    const templateOf = (id: string) => input.templates.find((t) => t.id === id);
    const topUpLapsed = topUpLapsedFor(input.plannedSessions, logged, input.today);
    const leftOutHolds = leftOutHoldsFor(input.plannedSessions, input.logs);
    const given = (s: PlannedSession, t: SessionTemplate) => (merged.has(s.id) ? 0 : setsOf(forgeSlotsFor(t, input.model, s.scheduledDate, { row: s, templateOf, merged, topUpLapsed, leftOutHolds })) || (last.get(t.id) ?? 0));
    return { ofLog: (l) => (l.type === 'strength' ? workSetsOfLog(l) : 0), ofPlan: (s, t) => (t.type === 'strength' ? given(s, t) : 0) };
  }
  if (unit === 'km') {
    const runs = input.logs.filter((l) => logSport(l) === 'running').sort((a, b) => b.completedAt.localeCompare(a.completedAt));
    const paces = runs.flatMap((l) => logNumbers(l).paceSecKm ?? []).slice(0, PACE_RUNS);
    if (paces.length === 0) return undefined;
    const kmOf = (min: number) => (min * 60) / median(paces);
    return { ofLog: (l) => (logSport(l) === 'running' ? logNumbers(l).km ?? kmOf(l.durationMinutes) : 0), ofPlan: (s, t) => (templateSport(t) === 'running' ? kmOf(minutes(s, t)) : 0) };
  }
  const counts = (sport: string | undefined) => (cycling ? sport === 'cycling' : sport === 'running' || sport === 'hiking');
  return {
    ofLog: (l) => (l.type !== 'recovery' && (counts(logSport(l)) || (!cycling && l.type === 'adventure')) ? l.durationMinutes / 60 : 0),
    ofPlan: (s, t) => (t.type !== 'recovery' && (counts(templateSport(t)) || (!cycling && t.type === 'adventure')) ? minutes(s, t) / 60 : 0),
  };
}

type Axis = NonNullable<DoneRoad['bars']>['axis'];

// `count` columns, of which the first `named` are a week of the block: a part week after them has no number.
function blockAxis(count: number, named: number): Axis {
  const axis: Axis = [];
  for (let i = 0; i < Math.min(count, named); i++) {
    const place = i / count;
    if ((axis.length > 0 && place - axis[axis.length - 1].at < AXIS_ROOM * 1.6) || place > 1 - AXIS_ROOM) continue;
    axis.push({ at: place, text: text.road.blockWeek(i + 1) });
  }
  return axis;
}

// Every month at the week that holds its first day. The month the road starts in the middle of gives way when its name
// would touch the next one.
function monthAxis(weeks: readonly string[]): Axis {
  const name = (date: string) => coreText.monthsShort[Number(date.slice(5, 7)) - 1];
  const axis = weeks.flatMap((week, i) => {
    const last = addDays(week, 6);
    return week.endsWith('-01') || week.slice(5, 7) !== last.slice(5, 7) ? [{ at: i / weeks.length, text: name(last) }] : [];
  });
  const all = axis.length > 0 && axis[0].at < MONTH_ROOM ? axis : [{ at: 0, text: name(weeks[0]) }, ...axis];
  return all.map((a) => (a.at > 1 - MONTH_ROOM ? { ...a, end: true } : a));
}

function barsOf(input: RoadInput, unit: RoadUnit, measure: Measure, first: string, count: number, flag: string | undefined, block?: { end: string; weeks: number }): DoneRoad['bars'] {
  const { logs, plannedSessions, templates, today } = input;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const now = mondayOfWeek(today);
  const at = (date: string) => Math.floor(daysBetween(first, date) / 7);
  const rows = Array.from({ length: count }, (_, i) => ({ week: addDays(first, i * 7), done: 0, planned: 0, test: undefined as RoadBar['test'] }));
  for (const l of logs) {
    const row = rows[at(l.completedDate)];
    if (!row || (block && l.completedDate >= block.end)) continue;
    row.done += measure.ofLog(l);
    const t = byId.get(l.templateId);
    if (t && hasRole(t, 'test')) row.test = 'done';
  }
  for (const s of plannedSessions) {
    const row = rows[at(s.scheduledDate)];
    const t = byId.get(s.templateId);
    // What is behind you without a log did not happen.
    // A training from the day the block ends is no part of it, also in the same calendar week.
    if (!row || !t || s.status === 'skipped' || logged.has(s.id) || s.scheduledDate < today || (block && s.scheduledDate >= block.end)) continue;
    row.planned += measure.ofPlan(s, t);
    if (hasRole(t, 'test')) row.test ??= 'ahead';
  }
  const top = Math.max(...rows.map((r) => r.done + r.planned));
  if (!(top > 0)) return undefined;
  const list = rows.map((r) => ({ week: r.week, done: r.done / top, planned: r.planned / top, now: r.week === now, ...(r.test && unit === 'km' ? { test: r.test } : {}) }));
  const weeks = rows.map((r) => r.week);
  const axis = block ? blockAxis(count, block.weeks) : monthAxis(weeks);
  return { list, unit: text.road.unit[unit], hasTests: list.some((b) => b.test), axis, ...(flag ? { flag: { at: 1, text: flag } } : {}), label: text.road.label(count) };
}

// A strength block counts its own trainings: a run of that week is no part of it.
function countOf(input: RoadInput, only?: 'strength'): Pick<DoneRoad, 'count' | 'notes'> {
  const { log, today, templates } = input;
  const { week: all } = weekCount(input, log.completedDate);
  const week = only ? all.filter((s) => templates.find((t) => t.id === s.templateId)?.type === only) : all;
  const logged = new Set(input.logs.map((l) => l.plannedSessionId));
  const done = week.filter((s) => logged.has(s.id)).length;
  const thisWeek = mondayOfWeek(log.completedDate) === mondayOfWeek(today);
  const whose = thisWeek ? text.road.inThisWeek : text.road.inThatWeek;
  const loose = log.plannedSessionId ? undefined : looseSportName(log);
  const note = loose ? text.road.looseSport(loose) : log.plannedSessionId ? undefined : anythingPlanned(input, log.completedDate) ? text.road.notInPlan : text.road.extra(whose);
  return { ...(week.length > 0 ? { count: { value: text.road.ofWeek(done, week.length), unit: whose, done, total: week.length } } : {}), notes: note ? [note] : [] };
}

const leftOf = (weeks: number): DoneRoad['left'] => (weeks > 0 ? { value: text.road.weeks(weeks), unit: text.road.toGo } : { value: text.road.thisWeek, unit: '' });

function blockRoad(input: RoadInput): DoneRoad | undefined {
  const strategy = input.log.type === 'strength' ? activeStrengthStrategy([...input.strategies]) : undefined;
  const end = strategy && blockEndDate(strategy);
  const named = strategy && blockWeeks(strategy);
  if (!strategy || !end || !named || input.today > end || input.today < strategy.startDate) return undefined;
  // Calendar weeks: a block that starts on a Thursday touches one more than its own number. The end is the day after
  // the last one of the block, so an end on a Monday opens no week.
  const first = mondayOfWeek(strategy.startDate);
  const weeks = Math.max(Math.ceil(daysBetween(first, end) / 7), Math.floor(daysBetween(first, input.today) / 7) + 1);
  if (weeks > MAX_BARS) return undefined;
  const measure = measureOf('sets', false, input);
  const bars = measure && barsOf(input, 'sets', measure, first, weeks, text.road.flag(text.road.blockReady, formatDayMonthNL(end)), { end, weeks: named });
  const { count, notes } = countOf(input, 'strength');
  const after = daysBetween(input.today, end) <= AFTER_BLOCK_DAYS ? strengthAfterEnd(strategy, input.plannedSessions, input.templates, input.today) : undefined;
  return { title: text.road.block, left: leftOf(weeksUntil(input.today, end)), ...(count ? { count } : {}), notes: [...notes, ...(after ? [strengthBlockText.goesOn[after]] : [])], ...(bars ? { bars } : {}) };
}

function goalRoad(input: RoadInput, goal: TrainingGoal): DoneRoad {
  const { today, logs } = input;
  const base = countOf(input);
  const title = text.road.title(goal.name);
  const camp = nextCamp(input, goal);
  const date = goal.targetDate;
  const after = input.goals.filter((g) => g.status === 'active' && g.id !== goal.id && date && (g.targetDate ?? '') > date).sort((a, b) => (a.targetDate ?? '').localeCompare(b.targetDate ?? ''))[0];
  const notes = [...base.notes, ...(camp ? [text.road.camp(camp)] : after ? [text.road.after(after.name)] : [])];
  if (!date || date < today) return { title, ...base, notes };
  const now = mondayOfWeek(today);
  const ahead = Math.round(daysBetween(now, mondayOfWeek(date)) / 7);
  const wanted = roadUnitOf(goal);
  const cycling = goalKindOf(goal) === 'bike';
  const own = measureOf(wanted, cycling, input);
  const measure = own ?? measureOf('hours', false, input);
  const unit = own ? wanted : 'hours';
  // From the first week that counts, so that a new user does not see a row of empty weeks.
  const oldest = logs.reduce((d, l) => (l.completedDate < d && (measure?.ofLog(l) ?? 0) > 0 ? l.completedDate : d), today);
  const known = Math.round(daysBetween(mondayOfWeek(oldest), now) / 7);
  const past = Math.min(known, PAST_WEEKS, Math.max(MIN_PAST_WEEKS, MAX_BARS - 1 - ahead));
  const count = Math.min(past + 1 + ahead, MAX_BARS);
  const reaches = count === past + 1 + ahead;
  const bars = measure && barsOf(input, unit, measure, addDays(now, -7 * past), count, reaches ? text.road.flag(goal.name, formatDayMonthNL(date)) : undefined);
  return { title, left: leftOf(weeksUntil(today, date)), ...base, ...(bars ? { bars } : {}), notes };
}

export function doneRoad(input: RoadInput): DoneRoad | undefined {
  const block = blockRoad(input);
  if (block) return block;
  const goal = servedGoal(input, input.log);
  if (goal) return goalRoad(input, goal);
  const base = countOf(input);
  return base.count || base.notes.length > 0 ? { title: text.road.week, ...base } : undefined;
}
