import type { TrainingGoal } from '../../models/goals';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { goalDetailsOf, goalKindOf } from '../../engine/goals/goalLabels';
import { goalRunway, longestFor } from '../../engine/goals/goalRunway';
import { namedReachLine, planReach, reachLine, reachLostLine } from '../../engine/goals/planReach';
import type { DurationScope } from '../../engine/planning/substitutions';
import type { HorizonOverrides, HorizonRun } from '../core/database';
import { carriedOn } from './roadPlan';

interface Asked {
  /** The goals this proposal passes along. */
  goals?: readonly TrainingGoal[];
  /** Its own lines already say that the time is short: the first proposal and the start of a ladder. */
  said: boolean;
  /** A calmer return: the weeks that were missed are over, so the plan before it says nothing about what they cost. */
  afterBreak: boolean;
}

/**
 * What the proposal says when the plan it leaves does not get you ready for a goal. Its own goal is always looked at; another
 * goal only when the plan now gets less far than it did.
 */
export async function planReachNotes(
  { goals: asked = [], said, afterBreak }: Asked,
  before: { goals: readonly TrainingGoal[]; program: Program | undefined; templates: SessionTemplate[]; sessions: PlannedSession[] },
  done: { run: HorizonRun; templates: SessionTemplate[]; overrides: HorizonOverrides },
  preview: (overrides: HorizonOverrides) => Promise<HorizonRun>,
  today: string,
  logs: readonly SessionLog[],
): Promise<string[]> {
  const after = { program: done.run.program, templates: done.templates, sessions: done.run.after, scope: done.overrides.registers as DurationScope | undefined };
  const stored = new Map(before.goals.map((g) => [g.id, g]));
  // Another order, "Alleen volgen" and closing a goal also pass goals along, without anything new about their day.
  const own = asked.filter((g) => asksOther(g, stored.get(g.id)));
  const others = [...before.goals, ...asked].filter((g, i, all) => all.findIndex((x) => x.id === g.id) === i && !own.some((x) => x.id === g.id)).map((g) => asked.find((x) => x.id === g.id) ?? g);
  const reached = async (goal: TrainingGoal, shown = false) => {
    const further = goal.targetDate ? await carriedOn(goal.targetDate, done, preview) : undefined;
    return planReach(goal, further ? { ...after, program: further.program, sessions: further.after } : after, logs, today, shown);
  };
  const several = [...own, ...others].filter((g) => g.status === 'active' && !!g.targetDate && g.targetDate > today).length > 1;
  const lines: string[] = [];
  for (const goal of said ? [] : own) {
    const kind = goalKindOf(goal);
    // The form says it already, with the weeks it takes.
    if (!kind || !goal.targetDate || goalRunway({ kind, details: goalDetailsOf(goal), date: goal.targetDate, today, longest: longestFor(kind, logs, today) })) continue;
    lines.push(...(several ? namedReachLine : reachLine)(goal, await reached(goal, true)));
  }
  for (const goal of others) {
    // A goal you only follow does not steer the plan.
    if (goal.planRole === 'track' || goal.status !== 'active') continue;
    lines.push(...(afterBreak ? namedReachLine(goal, await reached(goal)) : reachLostLine(goal, planReach(goal, before, logs, today), planReach(goal, after, logs, today))));
  }
  return [...new Set(lines)];
}

const content = (g: TrainingGoal): string => JSON.stringify([g.targetDate, goalKindOf(g), goalDetailsOf(g), g.requirements]);
const asksOther = (goal: TrainingGoal, was: TrainingGoal | undefined): boolean => !was || (was.planRole === 'track' && goal.planRole !== 'track') || content(goal) !== content(was);
