// The one way from the app to skipReason: the sheet, the row in Week and the row on Vandaag pass the same input, so no
// component derives a reason of its own.

import { useCallback, useMemo } from 'react';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { raceDatesOf } from '../../engine/goals/raceWindow';
import { skipReason, type SkipReason } from '../../engine/history/skipReason';
import { todayISO } from '../../utils/dates';

export function useSkipReason(): (session: PlannedSession, template: SessionTemplate | undefined) => SkipReason | undefined {
  const { settings, sessionLogs, planChangeLog, plannedSessions, templates, openDraftId } = useAppData();
  // Only when a row asks for them, and once per state.
  const races = useMemo(() => {
    let cache: string[] | undefined;
    return () => (cache ??= raceDatesOf(plannedSessions, templates));
  }, [plannedSessions, templates]);
  const logged = useMemo(() => new Set(sessionLogs.map((l) => l.plannedSessionId)), [sessionLogs]);
  return useCallback((session, template) => {
    const today = todayISO();
    // Only a skipped row or a past one without a log can have a reason; the rest skips the work.
    if (logged.has(session.id) || (session.status !== 'skipped' && session.scheduledDate >= today)) return undefined;
    return skipReason({
      session, template, today, logged: false,
      proposals: planChangeLog, leave: settings.leavePeriods, illness: settings.illnessEpisodes, races: races(), openDraft: openDraftId,
    });
  }, [logged, planChangeLog, settings.leavePeriods, settings.illnessEpisodes, races, openDraftId]);
}
