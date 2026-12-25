import { trekGoalText } from '../../../text/trekGoal';
import { kgLabel } from '../../../utils/kg';
import type { GoalConflict } from '../../../engine/goals/goalConflicts';
import type { FixedRaceDay } from '../../../engine/goals/fixedRaceDays';
import type { HorizonChangeInput, HorizonPlan } from '../../../storage/planning/horizonPlan';
import { BOTH_NOTE, followingAdvice, keepingBoth, withRaceAnswer, type RaceAnswer } from '../horizonOutcome';

export interface LiveGoalPlan {
  plan: HorizonPlan;
  /** A race day you fixed that loses its goal. It waits for your answer before Akkoord. */
  races?: FixedRaceDay[];
  /** Your answer about those races. */
  answered?: RaceAnswer;
  /** Goals that come too close together. Until you answer, the plan is the one with your own choice. */
  conflicts?: GoalConflict[];
  /** Your answer about those goals. */
  settled?: ClashAnswer;
}

export type ClashAnswer = 'advice' | 'both';

/** The question an answer belongs to. No sentence: a name in it changes while you type. */
export const clashKey = (conflicts: readonly GoalConflict[]): string => JSON.stringify(conflicts.map((c) => [c.rule, c.firstId, c.secondId, c.goalId, c.gapDays, c.neededDays, c.resolution]));
/** The sum and the suggestion in full. */
export const clashLines = (conflicts: readonly GoalConflict[]): string[] => conflicts.flatMap((c) => [c.message, c.suggestion]);
/** Whether there is something to choose. A collision the app only tells about asks nothing. */
export const clashAsks = (conflicts: readonly GoalConflict[]): boolean => conflicts.some((c) => c.resolution.kind !== 'tell');

export const raceIds = (races: readonly FixedRaceDay[]) => races.map((r) => r.id).join(' ');

/** The same steps as the sheet of a proposal (useHorizonChange.tsx), with the questions on the screen itself. */
export async function liveGoalPlan(input: HorizonChangeInput, replan: (input: HorizonChangeInput) => Promise<HorizonPlan>, answers: { races?: { ids: string; answer: RaceAnswer }; clash?: { about: string; answer: ClashAnswer } }): Promise<LiveGoalPlan> {
  let plan = await replan(input);
  const races = plan.asksRaces;
  // An answer about other races than the ones asked about now does not count.
  const answered = races && answers.races?.ids === raceIds(races) ? answers.races.answer : undefined;
  if (races && !answered) return { plan, races };
  if (answered) plan = await withRaceAnswer(plan, answered, replan);
  const conflicts = plan.conflicts?.length ? plan.conflicts : undefined;
  const settled = conflicts && answers.clash?.about === clashKey(conflicts) ? answers.clash.answer : undefined;
  if (settled === 'both') {
    plan = await keepingBoth(plan, replan);
    plan = { ...plan, notes: [BOTH_NOTE, ...plan.notes] };
  } else if (settled) plan = await followingAdvice(plan, replan);
  // A pack that you change moves the hikes with it, also when no line of the plan says so.
  const pack = plan.hikesChange ? undefined : plan.otherHikes?.pack;
  if (pack) plan = { ...plan, notes: [...plan.notes, trekGoalText.packNote(kgLabel(pack.was), kgLabel(pack.now))] };
  return { plan, ...(races ? { races, answered } : {}), ...(conflicts ? { conflicts, settled } : {}) };
}
