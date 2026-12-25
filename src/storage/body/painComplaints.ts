// The log itself never changes: a complaint stands next to it, and goes away together with the log that made it.

import type { SessionLog } from '../../models/training';
import { complaintsFromLog, complaintsMadeBy } from '../../engine/body/painComplaint';
import { InjuryNotesRepo } from '../core/database';

/** True when a complaint was added or became more severe. */
export async function recordPainComplaints(log: Pick<SessionLog, 'id' | 'completedDate' | 'painAreas' | 'painReports'>): Promise<boolean> {
  if (!log.painReports?.length && !log.painAreas?.length) return false;
  const { add, raise } = complaintsFromLog(log, await InjuryNotesRepo.getAll());
  for (const note of [...add, ...raise]) await InjuryNotesRepo.put(note);
  return add.length + raise.length > 0;
}

export async function removePainComplaintsOf(logId: string): Promise<void> {
  for (const note of complaintsMadeBy(logId, await InjuryNotesRepo.getAll())) await InjuryNotesRepo.delete(note.id);
}
