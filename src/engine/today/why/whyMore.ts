// The three pictures beside one training: which runs this week has, when climbing matters and two goals together. Pure.

import { markOf, type WhyMark } from '../../../data/scheduleRules';
import type { TrainingGoal } from '../../../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../../../utils/dates';
import type { Program } from '../../../models/program';
import { goalKindOf } from '../../goals/goalLabels';
import { templateSport } from '../../history/sports';
import { isRunLog } from '../../running/backToRunning';
import { plannedRowMinutes } from '../../week/weekRow';

export type RunKind = 'easy' | 'long' | 'tempo' | 'intervals' | 'hills' | 'strides' | 'progression' | 'fartlek' | 'walkJog' | 'test' | 'race';
const KIND_OF: Record<string, RunKind> = {
  tpl_easy_run: 'easy', tpl_recovery_run: 'easy', tpl_long_run: 'long', tpl_tempo_run: 'tempo', tpl_intervals: 'intervals',
  tpl_hill_intervals: 'hills', tpl_hills_descent: 'hills', tpl_hill_easy: 'hills', tpl_strides_run: 'strides',
  tpl_progression_run: 'progression', tpl_fartlek: 'fartlek',
  tpl_walk_jog: 'walkJog', tpl_walk_jog_long: 'walkJog', tpl_test_run: 'test', tpl_race: 'race',
};
const RESEARCHED: readonly RunKind[] = ['easy', 'long', 'intervals'];
const ALL: readonly RunKind[] = ['easy', 'long', 'tempo', 'intervals', 'hills', 'strides', 'progression', 'fartlek'];
// Only in a week that has them: nobody chooses these for variety.
const WHEN_PLANNED: readonly RunKind[] = ['walkJog', 'test', 'race'];

export interface KindRow { kind: RunKind; mark: WhyMark; times: number }

/** Every kind the app knows, those of this week first. `runs` counts all runs of the week, done or still to come. */
export function runKindsOfWeek(date: string, { sessions, logs, templates, today }: { sessions: readonly PlannedSession[]; logs: readonly SessionLog[]; templates: readonly SessionTemplate[]; today: string }): { rows: KindRow[]; runs: number } {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const monday = mondayOfWeek(date);
  const done = new Map(logs.map((l) => [l.plannedSessionId, l.completedDate]));
  const week = sessions.filter((s) => {
    const t = byId.get(s.templateId);
    const day = done.get(s.id) ?? s.scheduledDate;
    if (!t || s.status === 'skipped' || templateSport(t) !== 'running') return false;
    return mondayOfWeek(day) === monday && (day >= today || done.has(s.id));
  });
  const times = (kind: RunKind) => week.filter((s) => KIND_OF[s.templateId] === kind).length;
  const rows = [...ALL, ...WHEN_PLANNED.filter((k) => times(k) > 0)].map((kind) => ({ kind, mark: RESEARCHED.includes(kind) ? markOf('mostlyEasy') : markOf('blocks'), times: times(kind) }));
  return { rows: [...rows.filter((r) => r.times > 0), ...rows.filter((r) => r.times === 0)], runs: week.length };
}

export type ClimbGoal = 'flat' | 'hilly' | 'trek';

const activeAhead = (goals: readonly TrainingGoal[], today: string) =>
  goals.filter((g): g is TrainingGoal & { targetDate: string } => g.status === 'active' && !!g.targetDate && g.targetDate >= today && g.passedDate !== g.targetDate)
    .sort((a, b) => (a.targetDate < b.targetDate ? -1 : 1));

const WALKED = new Set<string | undefined>(['trek_hut', 'trek_tent', 'day_hike', 'mountaineering']);
export const isWalkedGoal = (g: TrainingGoal): boolean => WALKED.has(goalKindOf(g));

/** Which of the three the screen opens on: with a trek ahead the metres in the plan are for that, also before a race. */
export function climbGoalOf(goals: readonly TrainingGoal[], today: string, hike: boolean): ClimbGoal {
  const ahead = activeAhead(goals, today);
  if (hike || ahead.some(isWalkedGoal)) return 'trek';
  return ahead.some((g) => goalKindOf(g) === 'trail') ? 'hilly' : 'flat';
}

export interface GoalsWeek { monday: string; run: number; hike: number; goals: number[] }
export interface TwoGoals {
  goals: { name: string; date: string }[];
  weeks: GoalsWeek[];
  /** The last week the plan has trainings in, when a goal lies after it. */
  planUntil?: string;
  apartWeeks: number;
}

const MOST_WEEKS = 26;

/** Only with two goals ahead, one of them on foot in the mountains and one run: the two that ask for another long day. */
export function twoGoals(input: { goals: readonly TrainingGoal[]; today: string; sessions: readonly PlannedSession[]; logs: readonly SessionLog[]; templates: readonly SessionTemplate[]; program: Program | null | undefined }): TwoGoals | undefined {
  const { today, program } = input;
  const ahead = activeAhead(input.goals, today);
  const run = ahead.find((g) => goalKindOf(g) === 'run_race');
  const walk = ahead.find(isWalkedGoal);
  if (!run || !walk) return undefined;
  const goals = [run, walk].sort((a, b) => (a.targetDate < b.targetDate ? -1 : 1));
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const first = mondayOfWeek(today);
  const count = Math.min(MOST_WEEKS, Math.floor(daysBetween(first, goals[1].targetDate) / 7) + 1);
  const weeks: GoalsWeek[] = Array.from({ length: count }, (_, i) => {
    const monday = addDays(first, i * 7);
    return { monday, run: 0, hike: 0, goals: goals.flatMap((g, n) => (mondayOfWeek(g.targetDate) === monday ? [n] : [])) };
  });
  let last = first;
  const logged = new Map(input.logs.map((l) => [l.plannedSessionId, l]));
  for (const s of input.sessions) {
    const template = byId.get(s.templateId);
    const week = weeks[Math.floor(daysBetween(first, s.scheduledDate) / 7)];
    if (!template || !week || s.scheduledDate < first || s.status === 'skipped' || template.type === 'recovery') continue;
    const monday = mondayOfWeek(s.scheduledDate);
    if (monday > last) last = monday;
    const log = logged.get(s.id);
    const minutes = Math.round(log?.durationMinutes ?? plannedRowMinutes(s, template, program));
    const sport = log && isRunLog(log) ? 'running' : templateSport(template);
    if (sport === 'running') week.run = Math.max(week.run, minutes);
    else if (sport === 'hiking') week.hike = Math.max(week.hike, minutes);
  }
  return {
    goals: goals.map((g) => ({ name: g.name, date: g.targetDate })),
    weeks,
    ...(last < mondayOfWeek(goals[1].targetDate) ? { planUntil: addDays(last, 6) } : {}),
    apartWeeks: Math.floor(daysBetween(goals[0].targetDate, goals[1].targetDate) / 7),
  };
}
