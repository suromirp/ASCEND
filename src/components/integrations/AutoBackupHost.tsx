import { useEffect, useRef } from 'react';
import { trackWork } from '../../utils/appBusy';
import { useAppData } from '../../state/AppDataContext';
import { runAutoBackupIfDue } from '../../storage/integrations/autoBackup';
import { backupMadeSettings } from '../../engine/integrations/backupSince';

/** In the browser it writes only to a fixed folder that is open without a question; else Vandaag shows a row. */
export function AutoBackupHost({ ready }: { ready: boolean }) {
  const { settings, updateSettings } = useAppData();
  const save = useRef(updateSettings);
  useEffect(() => {
    save.current = updateSettings;
  }, [updateSettings]);
  const frequency = settings.autoBackup;
  const keep = settings.autoBackupKeep;

  useEffect(() => {
    if (!ready) return;
    const run = () => void trackWork(runAutoBackupIfDue({ onSaved: (at, logIds) => save.current(backupMadeSettings(at, logIds)) })).catch(() => undefined);
    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    run();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [ready, frequency, keep]);

  return null;
}

