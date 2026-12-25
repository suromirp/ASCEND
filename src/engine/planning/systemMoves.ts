// A move by the system once got the status 'moved', which locked the row as if you had moved it. This finds those
// older rows and gives them back to the system, with the accepted proposals as proof. Only open rows without a
// lock; what is past or logged never changes.
// It must be certain, so in doubt the row stays yours. A prescription you accepted as a coach item is your move.
// Proof that it went by itself is that it was stored within seconds and that no approval of yours lies close to it.

import type { PlanChangeProposal, EngineEvent } from '../../models/planChange';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { StoredResponse } from './learning';

// Applied without your approval. 'new_training_data' is missing on purpose: it does not tell who did it.
const SYSTEM_TRIGGERS = new Set<EngineEvent>(['weekly_prescription_computed', 'strength_program_changed']);
const AUTO_SECONDS = 10;
// An approval this close to the stored proposal was for that proposal.
const ACCEPT_SECONDS = 60;
// The coach item that the weekly prescription becomes with "Altijd eerst vragen".
const ASK_RULES = new Set(['WEEKLY-PRESCRIPTION']);

const seconds = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 1000;

function appliedBySystem(p: PlanChangeProposal, accepts: StoredResponse[]): boolean {
  if (!SYSTEM_TRIGGERS.has(p.trigger) || !p.resolvedAt) return false;
  if (!(seconds(p.resolvedAt, p.createdAt) <= AUTO_SECONDS)) return false;
  return !accepts.some((r) => seconds(r.at, p.resolvedAt!) <= ACCEPT_SECONDS);
}

export function systemMovedRows(
  sessions: PlannedSession[],
  proposals: PlanChangeProposal[],
  logs: Pick<SessionLog, 'plannedSessionId'>[],
  today: string,
  adviceResponses: Record<string, StoredResponse> = {},
): PlannedSession[] {
  const accepts = Object.values(adviceResponses).filter((r) => r.response === 'accepted' && !r.with && (!r.ruleId || ASK_RULES.has(r.ruleId)));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const reverted = new Set(proposals.map((p) => p.revertsProposalId).filter(Boolean));
  const accepted = proposals
    .filter((p) => p.resolution === 'accepted' && !reverted.has(p.id))
    .sort((a, b) => (a.resolvedAt ?? a.createdAt).localeCompare(b.resolvedAt ?? b.createdAt));
  // The last accepted proposal that moved the session decides.
  const lastMove = new Map<string, { bySystem: boolean; toDate?: string }>();
  for (const p of accepted) {
    const bySystem = appliedBySystem(p, accepts);
    for (const item of p.changes) {
      if (!item.plannedSessionId || (item.action !== 'move' && item.action !== 'swap')) continue;
      lastMove.set(item.plannedSessionId, { bySystem, toDate: item.toDate });
    }
  }
  const out: PlannedSession[] = [];
  for (const s of sessions) {
    if (s.status !== 'moved' || s.lock || s.scheduledDate < today || logged.has(s.id)) continue;
    const move = lastMove.get(s.id);
    if (!move || !move.bySystem || move.toDate !== s.scheduledDate) continue;
    out.push({ ...s, status: 'planned' });
  }
  return out;
}
