// With "Ochtendgetallen in back-up" on, fetched mornings also stay on this phone after disconnecting. Switching it
// off without a connection clears them; with a connection the next fetch removes what is older than 400 days. The
// settings page asks first and offers Ongedaan maken afterwards.

import { RecoveryMetricsRepo } from '../core/database';
import { getConnection, notifyWatchChange } from '../integrations/externalActivities';
import { archiveToClear, morningsToPutBack } from '../../engine/integrations/morningBackup';
import { INTERVALS_ADAPTER_ID } from '../../integrations/intervals/connection';
import type { RecoveryMetric } from '../../models/metrics';
import { todayISO } from '../../utils/dates';

export interface ArchivedMornings {
  // There is a connection, also with an expired key: then only the old part goes away.
  linked: boolean;
  list: RecoveryMetric[];
}

/** What disappears when the setting goes off. The page keeps this list for Ongedaan maken. */
export async function archivedMornings(today: string = todayISO()): Promise<ArchivedMornings> {
  const linked = !!(await getConnection());
  return { linked, list: archiveToClear(await RecoveryMetricsRepo.getAll(), { connected: linked, fetchedPrefix: `${INTERVALS_ADAPTER_ID}:`, today }) };
}

/** All or nothing, in one transaction. */
export async function clearArchivedMornings(list: readonly RecoveryMetric[]): Promise<void> {
  if (list.length === 0) return;
  await RecoveryMetricsRepo.deleteMany(list.map((r) => r.id));
  notifyWatchChange();
}

/** Undo: only what is not there now comes back. */
export async function putBackMornings(list: readonly RecoveryMetric[]): Promise<void> {
  const back = morningsToPutBack(list, await RecoveryMetricsRepo.getAll());
  if (back.length === 0) return;
  await RecoveryMetricsRepo.putAll(back);
  notifyWatchChange();
}
