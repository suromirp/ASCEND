import { useMemo } from 'react';
import { patternDays } from '../../engine/planning/planPass';
import { placeReason, type PlaceReason } from '../../engine/route/placeReason';
import type { PlannedSession } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';

/** "Waarom staat dit hier?" for the training sheet of Vandaag and Week, only from what is already stored. */
export function usePlaceReason(session: PlannedSession | null | undefined): PlaceReason | undefined {
  const { templates, templateById, settings, planChangeLog, leavePeriods, sessionLogs } = useAppData();
  const slotDays = useMemo(() => patternDays(templates, settings, settings.restDay ?? 1), [templates, settings]);
  return useMemo(() => {
    if (!session) return undefined;
    const ahead = session.scheduledDate >= todayISO() && session.status !== 'skipped' && !sessionLogs.some((l) => l.plannedSessionId === session.id);
    return placeReason({ session, proposals: planChangeLog, patternDay: slotDays.get(session.templateId), leavePeriods, template: templateById.get(session.templateId), ahead });
  }, [session, planChangeLog, slotDays, leavePeriods, templateById, sessionLogs]);
}
