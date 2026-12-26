// Whether a plan makes you ready for a race or a trek: the longest training it holds before the day, beside what is
// enough for it. The proposal of a goal says it when that stays short, and the proposal of a holiday or a calmer return
// says it when the plan gets there no longer. It informs: the goal and its day are yours. Pure.
// Decision: ascend-admin/docs/decisions/2026-12-24-say-when-the-plan-does-not-get-there.md.

import type { TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import { ladderText } from '../../text/ladder';
import { inDutch } from '../../text/language';
import { addDays } from '../../utils/dates';
import { MOUNTAIN_KINDS } from '../forge/muscles/mountainMuscles';
import { programEndDate } from '../planning/programLayout';
import { plannedMinutesOf, recentSessionMaxima, withDurationScope, withFixedMinutesOf, withRecentMaxima } from '../planning/substitutions';
import { hasRole } from '../planning/templateRoles';
import { logSport, templateSport } from '../history/sports';
import type { RoadPlan } from '../running/runRoad';
import { goalDetailsOf, goalKindOf } from './goalLabels';
import { enoughMinutes, kmShare, longestFor } from './goalRunway';

export interface Reach {
  /** The longest training before the day, in minutes: done lately or still ahead. */
  longest: number;
  enough: number;
}

// As far back as the limit on the longest training looks.
const MONTH = 30;

// The minutes of every training of this sport when you do them all, each measured on its own day. Week does so for runs
// only (planning/trainedAhead.ts), and shows whoever never logged one the plan itself.
function asTrained({ program, templates, sessions, scope }: RoadPlan, sport: 'running' | 'hiking', logs: readonly SessionLog[], today: string): number[] {
  const ofSport = new Map(templates.filter((t) => templateSport(t) === sport && !hasRole(t, 'race')).map((t) => [t.id, t]));
  const done: { templateId: string; completedDate: string; durationMinutes: number }[] = logs.filter((l) => logSport(l) === sport);
  const rows = sessions.flatMap((s) => { const template = ofSport.get(s.templateId); return template ? [{ ...s, template }] : []; }).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  return withDurationScope(scope, () => withFixedMinutesOf(rows, () => rows.map((s) => {
    // After a month without this training the last one before it still counts, or a longer break would look better than a short one.
    const last = done.filter((d) => d.templateId === s.templateId && d.completedDate < s.scheduledDate).sort((a, b) => a.completedDate.localeCompare(b.completedDate)).at(-1);
    const lately = last && last.completedDate < addDays(s.scheduledDate, -MONTH) ? [...done, { ...last, completedDate: s.scheduledDate }] : done;
    const minutes = withRecentMaxima({ ...recentSessionMaxima(lately, s.scheduledDate), today }, () => plannedMinutesOf(s, s.template, program));
    done.push({ templateId: s.templateId, completedDate: s.scheduledDate, durationMinutes: minutes });
    return minutes;
  })));
}

// The minutes the plan itself shows for them.
function asShown({ program, templates, sessions, scope }: RoadPlan, sport: 'running' | 'hiking'): number[] {
  const ofSport = new Map(templates.filter((t) => templateSport(t) === sport && !hasRole(t, 'race')).map((t) => [t.id, t]));
  return withDurationScope(scope, () => withFixedMinutesOf([...sessions], () => sessions.flatMap((s) => { const t = ofSport.get(s.templateId); return t ? [plannedMinutesOf(s, t, program)] : []; })));
}

/** `shown`: the minutes of the plan as the screen of the goal draws them, so the two never name another number. Undefined for a goal without a day ahead, for a kind that has no build-up, and for a plan that holds no such training. */
export function planReach(goal: TrainingGoal, plan: RoadPlan, logs: readonly SessionLog[], today: string, shown = false): Reach | undefined {
  const kind = goalKindOf(goal);
  const date = goal.targetDate;
  if (!kind || !date || date <= today || goal.status !== 'active') return undefined;
  // Rows that stop before the day say nothing about how far you get.
  if (!plan.program || date > (plan.program.planEnd ?? programEndDate(plan.program))) return undefined;
  const lately = longestFor(kind, logs, today);
  // Far enough already, in fewer minutes.
  if (kind === 'run_race' && kmShare(goalDetailsOf(goal), lately) >= 1) return undefined;
  const enough = enoughMinutes(kind, goalDetailsOf(goal), goal.requirements);
  if (enough === undefined) return undefined;
  const sessions = plan.sessions.filter((s) => s.scheduledDate >= today && s.scheduledDate < date && s.status !== 'skipped');
  const sport = MOUNTAIN_KINDS.has(kind) ? 'hiking' : 'running';
  const ahead = shown ? asShown({ ...plan, sessions }, sport) : asTrained({ ...plan, sessions }, sport, logs, today);
  if (ahead.length === 0) return undefined;
  return { longest: Math.max(...ahead, lately?.minutes ?? 0), enough };
}

const isShort = (r: Reach): boolean => r.longest < r.enough;

function reachText(goal: TrainingGoal, longest: number): string {
  const kind = goalKindOf(goal);
  if (kind === 'run_race') return ladderText.raceTooSoon(longest);
  return kind === 'trek_hut' || kind === 'trek_tent' ? ladderText.trekTooSoon(longest) : ladderText.dayTooSoon(longest);
}

/** For the proposal of the goal itself. Dutch, as the lines of a proposal are. */
export const reachLine = (goal: TrainingGoal, after: Reach | undefined): string[] => (after && isShort(after) ? inDutch(() => [reachText(goal, after.longest)]) : []);

// A few minutes less toward a goal that was out of reach already is no news.
const NEWS = 0.9;

/** For a change that is about something else: only when the plan gets less far than before it, with the goal it is about. */
export function reachLostLine(goal: TrainingGoal, before: Reach | undefined, after: Reach | undefined): string[] {
  if (!before || !after || !isShort(after) || after.longest >= (isShort(before) ? before.longest * NEWS : before.enough)) return [];
  return namedReachLine(goal, after);
}

/** With the name of the goal, for a proposal that is about something else. */
export const namedReachLine = (goal: TrainingGoal, after: Reach | undefined): string[] => reachLine(goal, after).map((line) => `${goal.name}: ${line.charAt(0).toLowerCase()}${line.slice(1)}`);
