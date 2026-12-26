import { useAppData } from '../../../state/AppDataContext';
import type { GoalKindId, TrainingGoal } from '../../../models/goals';
import type { HorizonChangeInput } from '../../../storage/planning/horizonPlan';
import { PROPOSAL_LINE } from '../../../data/proposalLine';
import { goalKindOf } from '../../../engine/goals/goalLabels';
import { marathonSettingsFor } from '../../../engine/goals/goalList';
import { goalCreatedExplanation } from '../../../engine/goals/raceGoalText';
import { WISH_ADD_LINE } from '../../../engine/goals/wishGoal';
import { beginnerStart, goalNeedsAnswer, hikesJoin } from '../../../engine/planning/beginnerQuestion';
import { hasOwnDay, raceLadderOf } from '../../../engine/running/ladderRaces';
import { shortStartFor } from '../../../engine/running/ownRunStart';
import { goalsText } from '../../../text/goals';
import { inDutch } from '../../../text/language';
import { ladderText } from '../../../text/ladder';
import { wishLine } from './goalText';

/** What a new or a changed goal asks of the planning, the same for the form and for the screen of a race. */
export function useGoalInputs(today: string) {
  const { trainingGoals, goalMilestones, program, settings, sessionLogs, templates, declinedAdviceIds } = useAppData();
  // A race or a trek that comes into the plan asks first whether you are a beginner. After a yes the proposal has the ladder.
  const planFacts = { settings, goals: trainingGoals, logs: sessionLogs, templates, today, milestones: goalMilestones, program };
  const asksBeginner = (was?: TrainingGoal) => (kind: GoalKindId, dated: boolean) => goalNeedsAnswer({ ...planFacts, kind, dated, was });
  const calmFor = (goal: TrainingGoal, beginner: boolean | undefined, was?: TrainingGoal) => {
    const facts = { ...planFacts, route: { changed: [goal], stored: trainingGoals, declined: (id: string) => declinedAdviceIds.has(id) } };
    return beginner ? beginnerStart({ ...facts, goals: [...trainingGoals.filter((g) => g.id !== goal.id), goal] }) : hikesJoin({ ...facts, goal, was });
  };

  const newGoalInput = (draft: TrainingGoal, beginner: boolean | undefined): HorizonChangeInput => {
    const calm = calmFor(draft, beginner);
    const after = { ...settings, ...calm?.settings };
    const ownRun = shortStartFor(draft, { program, logs: sessionLogs, today, ladder: !!raceLadderOf(after, [...trainingGoals, draft], sessionLogs, today) });
    return {
      title: goalsText.change.title(draft.name),
      why: goalsText.change.whyNew,
      explanation: `${wishLine(draft, settings) ? `${WISH_ADD_LINE} ` : ''}${goalCreatedExplanation(draft, trainingGoals, goalMilestones, today, raceLadderOf(after, [...trainingGoals, draft], sessionLogs, today), hasOwnDay(goalKindOf(draft), after))}`,
      trigger: 'goal_created',
      goals: [draft],
      ...(ownRun && program ? { program: { ...program, ownRun } } : {}),
      ...(calm ? { settings: calm.settings } : {}),
      ...(calm || ownRun ? { notes: [...(calm?.lines ?? []), ...(ownRun ? inDutch(() => [ladderText.running.unknownRace]) : [])] } : {}),
    };
  };
  const changedGoalInput = (was: TrainingGoal, next: TrainingGoal, beginner: boolean | undefined): HorizonChangeInput => {
    const calm = calmFor(next, beginner, was);
    const marathon = marathonSettingsFor(was, next);
    return {
      title: goalsText.change.title(next.name),
      why: goalsText.change.whyEdit,
      explanation: goalsText.change.edit(PROPOSAL_LINE),
      trigger: 'goal_changed',
      goals: [next],
      ...(marathon || calm ? { settings: { ...marathon, ...calm?.settings } } : {}),
      ...(calm ? { notes: calm.lines } : {}),
    };
  };

  const ownDay = (kind: GoalKindId, beginner: boolean | undefined) => hasOwnDay(kind, beginner ? { calmStart: today, calmLadder: 'gentle' } : settings);

  return { asksBeginner, ownDay, newGoalInput, changedGoalInput };
}
