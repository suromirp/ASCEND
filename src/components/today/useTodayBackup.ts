// The back-up card of Vandaag: whether it shows, and making the back-up.

import { useState } from 'react';
import { daysBetween, localDateOf } from '../../utils/dates';
import { useAutoBackupStatus } from '../integrations/useAutoBackupStatus';
import { backupOutcomeText } from '../../engine/integrations/manualBackup';
import { backupCardOnToday, resolveAutoBackup, shownBackupCard } from '../../engine/integrations/autoBackup';
import type { BackupResult } from '../../engine/integrations/backupNotice';
import { logsNotInLastBackup } from '../../engine/integrations/backupSince';
import type { useAppData } from '../../state/AppDataContext';

type AppData = ReturnType<typeof useAppData>;

const BACKUP_FAILED_TEXT = 'Back-up maken lukte niet. Probeer het nog eens.';

interface TodayBackupInput {
  today: string;
  settings: AppData['settings'];
  sessionLogs: AppData['sessionLogs'];
  plannedSessions: AppData['plannedSessions'];
  exportData: AppData['exportData'];
}

export function useTodayBackup({ today, settings, sessionLogs, plannedSessions, exportData }: TodayBackupInput) {
  // Local storage only, so a wiped browser loses everything: remind weekly to back up. Without any backup the clock
  // starts at the first log, so a fresh install is not nagged after one session.
  const backupTouchedAt = [settings.lastExportedAt, settings.lastExportReminderDismissedAt].filter((d): d is string => !!d).sort().at(-1);
  const firstLogDate = sessionLogs.map((l) => l.completedDate).sort()[0];
  const reminderReference = (backupTouchedAt ? localDateOf(backupTouchedAt) : undefined) ?? firstLogDate;
  const reminderDue = !!reminderReference && daysBetween(reminderReference, today) >= 7;
  // With automatic backup on, the card comes at its own moment under the mission; off, the reminder after 7 days
  // stays.
  const autoBackup = useAutoBackupStatus();
  const liveCard = backupCardOnToday({
    frequency: resolveAutoBackup(settings.autoBackup),
    now: new Date(),
    lastBackupAt: settings.lastExportedAt,
    dismissedAt: settings.lastExportReminderDismissedAt,
    hasData: sessionLogs.length > 0 || plannedSessions.length > 0,
    checked: autoBackup.checked,
    reminderDue,
  });
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupResult, setBackupResult] = useState<BackupResult | undefined>();
  const [heldCard, setHeldCard] = useState<typeof liveCard>(null);
  const backupCard = shownBackupCard({ live: liveCard, held: heldCard, busy: backupBusy, hasResult: !!backupResult });
  // The outcome stays visible, also when a successful backup would otherwise hide the card.
  const makeBackup = async () => {
    setHeldCard(backupCard);
    setBackupBusy(true);
    setBackupResult(undefined);
    try {
      // exportData has a time limit of its own and always gives an outcome.
      const outcome = await exportData();
      const text = backupOutcomeText(outcome);
      if (text) setBackupResult({ text, state: outcome.status === 'failed' || outcome.status === 'ready' ? outcome.status : 'made' });
    } catch {
      setBackupResult({ text: BACKUP_FAILED_TEXT, state: 'failed' });
    } finally {
      setBackupBusy(false);
    }
  };
  const backupResultProps = { busy: backupBusy, result: backupResult, onDismissResult: () => setBackupResult(undefined) };
  const showExportReminder = backupCard === 'reminder';
  const logsSinceBackup = logsNotInLastBackup(sessionLogs, settings);

  return { autoBackup, backupCard, makeBackup, backupResultProps, showExportReminder, logsSinceBackup };
}
