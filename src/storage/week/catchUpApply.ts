// Writes a catch-up: the missed row becomes skipped and the new row goes on the chosen day, both or neither. The way of
// training you chose for the missed one goes along first, so the screens and the watch read it with the new row.
import type { PlanLock, PlannedSession } from '../../models/training';
import { catchUpRows } from '../../engine/week/catchUp';
import { carryTrainingPlace } from '../route/trainingPlace';
import { writeRows } from './planRows';

// `write` lets a proposal with more changes collect the rows and write them all at once.
export async function writeCatchUp(session: PlannedSession, toDate: string, lock: PlanLock, newId: string, write: (rows: PlannedSession[]) => unknown = writeRows): Promise<PlannedSession> {
  const { skipped, added } = catchUpRows(session, toDate, lock, newId);
  await carryTrainingPlace(session.id, added.id, toDate);
  await write([skipped, added]);
  return added;
}
