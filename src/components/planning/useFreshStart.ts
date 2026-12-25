import { useEffect, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { MetaRepo } from '../../storage/core/database';
import { shouldOfferRestore } from '../../engine/planning/freshStart';
import { todayISO } from '../../utils/dates';

/** `shown` stays true while the import is open, also when the data it brings in would hide the card. */
export function useFreshStart() {
  const { sessionLogs, settings } = useAppData();
  const [seededAt, setSeededAt] = useState<string | undefined>();
  const [importing, setImporting] = useState(false);
  useEffect(() => {
    void MetaRepo.get<string>('seededAt').then(setSeededAt);
  }, []);

  const show = shouldOfferRestore({
    seededAt,
    today: todayISO(),
    logCount: sessionLogs.length,
    lastExportedAt: settings.lastExportedAt,
    dismissedAt: settings.freshStartDismissedAt,
  });
  return { shown: show || importing, importing, setImporting };
}

export type FreshStartState = ReturnType<typeof useFreshStart>;
