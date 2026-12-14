import { useMemo } from 'react';
import { useAppData } from '../state/AppDataContext';
import { keyFocusOf, type KeyFocus } from '../engine/keySession';
import { todayISO } from '../utils/dates';

// Wat de sleuteltraining is voor elk scherm (engine/keySession.ts#keyFocusOf): de soort van het hoofddoel
// (keyGoalOf, nooit de volgorde van de lijst), of de richting zonder doel. Eén bron, zodat Ascend, de weekterugblik, Je stand en het inhalen
// dezelfde training bedoelen.
export function useKeyFocus(): KeyFocus {
  const { trainingGoals, goalMilestones, settings } = useAppData();
  const today = todayISO();
  const { direction, goalWithoutDate } = settings;
  return useMemo(() => keyFocusOf(trainingGoals, goalMilestones, today, { direction, goalWithoutDate }), [trainingGoals, goalMilestones, today, direction, goalWithoutDate]);
}
