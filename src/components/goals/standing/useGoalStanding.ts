import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { goalStanding } from '../../../engine/goals/standing/goalStanding';
import { directionWeeks } from '../../../engine/goals/standing/directionWeeks';
import { liftFacts } from '../../../engine/goals/standing/liftsAnswer';
import type { GoalStanding } from '../../../engine/goals/standing/answerTypes';
import { standingGoals } from '../../../engine/goals/standing/standingGoals';
import { awaitsClosing, closingRecoveries } from '../../../engine/goals/goalClosingState';
import { expectedTime } from '../../../engine/goals/runGoalView';
import { goalDetailsOf, goalKindOf } from '../../../engine/goals/goalLabels';
import { standingWarnings } from '../../../engine/goals/standingPage';
import { strengthTrainingOn } from '../../../engine/forge/program/strengthTraining';
import { plannedRestFor, startBudgetsFor } from '../../../engine/week/yourWeek';
import { resolveGapMoments } from '../../../engine/planning/gapMoments';
import { useGoalViews } from '../ascend/useGoalViews';
import type { useStandingData } from './useStandingData';
import { useStrengthViews } from './useStrengthViews';

/** Collects what the one answer of "Je stand" reads. The choice itself is engine/goals/standing/goalStanding.ts. */
export function useGoalStanding(d: ReturnType<typeof useStandingData>): GoalStanding {
  const { trainingGoals, goalMilestones, program, plannedSessions, sessionLogs, templates, settings, injuryNotes, advice, planChangeLog, openDraftId } = useAppData();
  const { today } = d;
  const ladder = useMemo(() => new Set(goalMilestones.map((m) => m.goalId)), [goalMilestones]);
  const listed = useMemo(() => standingGoals(trainingGoals, ladder, today, settings), [trainingGoals, ladder, today, settings]);
  const direction = useMemo(() => directionWeeks({
    settings, goals: listed.map((l) => l.goal), milestones: ladder, logs: sessionLogs, templates, plannedSessions, today, recoveries: closingRecoveries(trainingGoals), program,
    plannedRest: plannedRestFor({ plannedSessions, templates, logs: sessionLogs, program, settings, today }),
    leave: settings.leavePeriods, illness: settings.illnessEpisodes,
    startBudgets: startBudgetsFor({ plannedSessions, templates, program, settings, today }),
  }), [settings, listed, ladder, sessionLogs, templates, plannedSessions, today, trainingGoals, program]);
  const first = useMemo(() => (direction ? [] : listed.slice(0, 1)), [direction, listed]);
  const { views: goalViews } = useGoalViews(first);
  const goal = first[0]?.goal;
  const { views } = useStrengthViews();
  const lifts = useMemo(() => liftFacts(views, today), [views, today]);
  const expected = useMemo(() => (goal && goalKindOf(goal) === 'run_race'
    ? expectedTime({ details: goalDetailsOf(goal), date: goal.targetDate, today, logs: sessionLogs, plannedSessions, templates, settings }) : undefined), [goal, today, sessionLogs, plannedSessions, templates, settings]);
  const readiness = goalViews[0]?.readiness;
  const { adherence, leg, jump } = d;
  const restWeek = !!d.restWeek?.isRestWeek && !d.restWeek.skipped;
  return useMemo(() => goalStanding({
    today, program, plannedSessions, logs: sessionLogs, templates, goal, closing: trainingGoals.find((g) => awaitsClosing(g, today)),
    direction, adherence, readiness, expected, lifts, strengthOn: strengthTrainingOn(settings),
    legs: { level: leg.level, warn: standingWarnings({ legsWord: leg.word, legsLevel: leg.level, load: jump }).benen },
    restWeek, advice, injuries: injuryNotes, illness: settings.illnessEpisodes, leave: settings.leavePeriods, planChangeLog, openDraft: openDraftId, reentryWeeks: settings.reentryWeeks, gapShown: resolveGapMoments(settings.gapMoments) !== 'never',
  }), [today, program, plannedSessions, sessionLogs, templates, goal, trainingGoals, direction, adherence, readiness, expected, lifts, settings, leg, jump, restWeek, advice, injuryNotes, planChangeLog, openDraftId]);
}
