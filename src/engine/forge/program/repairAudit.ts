// What the planning round changed in the duration or the kind of a training, as lines for the record of the weekly
// check. The message on the screen lives only in memory; this record stays, so the log of proposals can still show it
// later. Every round writes a new record and never rewrites one. A training that only changed day, was added or taken
// out is not in it, because its duration stayed the same.

import type { Program } from '../../../models/program';
import type { PlanChangeItem, PlanChangeProposal, RecentPlanChange } from '../../../models/planChange';
import type { PlannedSession, SessionTemplate } from '../../../models/training';
import { plannedMinutesOf } from '../../planning/substitutions';

const SOURCE = 'engine/weekValidator.ts';

export interface RepairAuditInput {
  /** The trainings the round changed and that the message names. */
  ids: readonly string[];
  /** As they were stored before the round, and as the round left them. */
  before: ReadonlyMap<string, PlannedSession>;
  after: ReadonlyMap<string, PlannedSession>;
  templates: ReadonlyMap<string, SessionTemplate>;
  program: Program | null;
  /** The line of the message for that training, as the reason. */
  reasonOf?: (id: string) => string | undefined;
}

export function repairAuditItems(input: RepairAuditInput): PlanChangeItem[] {
  const items: PlanChangeItem[] = [];
  for (const id of new Set(input.ids)) {
    const was = input.before.get(id);
    const now = input.after.get(id);
    if (!was || !now || was.status === 'skipped' || now.status === 'skipped') continue;
    const tWas = input.templates.get(was.templateId);
    const tNow = input.templates.get(now.templateId);
    if (!tWas || !tNow) continue;
    const fromMinutes = plannedMinutesOf(was, tWas, input.program);
    const toMinutes = plannedMinutesOf(now, tNow, input.program);
    const kind = was.templateId !== now.templateId;
    if (!kind && fromMinutes === toMinutes) continue;
    const reason = input.reasonOf?.(id);
    items.push({
      plannedSessionId: id,
      action: 'move',
      fromDate: was.scheduledDate,
      toDate: now.scheduledDate,
      fromMinutes,
      toMinutes,
      ...(kind ? { templateId: now.templateId } : {}),
      ...(reason ? { reason } : {}),
      generatedBy: [SOURCE],
    });
  }
  return items;
}

export const PLAN_CHECK_WHY = 'Na elke wijziging gaan je weken langs vaste regels: elke week een lege dag, niet te veel op een dag, genoeg ruimte tussen zware dagen, frisse benen voor een test. Wat vanzelf gepland was, wordt dan rechtgezet. Wat jij zelf zette en je test of wedstrijd schuiven nooit; daarvoor krijg je een voorstel.';

/**
 * The record of one round of the weekly check, already decided (accepted). A new id per round; an earlier record
 * stays as it is.
 */
export function planCheckRecord(repaired: { lines: readonly string[]; items?: readonly PlanChangeItem[] }, id: string, now: string): PlanChangeProposal {
  return {
    id,
    trigger: 'plan_check',
    issue: 'Weekcontrole',
    changes: [...(repaired.items ?? [])],
    alternatives: [],
    consequences: repaired.lines.join('; '),
    explanation: PLAN_CHECK_WHY,
    createdAt: now,
    resolvedAt: now,
    resolution: 'accepted',
  };
}

// When the round comes within 15 seconds after a change of yours (moving, an Akkoord), its lines join that message,
// and undo puts everything back to before your change. The record of the round goes along (`alsoReverts`), so undo
// also turns that record back (undoPlanChange.ts). Otherwise a change of the round would stay listed while the row
// was already back.
const JOIN_WINDOW_MS = 15_000;

export function joinsNotice(prev: RecentPlanChange | null, nowMs: number): prev is RecentPlanChange {
  return !!prev && !prev.failed && prev.trigger !== 'plan_check' && nowMs - Date.parse(prev.createdAt) < JOIN_WINDOW_MS;
}

export function joinPlanCheck(
  prev: RecentPlanChange,
  repaired: { lines: readonly string[]; stored: readonly PlannedSession[]; addedIds?: readonly string[] },
  recordId: string,
): RecentPlanChange {
  const known = new Set(prev.before.map((s) => s.id));
  return {
    ...prev,
    lines: [...prev.lines, ...repaired.lines],
    before: [...prev.before, ...repaired.stored.filter((s) => !known.has(s.id))],
    addedIds: [...prev.addedIds, ...(repaired.addedIds ?? [])],
    alsoReverts: [...(prev.alsoReverts ?? []), recordId],
    alsoRevertLines: { ...prev.alsoRevertLines, [recordId]: [...repaired.lines] },
  };
}
