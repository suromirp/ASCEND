/**
 * Applies the fix for rest days in a row. Your tap is the approval, so what it moves gets the lock of an accepted
 * proposal and the automatic planning leaves it there. Computed again from the stored plan and not from what the
 * card showed; false when there is nothing left to fix.
 */

import { GoalEngineConfigRepo, PlanChangeProposalsRepo, PlannedSessionsRepo, SessionLogsRepo, SessionTemplatesRepo } from '../core/database';
import { detectConsecutiveRestDays, buildConsecutiveRestFixProposal } from '../../engine/planning/scheduleAnomalies';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { todayISO } from '../../utils/dates';

export async function applyScheduleAnomalyFixNow(): Promise<boolean> {
  const [planned, tpls, logs, engineConfig] = await Promise.all([
    PlannedSessionsRepo.getAll(),
    SessionTemplatesRepo.getAll(),
    SessionLogsRepo.getAll(),
    GoalEngineConfigRepo.get(),
  ]);
  const templateById = new Map(tpls.map((t) => [t.id, t]));
  const runs = detectConsecutiveRestDays(planned, templateById, logs, todayISO());
  const proposal = buildConsecutiveRestFixProposal(runs, planned, templateById, engineConfig.availability, logs);
  if (!proposal) return false;

  const now = new Date().toISOString();
  const { sessions: updatedSessions, unsupported } = applyPlanChangeItems(proposal.changes, planned, undefined, { by: 'proposal', proposalId: proposal.id, at: now });
  if (unsupported.length > 0) {
    console.error('Schedule anomaly fix: refusing to apply, unsupported plan change items present', unsupported);
    return false;
  }

  const touchedIds = new Set(proposal.changes.map((c) => c.plannedSessionId).filter((id): id is string => Boolean(id)));
  const originalIds = new Set(planned.map((s) => s.id));
  for (const session of updatedSessions) {
    if (touchedIds.has(session.id) || !originalIds.has(session.id)) await PlannedSessionsRepo.put(session);
  }
  await PlanChangeProposalsRepo.put({ ...proposal, resolvedAt: now, resolution: 'accepted' });
  return true;
}
