// Runs at the start and right before a backup. It only touches `planChangeProposals`, in one transaction, and
// leaves alone what is already summarized.

import { getDB, PlanChangeProposalsRepo, PlannedSessionsRepo, SettingsRepo } from '../core/database';
import { proposalsToSummarize, resolveProposalTidyMonths } from '../../engine/planning/proposalTidy';
import { todayISO } from '../../utils/dates';

/** Gives how many proposals were summarized. */
export async function tidyOldProposals(options: { today?: string; now?: string } = {}): Promise<number> {
  const settings = await SettingsRepo.get();
  const months = resolveProposalTidyMonths(settings.proposalTidyMonths);
  if (months === 0) return 0;
  const [proposals, plannedSessions] = await Promise.all([PlanChangeProposalsRepo.getAll(), PlannedSessionsRepo.getAll()]);
  const summaries = proposalsToSummarize(proposals, {
    plannedSessions,
    leavePeriodIds: (settings.leavePeriods ?? []).map((p) => p.id),
    today: options.today ?? todayISO(),
    months,
    now: options.now ?? new Date().toISOString(),
  });
  if (summaries.length === 0) return 0;
  const db = await getDB();
  const tx = db.transaction('planChangeProposals', 'readwrite');
  await Promise.all([...summaries.map((p) => tx.store.put(p)), tx.done]);
  return summaries.length;
}
