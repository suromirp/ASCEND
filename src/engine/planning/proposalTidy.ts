// Old proposals shrink to a summary, because no screen reads their details after a few months; the record itself stays.
// Only a decided one qualifies, when all it touched is past the limit and no lock, undo or existing period points at it.
// An accepted one keeps the sessions it removed, because `leftOutOfCount` reads them over the whole history: a
// training ASCEND took off must never count as missed later.

import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import { localDateOf } from '../../utils/dates';

/** In months; 0 is off. */
export const PROPOSAL_TIDY_OPTIONS = [0, 3, 6, 12] as const;
export type ProposalTidyMonths = (typeof PROPOSAL_TIDY_OPTIONS)[number];
export const DEFAULT_PROPOSAL_TIDY_MONTHS: ProposalTidyMonths = 3;

export function resolveProposalTidyMonths(value: unknown): ProposalTidyMonths {
  return (PROPOSAL_TIDY_OPTIONS as readonly unknown[]).includes(value) ? (value as ProposalTidyMonths) : DEFAULT_PROPOSAL_TIDY_MONTHS;
}

/** The same day of the month, or the last day of a shorter month. */
export function monthsBefore(today: string, months: number): string {
  const [y, m, d] = today.slice(0, 10).split('-').map(Number);
  const total = y * 12 + (m - 1) - months;
  const year = Math.floor(total / 12);
  const month = total - year * 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(d, last);
  return `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export interface TidyContext {
  plannedSessions: readonly Pick<PlannedSession, 'id' | 'scheduledDate' | 'lock' | 'kindFrom'>[];
  leavePeriodIds: readonly string[];
  today: string;
  months: number;
  now: string;
}

const isDecided = (p: PlanChangeProposal) => (p.resolution === 'accepted' || p.resolution === 'rejected') && typeof p.resolvedAt === 'string';

function datesOf(item: PlanChangeItem, sessionDate: Map<string, string>): string[] {
  const out: string[] = [];
  if (item.fromDate) out.push(item.fromDate);
  if (item.toDate) out.push(item.toDate);
  if (item.newSessionDraft?.scheduledDate) out.push(item.newSessionDraft.scheduledDate);
  for (const id of [item.plannedSessionId, item.pairedWithSessionId]) {
    const day = id ? sessionDate.get(id) : undefined;
    if (day) out.push(day);
  }
  return out;
}

function periodIdsOf(p: PlanChangeProposal): string[] {
  const ids = (p.changes ?? []).map((c) => c.leave?.periodId).filter((id): id is string => !!id);
  return p.leavePeriodId ? [p.leavePeriodId, ...ids] : ids;
}

/** Stays a valid `PlanChangeProposal`, so every reader and the import can read it. */
export function summarizeProposal(p: PlanChangeProposal, now: string): PlanChangeProposal {
  const changes = p.changes ?? [];
  const removed: PlanChangeItem[] = p.resolution === 'accepted'
    ? changes.filter((c) => c.action === 'remove' && c.plannedSessionId).map((c) => ({ action: 'remove', plannedSessionId: c.plannedSessionId }))
    : [];
  const summary: PlanChangeProposal = {
    id: p.id,
    trigger: p.trigger,
    issue: p.issue,
    changes: removed,
    alternatives: [],
    consequences: '',
    explanation: '',
    createdAt: p.createdAt,
    resolvedAt: p.resolvedAt,
    resolution: p.resolution,
    summarizedAt: now,
    changeCount: changes.filter((c) => c.action !== 'keep').length,
  };
  if (p.revertsProposalId) summary.revertsProposalId = p.revertsProposalId;
  if (p.leavePeriodId) summary.leavePeriodId = p.leavePeriodId;
  return summary;
}

/** Skips what is already summarized, so running it twice gives the same result. */
export function proposalsToSummarize(proposals: readonly PlanChangeProposal[], ctx: TidyContext): PlanChangeProposal[] {
  if (!(ctx.months > 0)) return [];
  const cutoff = monthsBefore(ctx.today, ctx.months);
  // "Terug naar het plan" puts the lock in `kindFrom` back, so its proposal is still in use too.
  const locked = new Set(ctx.plannedSessions.flatMap((s) => [s.lock?.proposalId, s.kindFrom?.lock?.proposalId]).filter((id): id is string => !!id));
  const reverted = new Set(proposals.map((p) => p.revertsProposalId).filter((id): id is string => !!id));
  const periods = new Set(ctx.leavePeriodIds);
  const sessionDate = new Map(ctx.plannedSessions.map((s) => [s.id, s.scheduledDate]));

  const out: PlanChangeProposal[] = [];
  for (const p of proposals) {
    if (p.summarizedAt || !isDecided(p)) continue;
    if (typeof p.createdAt !== 'string' || localDateOf(p.createdAt) >= cutoff || localDateOf(p.resolvedAt!) >= cutoff) continue;
    if (locked.has(p.id) || reverted.has(p.id) || p.revertsProposalId) continue;
    if (periodIdsOf(p).some((id) => periods.has(id))) continue;
    const touched = (p.changes ?? []).flatMap((c) => datesOf(c, sessionDate));
    if (touched.some((day) => day.slice(0, 10) >= cutoff)) continue;
    out.push(summarizeProposal(p, ctx.now));
  }
  return out;
}
