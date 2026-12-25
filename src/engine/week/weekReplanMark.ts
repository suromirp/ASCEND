// How an accepted Week opnieuw plannen is recognised in the change log: by its id or by the source of its changes.

import type { PlanChangeProposal } from '../../models/planChange';

const REPLAN_BY = 'engine/replanWeek.ts';

export function isWeekReplan(p: PlanChangeProposal): boolean {
  return p.id.startsWith('replan') || p.changes.some((c) => c.generatedBy?.includes(REPLAN_BY));
}
