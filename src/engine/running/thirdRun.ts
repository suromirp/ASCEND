// A third run in a week of four trainings, for a running race of 10 km or longer. Two runs a week leave half of the
// running in one long run; one strength training a week, for the whole body, keeps your strength toward a race. A new plan
// starts with it (planning/firstPlan.ts). A plan that runs gets it as an offer on Vandaag (planning/planUpdateOffer.ts),
// and once no race is ahead the way back to strength twice a week. Pure.

import type { IllnessEpisode } from '../../models/illness';
import type { TrainingGoal } from '../../models/goals';
import type { LeavePeriod } from '../../models/leave';
import type { PlanChangeItem } from '../../models/planChange';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { racePrepText } from '../../text/racePrep';
import { wholeBodyText } from '../../text/wholeBody';
import { inDutch } from '../../text/language';
import { addDays, daysBetween, formatDateNL, isoWeekday, mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import { activeStrengthStrategy } from '../forge/program/strengthProgram';
import { goalDetailsOf, goalKindOf, isPlanned } from '../goals/goalLabels';
import { isWish } from '../goals/wishGoal';
import { parseWeekShape, weeklyPatternTemplates, WEEK_SHAPE_CARDIO, WEEK_SHAPE_STRENGTH, type PatternSettings, type WeekShape } from '../history/sports';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import { programFills } from '../planning/strengthStart';
import { dayRules, mayPropose } from '../week/dayRules';
import type { RestWeekday } from '../week/restDay';
import { shapeSpacingConflicts, threeRunCost } from '../week/weekShape';
import { lockLevel } from '../week/weekValidator';
import { isRunTemplate, RACE_LEAD_IN_MIN_RUNS } from './raceLeadIn';

// Below this distance two runs and two strength trainings do.
const THIRD_RUN_FROM_KM = 10;
const HILLS = 'tpl_hill_intervals';
// What the hill run is in the weeks that also train going down.
const DESCENT = 'tpl_hills_descent';
const EASY = 'tpl_easy_run';
const RECOVERY = 'tpl_herstel';
const CALM = 'tpl_recovery_run';
const WHOLE = 'tpl_full_body';
const LEGS = 'tpl_lower_a';
const UPPER = 'tpl_upper_a';
// Closer to the race the new run would bring tired legs and no gain.
const MIN_DAYS_AHEAD = 42;
// In fewer weeks than this it is not worth a question.
const MIN_WEEKS = 3;
// The new run starts with its short version.
const SHORT_WEEKS = 2;
// The week after a race is for recovery, so the way back is no question yet.
const DAYS_AFTER_RACE = 7;

/** Whether a race of this distance asks for three runs a week before a second strength training. */
export const asksThirdRun = (km: number): boolean => km >= THIRD_RUN_FROM_KM;

export interface ThirdRunFacts {
  settings: PatternSettings & { direction?: unknown; strengthModel?: unknown; restDay?: RestWeekday; leavePeriods?: LeavePeriod[]; illnessEpisodes?: IllnessEpisode[] };
  goals: readonly TrainingGoal[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  planned: readonly PlannedSession[];
  strategies?: readonly StrengthProgramStrategy[];
  today: string;
}

export interface ThirdRunChange {
  /** What the question is about, so "Liever niet" holds for this one. */
  about: string;
  settings: { weekShape: WeekShape };
  strengthBlock: { sessionsPerWeek: number; keepFirst: string[]; ids: { templateIds: string[]; splitType: string } };
  startItems: PlanChangeItem[];
  lines: string[];
}

const runRaces = (goals: readonly TrainingGoal[]) => goals
  .filter((g) => goalKindOf(g) === 'run_race' && !!g.targetDate)
  .sort((a, b) => (a.targetDate ?? '').localeCompare(b.targetDate ?? ''));
// Somebody who also wants to get stronger keeps both strength trainings.
const wantsStronger = (goals: readonly TrainingGoal[]) => goals.some((g) => g.status === 'active' && goalKindOf(g) === 'stronger');

// The strength of the week, when the block has only the trainings of the app: a block you made yourself keeps its own, and
// so does a program of your own on one of these trainings.
function strengthOf(shape: WeekShape, { settings, strategies = [] }: ThirdRunFacts): string[] {
  const block = activeStrengthStrategy([...strategies]);
  const own = programFills(settings.strengthModel);
  if (!block || [LEGS, UPPER, WHOLE].some((id) => own.has(id)) || block.sessionTemplateIds.some((id) => !WEEK_SHAPE_STRENGTH.includes(id))) return [];
  return WEEK_SHAPE_STRENGTH.filter((id) => id in shape.days);
}

// The week on the days its rows have, the day most of them stand on: another rest day moves trainings without changing the
// shape itself.
function shapeNow({ settings, logs, planned, today }: ThirdRunFacts): WeekShape | undefined {
  const shape = parseWeekShape(settings.weekShape);
  if (!shape) return undefined;
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const from = addDays(mondayOfWeek(today), 7);
  const dayOf = (id: string, was: number): number => {
    const seen = new Map<number, number>();
    for (const s of planned) if ((s.templateId === id || (id === HILLS && s.templateId === DESCENT)) && s.scheduledDate >= from && s.status === 'planned' && lockLevel(s, logged, today) === 3) seen.set(isoWeekday(s.scheduledDate), (seen.get(isoWeekday(s.scheduledDate)) ?? 0) + 1);
    return [...seen].sort(([a, n], [b, m]) => m - n || Number(b === was) - Number(a === was) || a - b)[0]?.[0] ?? was;
  };
  return { ...shape, days: Object.fromEntries(Object.entries(shape.days).map(([id, day]) => [id, dayOf(id, day)])) };
}

const homeOf = (templates: readonly SessionTemplate[], id: string, fallback: number) => templates.find((t) => t.id === id)?.defaultDayOfWeek ?? fallback;

/** The weekday of the training that comes, and of the easy run when that one has to make room. */
interface NewDays { comes: number; easy: number }

// The new training takes a free day that brings no hard trainings closer together than in the week `was`. Where only the
// day of the easy run does, or where a hard run would stand too close to the strength or the long run, the easy run goes to the day that comes
// free. The other days stay. The best choice first; the others serve a week in which that one has no room.
function daysFor(id: string, home: number, was: WeekShape, shape: WeekShape, templates: readonly SessionTemplate[], restDay: number | undefined): (NewDays & { cost: number })[] {
  const { [EASY]: easyNow, ...others } = shape.days;
  const now = shapeSpacingConflicts([...templates], was.days, false);
  const taken = new Set(Object.entries(others).filter(([o]) => o !== RECOVERY).map(([, d]) => d));
  const open = (shape.allowed ?? [1, 2, 3, 4, 5, 6, 7]).filter((d) => !taken.has(d) && d !== restDay && d !== shape.days[RECOVERY]);
  return open.flatMap((easy) => open.filter((comes) => comes !== easy).map((comes) => ({ easy, comes })))
    // One weekday stays free for rest.
    .filter(({ easy, comes }) => [1, 2, 3, 4, 5].some((w) => w !== easy && w !== comes && !taken.has(w)))
    .filter(({ easy, comes }) => shapeSpacingConflicts([...templates], { ...others, [EASY]: easy, [id]: comes }, false) <= now)
    .map((on) => ({ ...on, cost: id === HILLS ? threeRunCost([...templates], { ...others, [EASY]: on.easy, [HILLS]: on.comes }) : 0 }))
    .sort((a, b) => a.cost - b.cost || Number(a.easy !== easyNow) - Number(b.easy !== easyNow) || Math.abs(a.comes - home) - Math.abs(b.comes - home) || a.comes - b.comes || Math.abs(a.easy - easyNow) - Math.abs(b.easy - easyNow));
}

/** What the third run changes in this plan, or undefined when there is nothing to offer. */
export function thirdRunChange(facts: ThirdRunFacts): ThirdRunChange | undefined {
  const { settings, templates, today, goals } = facts;
  const goal = wantsStronger(goals) ? undefined : runRaces(goals).find((g) => g.status === 'active' && asksThirdRun(goalDetailsOf(g).distanceKm ?? 0) && isPlanned(g, undefined) && (g.targetDate ?? '') >= addDays(today, MIN_DAYS_AHEAD));
  const shape = shapeNow(facts);
  if (!goal?.targetDate || !shape || !mayPropose(today, settings.illnessEpisodes)) return undefined;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const runs = WEEK_SHAPE_CARDIO.filter((id) => id in shape.days);
  const strength = strengthOf(shape, facts);
  if (runs.length !== 2 || !runs.includes(EASY) || runs.includes(HILLS) || strength.length !== 2 || !byId.has(WHOLE)) return undefined;
  const legDay = strength.find((id) => { const t = byId.get(id); return !!t && isLegHeavyTemplate(t); });
  if (!legDay) return undefined;
  // The whole body training comes on the leg day, or on the day of the other one where that leaves the hard runs more room.
  const [best] = [legDay, ...strength.filter((id) => id !== legDay)].flatMap((stays) => {
    const days = Object.fromEntries(Object.entries(shape.days).filter(([id]) => !strength.includes(id)));
    const left: WeekShape = { ...shape, days: { ...days, [WHOLE]: shape.days[stays] } };
    const options = daysFor(HILLS, homeOf(templates, HILLS, 6), shape, left, templates, settings.restDay);
    return options.length > 0 ? [{ stays, goes: strength.find((id) => id !== stays) ?? stays, days, left, options, on: options[0] }] : [];
  }).sort((a, b) => a.on.cost - b.on.cost);
  if (!best) return undefined;
  const { stays, goes, days, left, options, on } = best;
  const weekShape: WeekShape = { ...left, thirdRunFor: goal.id, days: { ...left.days, [EASY]: on.easy, [HILLS]: on.comes } };
  // Running that is off, or a number of runs you fixed yourself.
  if ((settings.sportFrequency?.running ?? 3) < 3 || !weeklyPatternTemplates([...templates], { ...settings, weekShape }).some((t) => t.id === HILLS)) return undefined;

  const { items: startItems, dates, same } = itemsFor({
    options, id: HILLS, easyWas: days[EASY], becomes: [stays, WHOLE], goes: (week) => week.find((s) => s.templateId === goes), short: byId.get(HILLS)?.durationVariants.short,
    done: (week) => week.filter((s) => isRunTemplate(byId.get(s.templateId))).length >= RACE_LEAD_IN_MIN_RUNS,
    reason: inDutch(() => racePrepText.thirdRun.reason),
  }, facts, mondayOfWeek(goal.targetDate));
  const first = dates.at(0);
  if (!first || dates.length < MIN_WEEKS) return undefined;
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  return {
    about: goal.id,
    settings: { weekShape },
    strengthBlock: { sessionsPerWeek: 1, keepFirst: [WHOLE], ids: { templateIds: [WHOLE], splitType: 'full_body' } },
    startItems,
    lines: inDutch(() => [
      racePrepText.thirdRun.day(weekdayLongNL(addDays(mondayOfWeek(first), on.comes - 1)), formatDateNL(mondayOfWeek(first))),
      racePrepText.thirdRun.varies,
      ...(on.easy !== days[EASY] ? [racePrepText.thirdRun.easy(weekdayLongNL(addDays(mondayOfWeek(first), on.easy - 1)))] : []),
      racePrepText.thirdRun.strength(nameOf(goes), nameOf(stays), nameOf(WHOLE)),
      racePrepText.thirdRun.short(SHORT_WEEKS),
      ...(same > 0 ? [racePrepText.thirdRun.same(same)] : []),
      racePrepText.thirdRun.after,
    ]),
  };
}

/** The way back to strength twice a week, once no running race is ahead, or undefined. Who runs a lot has three runs for a
 * shorter race too, so every distance counts, and so does the race of this plan while it has no date yet. "Rustig aan" asks for no more. */
export function moreStrengthChange(facts: ThirdRunFacts): ThirdRunChange | undefined {
  const { settings, templates, today, goals } = facts;
  const shape = shapeNow(facts);
  const byId = new Map(templates.map((t) => [t.id, t]));
  if (!shape || settings.direction === 'easy' || !mayPropose(today, settings.illnessEpisodes) || !byId.has(LEGS) || !byId.has(UPPER)) return undefined;
  const runs = WEEK_SHAPE_CARDIO.filter((id) => id in shape.days);
  const strength = strengthOf(shape, facts);
  if (runs.length !== 3 || strength.length !== 1 || strength[0] !== WHOLE) return undefined;
  const races = runRaces(goals);
  if (goals.some((g) => goalKindOf(g) === 'run_race' && ((isWish(g) && g.id === shape.thirdRunFor) || (g.status === 'active' && g.targetDate > addDays(today, -DAYS_AFTER_RACE))))) return undefined;
  const last = races.filter((g) => (g.targetDate ?? '') <= today).at(-1);
  if (last?.targetDate && last.targetDate > addDays(today, -DAYS_AFTER_RACE)) return undefined;

  const { [HILLS]: hillDay, [WHOLE]: legDay, ...days } = shape.days;
  const { thirdRunFor, ...kept } = shape;
  const left: WeekShape = { ...kept, days: { ...days, [LEGS]: legDay } };
  const options = daysFor(UPPER, homeOf(templates, UPPER, 2), shape, left, templates, settings.restDay);
  const on = options.at(0);
  if (!on) return undefined;
  const { items: startItems, dates, same } = itemsFor({
    options, id: UPPER, easyWas: days[EASY], becomes: [WHOLE, LEGS],
    // The hills on whatever day they stand. Toward a race they can have become another hard run, and in calm weeks a recovery run.
    goes: (week, monday) => week.find((s) => s.templateId === HILLS || s.templateId === DESCENT)
      ?? week.find((s) => { const t = byId.get(s.templateId); return s.scheduledDate === addDays(monday, hillDay - 1) && !!t && (hasRole(t, 'hard_run') || t.id === CALM); }),
    done: (week) => week.filter((s) => byId.get(s.templateId)?.type === 'strength').length >= 2,
    reason: inDutch(() => wholeBodyText.back.reason),
  }, facts);
  const first = dates.at(0);
  if (!first) return undefined;
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const monday = mondayOfWeek(first);
  return {
    // Not the last race: closing or archiving one takes its date, and the question would come back.
    about: thirdRunFor ?? 'no-race',
    settings: { weekShape: { ...left, days: { ...left.days, [EASY]: on.easy, [UPPER]: on.comes } } },
    strengthBlock: { sessionsPerWeek: 2, keepFirst: [LEGS], ids: { templateIds: [LEGS, UPPER], splitType: 'upper_lower' } },
    startItems,
    lines: inDutch(() => [
      wholeBodyText.back.from(nameOf(UPPER), weekdayLongNL(addDays(monday, on.comes - 1)), formatDateNL(monday)),
      wholeBodyText.back.legs(nameOf(WHOLE), nameOf(LEGS)),
      wholeBodyText.back.run(weekdayLongNL(startItems.find((i) => i.action === 'remove')?.fromDate ?? addDays(monday, hillDay - 1))),
      ...(on.easy !== days[EASY] ? [racePrepText.thirdRun.easy(weekdayLongNL(addDays(monday, on.easy - 1)))] : []),
      ...(same > 0 ? [wholeBodyText.back.same(same)] : []),
    ]),
  };
}

interface WeekChange {
  options: NewDays[];
  /** The training that comes, its short length for the first weeks, and the one it comes in place of. */
  id: string;
  short?: number;
  goes: (week: readonly PlannedSession[], monday: string) => PlannedSession | undefined;
  /** The strength training that becomes another one on its own day. */
  becomes: [from: string, to: string];
  easyWas: number;
  /** A week that is there already. */
  done: (week: readonly PlannedSession[]) => boolean;
  reason: string;
}

// The change in the rows of the plan, from next week. A row you fixed or did stays, and so does its whole week, a week in
// which a day is no day to train or already holds something else, and one that is there already. Without a lock, so the
// build-up toward a race still shapes a run. `dates` are the days of the training that comes, `same` the weeks before
// `raceWeek`, or all of them, that stay as they are.
function itemsFor(change: WeekChange, { settings, goals, logs, templates, planned: sessions, today }: ThirdRunFacts, raceWeek = '9999-12-31'): { items: PlanChangeItem[]; dates: string[]; same: number } {
  const rules = dayRules({ today, leave: settings.leavePeriods, illness: settings.illnessEpisodes });
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const byId = new Map(templates.map((t) => [t.id, t]));
  const from = addDays(mondayOfWeek(today), 7);
  const base = { restore: true, reason: change.reason, generatedBy: ['engine/running/thirdRun.ts'] };
  const free = (s: PlannedSession) => s.status === 'planned' && lockLevel(s, logged, today) === 3;
  // The week of any race and the week after it stay as they are.
  const raceWeeks = new Set(goals.flatMap((g) => (g.status === 'active' && g.targetDate ? [mondayOfWeek(g.targetDate), addDays(mondayOfWeek(g.targetDate), 7)] : [])));
  const tests = sessions.filter((s) => { const t = byId.get(s.templateId); return s.status !== 'skipped' && !!t && isTestOrRace(t); }).map((s) => s.scheduledDate);
  const items: PlanChangeItem[] = [];
  const dates: string[] = [];
  let same = 0;
  const trainings = sessions.filter((s) => s.status !== 'skipped' && s.scheduledDate >= from && byId.get(s.templateId)?.type !== 'recovery');
  for (const monday of [...new Set(trainings.map((s) => mondayOfWeek(s.scheduledDate)))].sort()) {
    const week = trainings.filter((s) => mondayOfWeek(s.scheduledDate) === monday);
    if (change.done(week)) continue;
    const goes = change.goes(week.filter((s) => free(s) && !s.raceEase), monday);
    const turns = week.find((s) => s.templateId === change.becomes[0] && free(s) && !s.raceEase);
    const easyWas = addDays(monday, change.easyWas - 1);
    const others = week.filter((s) => s !== goes);
    const place = change.options.map((o) => {
      const [comes, easy] = [o.comes, o.easy].map((d) => addDays(monday, d - 1));
      return { comes, easy, moves: easy === easyWas ? [] : others.filter((s) => s !== turns && s.scheduledDate === easyWas) };
    }).find(({ comes, easy, moves }) => {
      const blocked = (date: string) => rules.holds(date, 'off', 'trek', 'light') || rules.ill(date) || others.some((o) => o.scheduledDate === date && !moves.includes(o));
      // A hard run never comes beside a test or race.
      if (change.id === HILLS && tests.some((d) => Math.abs(daysBetween(d, comes)) <= 1)) return false;
      return moves.length <= 1 && moves.every(free) && !blocked(comes) && (moves.length === 0 || !blocked(easy));
    });
    if (!goes || !turns || raceWeeks.has(monday) || !place) {
      if (monday < raceWeek) same++;
      continue;
    }
    const { comes, easy, moves } = place;
    dates.push(comes);
    items.push(
      ...moves.map((o) => ({ ...base, action: 'move' as const, plannedSessionId: o.id, fromDate: o.scheduledDate, toDate: easy })),
      { ...base, action: 'move', plannedSessionId: turns.id, fromDate: turns.scheduledDate, toDate: turns.scheduledDate, templateId: change.becomes[1] },
      { ...base, action: 'remove', discard: true, plannedSessionId: goes.id, fromDate: goes.scheduledDate },
      { ...base, action: 'add', newSessionDraft: { templateId: change.id, scheduledDate: comes, weekStartDate: monday }, ...(dates.length <= SHORT_WEEKS && change.short ? { plannedMinutes: change.short } : {}) },
    );
  }
  return { items, dates, same };
}
