// Why this training is what it is: per question a picture with the person's own numbers and the rule behind it. A sentence
// only claims what the numbers of this day show, so when the plan asks more than the rule, that is what it says.
// Pure; the rules are in data/scheduleRules.ts.

import { markOf, type RuleId, type WhyMark } from '../../../data/scheduleRules';
import type { Program } from '../../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { whyText as text } from '../../../text/why';
import { addDays, daysBetween, isoWeekday, mondayOfWeek, weekdayLongNL } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { buildWorkoutPlan } from '../../forge/session/workoutPlan';
import { templateSport } from '../../history/sports';
import { progressionTarget } from '../../planning/programProgression';
import { hasRole, idHasRole, isTestOrRace } from '../../planning/templateRoles';
import { isLegHeavyTemplate } from '../../planning/scheduler';
import { isHikeLog, isRunLog } from '../../running/backToRunning';
import { plannedRowMinutes } from '../../week/weekRow';

interface WhyBar { date: string; value: number; now: boolean; ahead: boolean }
export type WhyTone = 'run' | 'easy' | 'hard' | 'strength' | 'hike' | 'other';
interface WhyBlock { tone: WhyTone; minutes: number; now: boolean }

export type WhyPicture =
  | { kind: 'growth'; unit: 'min' | 'm' | 'kg'; bars: WhyBar[]; limit?: number }
  | { kind: 'split'; parts: { tone: WhyTone; minutes: number }[] }
  | { kind: 'pieces'; pieces: { seconds: number; intensity: number }[] }
  | { kind: 'week'; days: WhyBlock[][]; today: number; heavyDay?: number };

/** How a length came about, for the screen that follows the number back to the research. */
interface WhyOrigin { longest: number; limit: number; minutes: number; ahead: boolean }

export interface WhyQuestion {
  id: 'length' | 'blocks' | 'effort' | 'descent' | 'pack' | 'strength' | 'day';
  rule: RuleId;
  mark: WhyMark;
  ask: string;
  say: string;
  picture: WhyPicture;
  origin?: WhyOrigin;
}

export interface WhyInput {
  template: SessionTemplate;
  date: string;
  today: string;
  minutes: number;
  program: Program | null | undefined;
  sessions: readonly PlannedSession[];
  sessionId?: string;
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  /** The race whose taper this day lies in. */
  taperRace?: string;
  /** An accepted return after illness or a break lowers this day. */
  returning?: 'illness' | 'break';
  /** The days of running races: no measure for the next run. */
  raceDates?: ReadonlySet<string>;
  /** A trek is among the goals. */
  trek?: boolean;
}

const WINDOW_DAYS = 30;
const BARS = 4;
// The planner's own limit (SESSION_SPIKE_LIMIT), which it rounds to five minutes: that alone can pass it by a little.
const SPIKE = 1.1;
const ROUNDING = 3;
// Below this share of your longest run the limit says nothing about the length.
const NEAR_LONGEST = 0.9;
// The same border as a plan that is "mostly easy".
const MOSTLY = 0.7;
const HARD_FROM = 3;

interface Done { date: string; minutes: number; templateId: string; ahead: boolean }
// `date` is the day it was done on, or the day it is planned on.
interface Row { session: PlannedSession; template: SessionTemplate; date: string; done: boolean }

// Without the trainings that passed and were never done: those are no part of the week you really have.
function plannedRows(input: WhyInput): Row[] {
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const logs = new Map(input.logs.map((l) => [l.plannedSessionId, l]));
  return input.sessions.flatMap((session) => {
    const template = byId.get(session.templateId);
    if (!template || session.status === 'skipped' || template.type === 'recovery') return [];
    const log = logs.get(session.id);
    if (!log && session.scheduledDate < input.today) return [];
    return [{ session, template, date: log?.completedDate ?? session.scheduledDate, done: !!log }];
  });
}

const isOwn = (input: WhyInput, r: Row) => (input.sessionId ? r.session.id === input.sessionId : r.template.id === input.template.id && r.date === input.date);
const minutesOf = ({ session, template }: Row, program: WhyInput['program']) => Math.round(plannedRowMinutes(session, template, program));

// What was done before this day, and for a day ahead also what the plan has until then.
function before(input: WhyInput, rows: readonly Row[], sport: 'running' | 'hiking'): Done[] {
  const { date, logs } = input;
  const isSport = sport === 'running' ? isRunLog : isHikeLog;
  const done = logs
    .filter((l) => l.completedDate < date && l.durationMinutes > 0 && isSport(l) && !idHasRole(l.templateId, 'race') && !input.raceDates?.has(l.completedDate))
    .map((l) => ({ date: l.completedDate, minutes: Math.round(l.durationMinutes), templateId: l.templateId, ahead: false }));
  const ahead = rows
    .filter((r) => !r.done && r.date < date && templateSport(r.template) === sport && !hasRole(r.template, 'race'))
    .map((r) => ({ date: r.date, minutes: minutesOf(r, input.program), templateId: r.template.id, ahead: true }));
  return [...done, ...ahead].sort((a, b) => (a.date < b.date ? -1 : 1));
}

// The same training over the weeks when that holds your longest run, or else your last runs of any kind with it.
function runsToShow(runs: readonly Done[], recent: readonly Done[], templateId: string, longest: number): Done[] {
  const own = runs.filter((r) => r.templateId === templateId).slice(-BARS);
  if (own.length > 1 && own.some((r) => r.minutes === longest)) return own;
  const last = recent.slice(-BARS);
  if (last.length === 0 || last.some((r) => r.minutes === longest)) return last;
  return [...recent.filter((r) => r.minutes === longest).slice(-1), ...last.slice(1 - BARS)];
}

const withNow = (bars: readonly Done[], date: string, value: number): WhyBar[] => [
  ...bars.slice(-BARS).map((b) => ({ date: b.date, value: b.minutes, now: false, ahead: b.ahead })),
  { date, value, now: true, ahead: false },
];

// With little behind you the picture shows where it goes.
const withNext = (bars: readonly WhyBar[], later: readonly WhyBar[]): WhyBar[] => [...bars, ...later.slice(0, Math.max(0, BARS + 1 - bars.length))];

function runLength(input: WhyInput, rows: readonly Row[]): WhyQuestion {
  const { template, date, minutes } = input;
  const runs = before(input, rows, 'running');
  const recent = runs.filter((r) => r.date >= addDays(date, -WINDOW_DAYS));
  const longest = Math.max(0, ...recent.map((r) => r.minutes));
  const bars = withNow(runsToShow(runs, recent, template.id, longest), date, minutes);
  const ahead = !recent.some((r) => !r.ahead && r.minutes === longest);
  const limit = Math.floor(longest * SPIKE + 1e-9);
  const ask = text.ask.length(minutes);
  const make = (rule: RuleId, say: string, more: { limit?: number; origin?: WhyOrigin; mark?: WhyMark } = {}): WhyQuestion => ({
    id: 'length', rule, mark: more.mark ?? markOf(rule), ask, say,
    picture: { kind: 'growth', unit: 'min', bars, ...(more.limit ? { limit: more.limit } : {}) },
    ...(more.origin ? { origin: more.origin } : {}),
  });
  if (hasRole(template, 'start_only')) return make('firstRuns', text.length.firstRuns);
  // The easing is the reason only when this same training is shorter than it was.
  const usual = Math.max(0, ...recent.filter((r) => r.templateId === template.id).map((r) => r.minutes));
  if (input.taperRace && minutes < usual) return make('taper', text.length.taper(daysBetween(date, input.taperRace)));
  // The signs to stop at come first after an illness, with your limit in the picture when the run is longer than you did.
  if (input.returning === 'illness') return make('afterBreak', text.length.afterIllness, minutes > longest && longest > 0 ? { limit } : {});
  // A run longer than any of the last weeks is no gentle return, whatever the plan calls it.
  if (input.returning && (longest === 0 || minutes <= longest)) return make('afterBreak', text.length.returning);
  if (longest === 0) return make('exactLength', text.length.noRuns);
  if (minutes > limit) return make('longestRun', minutes - limit < ROUNDING ? text.length.rounded(longest, limit, ahead) : text.length.above(longest, limit, ahead), { limit, mark: 'choice' });
  if (minutes < longest * NEAR_LONGEST) return make('exactLength', text.length.within(longest, ahead));
  return make('longestRun', minutes > longest ? text.length.under(longest, ahead) : text.length.notLonger(longest, ahead), { limit, origin: { longest, limit, minutes, ahead } });
}

function hikeLength(input: WhyInput, rows: readonly Row[]): WhyQuestion {
  const { template, date, minutes, program } = input;
  const hikes = before(input, rows, 'hiking').filter((h) => h.templateId === template.id);
  const later = rows.filter((r) => r.template.id === template.id && r.date > date)
    .map((r) => ({ date: r.date, value: minutesOf(r, program), now: false, ahead: true }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const earlier = withNow(hikes, date, minutes);
  const bars = withNext(earlier, later);
  const last = hikes.at(-1)?.minutes;
  const grows = last === undefined ? bars.some((b) => b.value > minutes) : minutes > last;
  return {
    id: 'length', rule: 'hikeLength', mark: markOf('hikeLength'), ask: text.ask.length(minutes), say: grows ? text.length.hike : last === undefined ? text.length.hikeFirst : text.length.hikeSteady,
    picture: { kind: 'growth', unit: 'min', bars },
  };
}

const weekRows = (input: WhyInput, rows: readonly Row[]) => {
  const monday = mondayOfWeek(input.date);
  return rows.filter((r) => mondayOfWeek(r.date) === monday);
};

/** The easy and the hard minutes of the runs in this week, as the plan means them. None in a week with a race. */
function effort(input: WhyInput, rows: readonly Row[]): WhyQuestion | undefined {
  const { template, date, program } = input;
  let easy = 0;
  let hard = 0;
  const week = weekRows(input, rows);
  const monday = mondayOfWeek(date);
  if (week.some((r) => hasRole(r.template, 'race')) || [...(input.raceDates ?? [])].some((d) => mondayOfWeek(d) === monday)) return undefined;
  for (const r of week) {
    if (templateSport(r.template) !== 'running') continue;
    const plan = buildWorkoutPlan(r.template, r.session.scheduledDate, program);
    if (!plan) easy += minutesOf(r, program);
    for (const s of plan?.timeline ?? []) {
      if (s.intensity >= HARD_FROM) hard += s.seconds / 60;
      else easy += s.seconds / 60;
    }
  }
  const parts = ([{ tone: 'easy', minutes: Math.round(easy) }, { tone: 'hard', minutes: Math.round(hard) }] as const).filter((p) => p.minutes > 0);
  if (parts.length === 0) return undefined;
  const own = buildWorkoutPlan(template, date, program)?.timeline.some((s) => s.intensity >= HARD_FROM) ?? false;
  const mostly = easy / (easy + hard) >= MOSTLY;
  return {
    id: 'effort', rule: 'mostlyEasy', mark: mostly ? markOf('mostlyEasy') : 'choice', ask: own ? text.ask.hard : text.ask.easy,
    say: hard < 1 ? text.effort.allEasy : mostly ? (own ? text.effort.oneHard : text.effort.mostlyEasy) : text.effort.muchHard,
    picture: { kind: 'split', parts: [...parts] },
  };
}

function blocks(input: WhyInput): WhyQuestion | undefined {
  const { template, date, program } = input;
  const plan = buildWorkoutPlan(template, date, program);
  const work = plan?.items.flatMap((it) => ('repeat' in it && it.steps.some((s) => s.kind !== 'work') ? it.steps.filter((s) => s.kind === 'work').map((s) => ({ times: it.repeat, seconds: s.seconds })) : []))[0];
  if (!plan || !work) return undefined;
  const rule: RuleId = hasRole(template, 'blocks') && hasRole(template, 'hard_effort') ? 'intervals' : 'blocks';
  return {
    id: 'blocks', rule, mark: markOf(rule), ask: text.ask.blocks(work.times, work.seconds), say: rule === 'intervals' ? text.blocks.intervals : text.blocks.other,
    picture: { kind: 'pieces', pieces: plan.timeline.map((s) => ({ seconds: s.seconds, intensity: s.intensity })) },
  };
}

// What the plan asks of the same training over the weeks: metres or the weight of the pack.
function overWeeks(input: WhyInput, rows: readonly Row[], field: 'elevationGainM' | 'backpackKg'): WhyBar[] {
  const asked = (date: string) => progressionTarget(input.template, input.program, date)?.step[field] ?? 0;
  const own = asked(input.date);
  if (own <= 0) return [];
  const same = rows
    .filter((r) => r.template.id === input.template.id && r.date !== input.date)
    .map((r) => ({ date: r.date, value: asked(r.session.scheduledDate), now: false, ahead: !r.done }))
    .filter((r) => r.value > 0)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return withNext([...same.filter((r) => r.date < input.date).slice(-BARS), { date: input.date, value: own, now: true, ahead: false }], same.filter((r) => r.date > input.date));
}

function descent(input: WhyInput, rows: readonly Row[]): WhyQuestion | undefined {
  const bars = overWeeks(input, rows, 'elevationGainM');
  if (!input.trek || bars.length === 0) return undefined;
  return { id: 'descent', rule: 'descent', mark: markOf('descent'), ask: text.ask.descent, say: text.descent, picture: { kind: 'growth', unit: 'm', bars } };
}

function pack(input: WhyInput, rows: readonly Row[]): WhyQuestion | undefined {
  const bars = overWeeks(input, rows, 'backpackKg');
  const kg = bars.find((b) => b.now)?.value;
  if (!kg) return undefined;
  return { id: 'pack', rule: 'pack', mark: markOf('pack'), ask: text.ask.pack(formatNumberNL(kg, 1)), say: text.pack, picture: { kind: 'growth', unit: 'kg', bars } };
}

const MOVES = new Set(['running', 'hiking', 'cycling']);
function strength(input: WhyInput, rows: readonly Row[]): WhyQuestion | undefined {
  const week = weekRows(input, rows);
  const sum = (of: (t: SessionTemplate) => boolean) => week.filter((r) => of(r.template)).reduce((n, r) => n + minutesOf(r, input.program), 0);
  const lifting = sum((t) => t.type === 'strength');
  const running = sum((t) => templateSport(t) === 'running');
  if (lifting === 0 || running === 0) return undefined;
  return {
    id: 'strength', rule: 'besideStrength', mark: markOf('besideStrength'), ask: text.ask.strength, say: text.strength,
    picture: { kind: 'split', parts: [{ tone: 'strength', minutes: lifting }, { tone: 'run', minutes: running }] },
  };
}

function toneOf(t: SessionTemplate): WhyTone {
  if (t.type === 'strength') return 'strength';
  const sport = templateSport(t);
  if (sport === 'running') return hasRole(t, 'hard_run') || hasRole(t, 'hard_load') || isTestOrRace(t) ? 'hard' : 'easy';
  return sport === 'hiking' ? 'hike' : 'other';
}

// Days since the last heavy leg training before this one, up to six. A day that passed counts only when it was done.
function sinceHeavyLegs(input: WhyInput, rows: readonly Row[]): number | undefined {
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const heavy = (t: SessionTemplate | undefined) => !!t && isHeavyLegs(t);
  const days = [
    ...input.logs.filter((l) => heavy(byId.get(l.templateId))).map((l) => l.completedDate),
    ...rows.filter((r) => !r.done && heavy(r.template)).map((r) => r.date),
  ].map((d) => daysBetween(d, input.date)).filter((n) => n > 0 && n <= 6);
  return days.length > 0 ? Math.min(...days) : undefined;
}

const isHeavyLegs = (t: SessionTemplate) => t.type === 'strength' && isLegHeavyTemplate(t);
const isLongOrHard = (t: SessionTemplate) => !!templateSport(t) && (hasRole(t, 'long') || toneOf(t) === 'hard');

// Heavy legs and a long or hard run ask for two days between them, so the days around it are not free then. Two demanding
// runs after each other can stand together on purpose.
function closeBy(input: WhyInput, rows: readonly Row[]): { what: 'legs' | 'run'; sameDay: boolean } | undefined {
  const legs = isHeavyLegs(input.template);
  if (!legs && !isLongOrHard(input.template)) return undefined;
  const days = rows
    .filter((r) => !isOwn(input, r) && (legs ? isLongOrHard(r.template) : isHeavyLegs(r.template)))
    .map((r) => daysBetween(input.date, r.date))
    // Heavy legs in the days before have their own sentence.
    .filter((n) => n <= 2 && n >= (legs ? -2 : 0));
  return days.length > 0 ? { what: legs ? 'run' : 'legs', sameDay: days.includes(0) } : undefined;
}

function day(input: WhyInput, rows: readonly Row[]): WhyQuestion {
  const days: WhyBlock[][] = Array.from({ length: 7 }, () => []);
  for (const r of weekRows(input, rows)) {
    days[isoWeekday(r.date) - 1].push({ tone: toneOf(r.template), minutes: minutesOf(r, input.program), now: isOwn(input, r) });
  }
  const today = isoWeekday(input.date) - 1;
  const onLegs = MOVES.has(templateSport(input.template) ?? '');
  const near = closeBy(input, rows);
  const since = onLegs ? sinceHeavyLegs(input, rows) : undefined;
  return {
    id: 'day', rule: 'day', mark: markOf('day'), ask: text.ask.day(weekdayLongNL(input.date)),
    say: near ? (near.sameDay ? text.day.sameDay(near.what) : text.day.near(near.what)) : since === undefined ? text.day.free : since === 1 ? text.day.legsYesterday : text.day.legsBefore(since),
    picture: { kind: 'week', days, today, ...(!near && since !== undefined && since <= today ? { heavyDay: today - since } : {}) },
  };
}

/** Undefined for rest, a test, a race and a sport without a rule in the register: then there is nothing true to say. */
export function whyTraining(input: WhyInput): WhyQuestion[] | undefined {
  const { template } = input;
  if (template.type === 'recovery' || isTestOrRace(template)) return undefined;
  const rows = plannedRows(input);
  const ordered = (list: (WhyQuestion | undefined)[]) => list.filter((q): q is WhyQuestion => !!q);
  if (template.type === 'strength') {
    const beside = strength(input, rows);
    return beside && [beside, day(input, rows)];
  }
  const sport = templateSport(template);
  if (sport === 'running') return ordered([runLength(input, rows), blocks(input), effort(input, rows), day(input, rows)]);
  if (sport === 'hiking') return ordered([hikeLength(input, rows), descent(input, rows), pack(input, rows), day(input, rows)]);
  return undefined;
}
