// Finds walking days of a trek that an older version left behind as skipped rows without a mark when the trek was
// changed or removed. The planning run can then take them off the plan. Only a row that is demonstrably such a leftover
// counts: never logged, and both placed and taken out by an accepted proposal of the same period. Anything else stays,
// also a skip of your own.

import type { PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog } from '../../models/training';

const LEAVE_SOURCE = 'engine/leaveProposal.ts';
const LEAVE_TRIGGERS = new Set(['leave_added', 'leave_removed']);

// The period a proposal is about: its own field, or in an older proposal the marks on its items. An older removal has
// neither, because all its marks were cleared.
function periodsOf(p: PlanChangeProposal): string[] | undefined {
  if (p.leavePeriodId) return [p.leavePeriodId];
  const ids = [...new Set(p.changes.map((c) => c.leave?.periodId).filter((id): id is string => !!id))];
  return ids.length > 0 ? ids : undefined;
}

export function strayTrekRows(sessions: PlannedSession[], proposals: PlanChangeProposal[], logs: SessionLog[]): string[] {
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const leave = proposals.filter((p) => LEAVE_TRIGGERS.has(p.trigger) && p.resolution === 'accepted');
  const byId = new Map(leave.map((p) => [p.id, p]));
  // Days on which a period placed a training itself, as "periodId templateId date".
  const placedAdds = leave.flatMap((p) => p.changes).filter((c) => c.action === 'add' && !c.plannedSessionId && c.newSessionDraft && c.leave?.role === 'placed');
  const placed = new Set(placedAdds.map((c) => `${c.leave!.periodId} ${c.newSessionDraft!.templateId} ${c.newSessionDraft!.scheduledDate}`));
  // Which periods placed something on "templateId date".
  const placers = new Map<string, Set<string>>();
  for (const c of placedAdds) {
    const key = `${c.newSessionDraft!.templateId} ${c.newSessionDraft!.scheduledDate}`;
    placers.set(key, (placers.get(key) ?? new Set()).add(c.leave!.periodId));
  }
  const out: string[] = [];
  for (const s of sessions) {
    if (s.status !== 'skipped' || s.leave || logged.has(s.id) || s.lock?.by !== 'proposal' || !s.lock.proposalId || s.lock.undone) continue;
    const by = byId.get(s.lock.proposalId);
    if (!by) continue;
    const removedHere = by.changes.some((c) => c.action === 'remove' && c.plannedSessionId === s.id && c.leave === null && (c.generatedBy ?? []).includes(LEAVE_SOURCE));
    if (!removedHere) continue;
    const periods = periodsOf(by);
    const day = `${s.templateId} ${s.scheduledDate}`;
    // An older removal names no period. Then the row counts only when a single period ever placed this training on this
    // day; with two it cannot be proven and the row stays.
    const same = periods ? periods.some((periodId) => placed.has(`${periodId} ${day}`)) : placers.get(day)?.size === 1;
    if (same) out.push(s.id);
  }
  return out;
}
