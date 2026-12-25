import { useMemo } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { mergedGuestIds, toppedUpIds } from '../../engine/history/sessionMerge';
import { todayISO } from '../../utils/dates';

// For the break context of Week (`PauseContext.merged`), so that the status, the count and catching up all agree.
export function useMergedGuests(): ReadonlySet<string> {
  const { plannedSessions, sessionLogs, openDraftId } = useAppData();
  const today = todayISO();
  return useMemo(
    () => mergedGuestIds(plannedSessions, new Set(sessionLogs.map((l) => l.plannedSessionId)), today, openDraftId),
    [plannedSessions, sessionLogs, today, openDraftId],
  );
}

// For `PauseContext.toppedUp`, so that catching up refuses these rows.
export function useToppedUp(): ReadonlySet<string> {
  const { plannedSessions, sessionLogs } = useAppData();
  const today = todayISO();
  return useMemo(() => toppedUpIds(plannedSessions, new Set(sessionLogs.map((l) => l.plannedSessionId)), today), [plannedSessions, sessionLogs, today]);
}
