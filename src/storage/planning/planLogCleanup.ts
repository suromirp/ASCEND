// Merges double automatic lines in the change log. Runs at every start, so it also cleans an older backup that was
// imported. It only touches `planChangeProposals` and writes nothing when nothing is double.

import { getDB, PlanChangeProposalsRepo } from '../core/database';
import { findDuplicateWeeklyLines } from '../../engine/history/planLogDedupe';

/** Gives how many lines were removed. */
export async function mergeDuplicateWeeklyPrescriptionLines(): Promise<number> {
  const { removeIds } = findDuplicateWeeklyLines(await PlanChangeProposalsRepo.getAll());
  if (removeIds.length === 0) return 0;

  // One transaction, so a start that breaks off never leaves the log half cleaned.
  const db = await getDB();
  const tx = db.transaction('planChangeProposals', 'readwrite');
  await Promise.all([...removeIds.map((id) => tx.store.delete(id)), tx.done]);
  return removeIds.length;
}
