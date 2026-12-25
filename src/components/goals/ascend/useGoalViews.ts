import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import type { RaceReadiness } from '../../../engine/goals/raceReadiness';
import { goalReadinessFor } from '../../../engine/goals/goalReadinessFor';
import { goalTiming, type GoalTiming } from '../../../engine/goals/goalRoute';
import { isRaceGoal } from '../../../engine/goals/goalLabels';
import { runHabit } from '../../../engine/running/raceForecast';
import type { ListedGoal } from '../../../engine/goals/goalList';
import { nextKeySession, type NextKeySession } from '../../../engine/planning/keySession';
import { useKeyFocus } from '../../core/useKeyFocus';
import { todayISO } from '../../../utils/dates';

export interface GoalView {
  item: ListedGoal;
  readiness?: RaceReadiness;
  timing: GoalTiming;
}

export function useGoalViews(listed: ListedGoal[]): { views: GoalView[]; next: NextKeySession | undefined } {
  const { sessionLogs, plannedSessions, templates, program, settings } = useAppData();
  const keyFocus = useKeyFocus();
  const today = todayISO();
  const { testJudgments, askDoubtTest, readinessWeighting, goalGrowth, limitMargin } = settings;
  const views = useMemo(
    () =>
      listed.map((item): GoalView => {
        const g = item.goal;
        const timing = goalTiming(g, today);
        return { item, timing, readiness: goalReadinessFor(g, sessionLogs, today, { testJudgments, askDoubtTest, readinessWeighting, goalGrowth, limitMargin }, { isMain: item.isMain, templates, habit: isRaceGoal(g) && g.targetDate ? runHabit(sessionLogs, plannedSessions, templates, g.targetDate, today) : undefined }) };
      }),
    [listed, sessionLogs, plannedSessions, today, testJudgments, askDoubtTest, readinessWeighting, goalGrowth, limitMargin, templates],
  );
  // The same key session as for catching up (keySession.ts): of the main goal, or of the direction.
  const { leavePeriods } = settings;
  const next = useMemo(
    () => nextKeySession(plannedSessions, templates, sessionLogs, today, keyFocus, program, leavePeriods),
    [plannedSessions, templates, sessionLogs, today, program, keyFocus, leavePeriods],
  );
  return { views, next };
}
