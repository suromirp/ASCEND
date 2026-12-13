import { useMemo } from 'react';
import { useAppData } from '../state/AppDataContext';
import { mergedGuestIds, toppedUpIds } from '../engine/sessionMerge';
import { todayISO } from '../utils/dates';

// De samengevoegde gasten van nu (I-382, engine/sessionMerge.ts#mergedGuestIds), één keer per verandering van de
// planning of de logs. Voor de pauze-context van Week (`PauseContext.merged`), zodat de stand, de telling en Inhalen
// hetzelfde zeggen.
export function useMergedGuests(): ReadonlySet<string> {
  const { plannedSessions, sessionLogs, openDraftId } = useAppData();
  const today = todayISO();
  return useMemo(
    () => mergedGuestIds(plannedSessions, new Set(sessionLogs.map((l) => l.plannedSessionId)), today, openDraftId),
    [plannedSessions, sessionLogs, today, openDraftId],
  );
}

// De gemiste rijen waarvan de sets bijgevuld zijn (I-387): voor `PauseContext.toppedUp`, zodat Inhalen ze weigert.
export function useToppedUp(): ReadonlySet<string> {
  const { plannedSessions, sessionLogs } = useAppData();
  const today = todayISO();
  return useMemo(() => toppedUpIds(plannedSessions, new Set(sessionLogs.map((l) => l.plannedSessionId)), today), [plannedSessions, sessionLogs, today]);
}
