import { useSyncExternalStore } from 'react';
import { getAutoBackupStatus, subscribeAutoBackup, type AutoBackupStatus } from '../../storage/integrations/autoBackup';

export function useAutoBackupStatus(): AutoBackupStatus {
  return useSyncExternalStore(subscribeAutoBackup, getAutoBackupStatus, getAutoBackupStatus);
}
