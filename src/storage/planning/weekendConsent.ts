// The approval for the smaller step to the hiking weekends, when it rides along with a proposal about a goal
// (horizonPlan.ts). Only a trek that is new, comes back or gets another day brings it: a name, a label or another order
// says nothing about your hikes. Who said "Liever niet" to it is not asked again.

import type { TrainingGoal } from '../../models/goals';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { withDurationScope, type DurationScope } from '../../engine/planning/substitutions';
import { weekendStepLines, withWeekendStep } from '../../engine/planning/weekendStepOffer';
import { readWeekendStep } from '../../engine/planning/weekendHikes';
import { isMountainGoal } from '../../engine/running/ladderRaces';
import { currentRaceLadder } from '../../engine/today/calmStart';
import { ladderText } from '../../text/ladder';
import { inDutch } from '../../text/language';
import { MetaRepo, SessionLogsRepo, SettingsRepo, TrainingGoalsRepo, type AppSettings } from '../core/database';

interface GoalChange {
  trigger: string;
  goals?: TrainingGoal[];
  program?: Program;
  /** An offer about a trek brings it too, without a goal that changes. */
  weekendsToo?: true;
  firstPlan?: unknown;
  settings?: Partial<AppSettings>;
  notes?: string[];
  sameDays?: string;
}

/** The part of a proposal that is about it. */
export interface WeekendPart {
  /** The notes name a change that no day or length ahead shows, so it is never applied without asking. */
  alwaysAsk?: true;
  /** The hikes ahead change with the route of a trek, or without it: also a change that is stored at once shows its proposal first. */
  hikesChange?: true;
  /** You changed a training by hand and this moves something, maybe because of it: the proposal is always shown first. */
  besideYours?: true;
  /** The proposal added the approval by itself, with a copy of the program in its input. */
  weekendsAdded?: boolean;
}

/**
 * The input of a proposal that is worked out once more after a question. Without the program it added by itself, because the
 * stored one can be newer by then; the new proposal adds it again.
 */
export const inputAgain = <T extends GoalChange>(plan: WeekendPart & { input: T }): T => (plan.weekendsAdded ? { ...plan.input, program: undefined, sameDays: undefined } : plan.input);

export async function withSmallerWeekends<T extends GoalChange>(input: T, program: Program | undefined, today: string): Promise<T> {
  if (input.firstPlan || input.program || !(input.weekendsToo || ((input.trigger === 'goal_created' || input.trigger === 'goal_changed') && input.goals?.length))) return input;
  const [stored, logs, answers] = await Promise.all([TrainingGoalsRepo.getAll(), SessionLogsRepo.getAll(), MetaRepo.get<Record<string, { response?: string }>>('adviceResponses')]);
  const changed = input.goals ?? [];
  const moves = input.weekendsToo || changed.some((g) => {
    const was = stored.find((s) => s.id === g.id);
    return isMountainGoal(g) && !(was && isMountainGoal(was) && was.status === g.status && was.targetDate === g.targetDate);
  });
  if (!moves) return input;
  const goals = [...stored.filter((s) => !changed.some((g) => g.id === s.id)), ...changed];
  const next = withWeekendStep({ goals, logs, program, today, declined: (id) => answers?.[id]?.response === 'declined' });
  return next ? { ...input, program: next } : input;
}

/** What the proposal says about it. Empty without the approval. */
export async function weekendNotes(input: GoalChange, before: Program | undefined, after: { program: Program | null | undefined; planned: readonly PlannedSession[] }, templates: readonly SessionTemplate[], registers: DurationScope | undefined, today: string): Promise<string[]> {
  if (input.firstPlan || !readWeekendStep(input.program) || readWeekendStep(before)) return [];
  const settings = { ...(await SettingsRepo.get()), ...input.settings };
  return withDurationScope(registers, () => weekendStepLines({ settings, templates, today, planned: after.planned }, after.program, registers ? registers.raceLadder ?? undefined : currentRaceLadder()));
}

/** Only the length of the hikes changes, so the proposal must not say that nothing does. */
export const sameDaysLine = (): string => inDutch(() => ladderText.planUpdate.sameDays);
