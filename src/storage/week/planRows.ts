// The rows of one change of the plan in one transaction: a write that fails leaves every row as it was.
import type { PlannedSession } from '../../models/training';
import { getDB } from '../core/database';
import { withDerivedWeek } from '../core/databaseRepos';

export async function writeRows(rows: PlannedSession[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('plannedSessions', 'readwrite');
  try {
    const puts = rows.map((row) => {
      const put = tx.store.put(withDerivedWeek(row));
      // A later put that throws at once leaves this one without a listener when the transaction is ended.
      put.catch(() => undefined);
      return put;
    });
    await Promise.all([...puts, tx.done]);
  } catch (err) {
    // A put that throws at once does not end the transaction by itself: the rows before it would still be written.
    try { tx.abort(); } catch { /* already aborted */ }
    await tx.done.catch(() => undefined);
    throw err;
  }
}
