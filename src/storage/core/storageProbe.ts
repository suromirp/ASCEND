// Does the storage still answer? One read-only transaction on `meta` with a limit of a few seconds, for when the
// opening or a backup hangs. No answer means that something else holds the storage, usually a frozen window of
// ASCEND.

import { getDB } from './database';
import { STORAGE_PROBE_MS, type StorageProbe } from '../../engine/core/bootWatch';

export function probeStorage(ms: number = STORAGE_PROBE_MS, read: () => Promise<unknown> = readMeta): Promise<StorageProbe> {
  return new Promise<StorageProbe>((resolve) => {
    const timer = setTimeout(() => resolve('silent'), ms);
    const finish = () => {
      clearTimeout(timer);
      resolve('answers');
    };
    // An error is an answer too: the storage is there and said no. The screen then shows the error of the step
    // itself.
    read().then(finish, finish);
  });
}

async function readMeta(): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('meta', 'readonly');
  await tx.store.get('seeded');
  await tx.done;
}
