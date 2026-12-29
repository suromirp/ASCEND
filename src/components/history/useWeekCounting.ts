import { useMemo } from 'react';
import type { WeekCountContext } from '../../engine/week/plannedWeek';
import { useAppData } from '../../state/AppDataContext';

/** What decides which trainings count in "x van y", the same as the weekly review and Ritme read. */
export function useWeekCounting(): WeekCountContext {
  const { program, planChangeLog, settings, openDraftId } = useAppData();
  const { illnessEpisodes, leavePeriods } = settings;
  return useMemo(() => ({ program, planChangeLog, illnessEpisodes, leavePeriods, openDraft: openDraftId }), [program, planChangeLog, illnessEpisodes, leavePeriods, openDraftId]);
}
