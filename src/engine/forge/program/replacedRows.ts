// Trainings that the plan itself replaced and that were never done: the planning round takes them out of the
// planning, with a copy in meta. Which row the plan took away is the definition of the count (planRemovalTriggers and
// isRemovedByPlan), so taking it away never changes a count afterwards. When in doubt the row stays.

import type { PlanChangeProposal } from '../../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { idIsTestOrRace } from '../../planning/templateRoles';
import { validCatchUp } from '../../week/catchUp';
import { isRemovedByPlan, planRemovalTriggers } from '../../week/weekLogs';
import { localDateOf } from '../../../utils/dates';

// Proposals about your situation: what those dropped stays visible.
const OWN_SITUATION = new Set<PlanChangeProposal['trigger']>([
  'illness_reported', 'illness_resolved', 'injury_added', 'injury_resolved', 'leave_added', 'leave_removed', 'leave_note', 'week_floor',
]);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

type TemplateInfo = Pick<SessionTemplate, 'id' | 'type' | 'roles'>;

// The moment of Akkoord of a proposal.
const atOf = (p: PlanChangeProposal): string => p.resolvedAt ?? p.createdAt ?? '';

export interface ReplacedRowsOptions {
  /** The planned training with an open draft in Forge. */
  openDraft?: string;
}

export function replacedByPlanRows(
  sessions: readonly PlannedSession[],
  proposals: readonly PlanChangeProposal[],
  logs: readonly SessionLog[],
  templates: readonly TemplateInfo[],
  options: ReplacedRowsOptions = {},
): string[] {
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const byId = new Map(templates.map((t) => [t.id, t]));
  const triggers = planRemovalTriggers(proposals);
  const reverted = new Set(proposals.map((p) => p.revertsProposalId).filter(Boolean));
  // Per row the last accepted proposal that names it, in the order of Akkoord.
  const accepted = proposals
    .map((p, i) => ({ p, i, at: atOf(p) }))
    .filter(({ p }) => p.resolution === 'accepted')
    .sort((a, b) => a.at.localeCompare(b.at) || a.i - b.i);
  const last = new Map<string, PlanChangeProposal>();
  for (const { p } of accepted) {
    for (const c of p.changes ?? []) {
      for (const id of [c.plannedSessionId, c.pairedWithSessionId, c.replacesSessionId]) if (id) last.set(id, p);
    }
  }
  // A skipped row without a log that no rule reads any more: a rest row, a test and a race are still read.
  const plainSkipped = (s: PlannedSession): boolean => {
    if (s.status !== 'skipped' || logged.has(s.id) || s.id === options.openDraft) return false;
    if (s.leave || s.amount || s.fixed) return false;
    const template = byId.get(s.templateId);
    return !!template && template.type !== 'recovery' && !idIsTestOrRace(s.templateId, byId);
  };
  // Only when the last accepted proposal that names the row is a 'remove'; a later move or restore keeps it.
  const removedBy = (s: PlannedSession): PlanChangeProposal | undefined => {
    // The count already says that it does not count (leftOutOfCount).
    if (!isRemovedByPlan(triggers.get(s.id))) return undefined;
    const p = last.get(s.id);
    if (!p || reverted.has(p.id) || OWN_SITUATION.has(p.trigger)) return undefined;
    const item = (p.changes ?? []).filter((c) => c.plannedSessionId === s.id).at(-1);
    if (!item || item.action !== 'remove' || item.discard || item.leave) return undefined;
    const day = localDateOf(atOf(p));
    if (!ISO_DAY.test(day) || day > s.scheduledDate) return undefined;
    return p;
  };
  const out: string[] = [];
  for (const s of sessions) {
    // Taken back by you (undone): it stays.
    if (!plainSkipped(s) || s.catchUp || s.lock?.undone) continue;
    if (s.lock && (s.lock.by !== 'proposal' || !s.lock.proposalId || s.lock.wasYours || s.movedFromDate)) continue;
    const p = removedBy(s);
    if (!p || (s.lock && s.lock.proposalId !== p.id)) continue;
    out.push(s.id);
  }
  // A chain of catching up: the plan took the source row away, the row then got your lock from catching up, and a
  // later proposal took the catch-up row away. Both go, and only together. The lock on both is that one moment: later
  // than the proposal on the source row and earlier than the one on the catch-up row. That keeps what you skipped
  // yourself, and what an undo put back.
  const rowById = new Map(sessions.map((s) => [s.id, s]));
  // When another row still points at the source row it stays, or that row becomes an orphan and Week shows it again
  // (droppedCatchUps).
  const pointers = new Map<string, number>();
  for (const c of sessions) if (validCatchUp(c.catchUp)) pointers.set(c.catchUp.fromId, (pointers.get(c.catchUp.fromId) ?? 0) + 1);
  for (const c of sessions) {
    if (!validCatchUp(c.catchUp) || !plainSkipped(c)) continue;
    if (pointers.get(c.catchUp.fromId) !== 1) continue;
    const s = rowById.get(c.catchUp.fromId);
    if (!s || s.catchUp || !plainSkipped(s)) continue;
    if (c.lock?.by !== 'user' || s.lock?.by !== 'user' || c.lock.at !== s.lock.at) continue;
    const pc = removedBy(c);
    const ps = removedBy(s);
    if (!pc || !ps) continue;
    const at = Date.parse(c.lock.at);
    if (!(Date.parse(atOf(ps)) < at && at < Date.parse(atOf(pc)))) continue;
    for (const id of [s.id, c.id]) if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** The copy of what was cleaned up, in meta and in the backup. Only kept, never put back in silence. */
export const REPLACED_ROWS_ARCHIVE_KEY = 'replacedRowsArchive';

export interface ReplacedRowsBatch {
  at: string;
  rows: PlannedSession[];
}

/**
 * Only what can be read; a broken batch or row falls away. Undefined means that there was no copy yet, and then the
 * first clean-up gives a message.
 */
export function readReplacedArchive(raw: unknown): ReplacedRowsBatch[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ReplacedRowsBatch[] = [];
  for (const b of raw as unknown[]) {
    if (!b || typeof b !== 'object') continue;
    const batch = b as { at?: unknown; rows?: unknown };
    if (typeof batch.at !== 'string' || !Array.isArray(batch.rows)) continue;
    const rows = (batch.rows as unknown[]).filter((r): r is PlannedSession => {
      const x = r as Partial<PlannedSession> | null;
      return !!x && typeof x === 'object' && typeof x.id === 'string' && typeof x.templateId === 'string' && typeof x.scheduledDate === 'string';
    });
    if (rows.length > 0) out.push({ at: batch.at, rows });
  }
  return out;
}

/** Every row at most once: an old backup brings rows back and the next round takes them away again. */
export function withArchived(archive: readonly ReplacedRowsBatch[] | undefined, rows: readonly PlannedSession[], at: string): ReplacedRowsBatch[] {
  const list = [...(archive ?? [])];
  const known = new Set(list.flatMap((b) => b.rows.map((r) => r.id)));
  const fresh = rows.filter((r) => !known.has(r.id));
  return fresh.length > 0 ? [...list, { at, rows: [...fresh] }] : list;
}

/** The one line in the message of the first clean-up. */
export function replacedNoticeLine(n: number): string {
  return `${n} vervangen ${n === 1 ? 'training' : 'trainingen'} weggehaald`;
}
