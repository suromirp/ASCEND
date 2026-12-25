import { useMemo } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { keyFocusOf, type KeyFocus } from '../../engine/planning/keySession';
import { todayISO } from '../../utils/dates';

// One source for the key training, so that every screen means the same one: from the kind of the main goal (never the
// order of the list), or from the direction when there is no goal.
export function useKeyFocus(): KeyFocus {
  const { trainingGoals, goalMilestones, settings } = useAppData();
  const today = todayISO();
  const { direction, goalWithoutDate } = settings;
  return useMemo(() => keyFocusOf(trainingGoals, goalMilestones, today, { direction, goalWithoutDate }), [trainingGoals, goalMilestones, today, direction, goalWithoutDate]);
}
