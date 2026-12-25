/** Gives older rows that the system moved back to the system. Running it again changes nothing. */

import { MetaRepo, PlannedSessionsRepo, PlanChangeProposalsRepo, SessionLogsRepo } from '../core/database';
import type { StoredResponse } from '../../engine/planning/learning';
import { systemMovedRows } from '../../engine/planning/systemMoves';
import { todayISO } from '../../utils/dates';

export async function releaseSystemMoves(): Promise<number> {
  const [sessions, proposals, logs, responses] = await Promise.all([
    PlannedSessionsRepo.getAll(), PlanChangeProposalsRepo.getAll(), SessionLogsRepo.getAll(), MetaRepo.get<Record<string, StoredResponse>>('adviceResponses'),
  ]);
  const rows = systemMovedRows(sessions, proposals, logs, todayISO(), responses ?? {});
  for (const row of rows) await PlannedSessionsRepo.put(row);
  return rows.length;
}
