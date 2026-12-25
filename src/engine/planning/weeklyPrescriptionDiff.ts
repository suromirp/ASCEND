// The engine computes everything again on each opening, with new ids and times. This keeps only what differs in
// content, so nothing is written or reported when nothing changed. Ids, times and the days to the goal do not count
// as content.

import type { TrainingPrescription } from '../../models/prescription';
import type { WeeklyPrescription } from '../../models/weeklyPrescription';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';

/** Sorted keys, so the order in which fields were made or read back does not matter. */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const sorted: Record<string, unknown> = {};
      for (const k of Object.keys(v).sort()) sorted[k] = (v as Record<string, unknown>)[k];
      return sorted;
    }
    return v;
  });
}

function weeklyPrescriptionContent(wp: WeeklyPrescription): string {
  return stableJson({
    ...wp,
    id: undefined,
    computedAt: undefined,
    lines: wp.lines.map((l) => ({ ...l, id: undefined })),
    goalSnapshot: wp.goalSnapshot.map((g) => g.goalId).sort(),
  });
}

function trainingPrescriptionContent(p: TrainingPrescription): string {
  return stableJson({ ...p, id: undefined, createdAt: undefined });
}

export interface WeeklyPrescriptionDelta {
  // Without a 'replace' whose prescription kept the same content.
  changes: PlanChangeItem[];
  trainingToWrite: TrainingPrescription[];
  weeklyToWrite: WeeklyPrescription[];
}

export function diffWeeklyPrescriptionPlan(
  fresh: { prescriptions: WeeklyPrescription[]; newTrainingPrescriptions: TrainingPrescription[]; changes: PlanChangeItem[] },
  stored: { weekly: WeeklyPrescription[]; training: TrainingPrescription[] },
): WeeklyPrescriptionDelta {
  const storedWeekByStart = new Map(stored.weekly.map((w) => [w.weekStartDate, weeklyPrescriptionContent(w)]));
  const weeklyToWrite = fresh.prescriptions.filter((w) => storedWeekByStart.get(w.weekStartDate) !== weeklyPrescriptionContent(w));

  const storedTrainingBySession = new Map(stored.training.map((p) => [p.plannedSessionId, trainingPrescriptionContent(p)]));
  const unchangedTraining = new Set<string>();
  const trainingToWrite: TrainingPrescription[] = [];
  for (const p of fresh.newTrainingPrescriptions) {
    if (storedTrainingBySession.get(p.plannedSessionId) === trainingPrescriptionContent(p)) unchangedTraining.add(p.id);
    else trainingToWrite.push(p);
  }

  const changes = fresh.changes.filter((c) => !(c.newPrescriptionId && unchangedTraining.has(c.newPrescriptionId)));
  return { changes, trainingToWrite, weeklyToWrite };
}

/**
 * Keeps only the changes that the planning run leaves in place. The run wins: without this the prescription puts
 * back at every opening what the run takes out, and the same notice keeps returning.
 * `after` is the result of the run over the plan with these changes in it.
 */
export function changesTheRoundKeeps(changes: PlanChangeItem[], before: PlannedSession[], after: PlannedSession[]): PlanChangeItem[] {
  const beforeById = new Map(before.map((s) => [s.id, s]));
  const afterById = new Map(after.map((s) => [s.id, s]));
  const live = (s: PlannedSession | undefined): s is PlannedSession => !!s && s.status !== 'skipped';
  // Each addition takes one, so two additions cannot claim the same row.
  const fresh = new Map<string, number>();
  for (const s of after) {
    if (beforeById.has(s.id) || !live(s)) continue;
    const key = `${s.templateId}|${s.scheduledDate}`;
    fresh.set(key, (fresh.get(key) ?? 0) + 1);
  }
  const kept = changes.filter((c) => {
    if (c.action === 'add' && c.newSessionDraft) {
      const { templateId, scheduledDate } = c.newSessionDraft;
      // An 'add' with the id of a skipped row brings that row back.
      if (c.plannedSessionId) {
        const now = afterById.get(c.plannedSessionId);
        return live(now) && now.templateId === templateId && now.scheduledDate === scheduledDate;
      }
      const key = `${templateId}|${scheduledDate}`;
      const left = fresh.get(key) ?? 0;
      if (left <= 0) return false;
      fresh.set(key, left - 1);
      return true;
    }
    if ((c.action === 'move' || c.action === 'swap') && c.plannedSessionId && c.toDate) {
      const was = beforeById.get(c.plannedSessionId);
      const now = afterById.get(c.plannedSessionId);
      return live(now) && now.scheduledDate === c.toDate && (!was || now.templateId === was.templateId);
    }
    // The run brought the row back, so it was not removed.
    if (c.action === 'remove' && c.plannedSessionId) return !live(afterById.get(c.plannedSessionId));
    return true;
  });
  // A swap is always a pair: without one half the other goes too.
  const pairs = kept.filter((c) => c.action !== 'swap' || kept.some((o) => o.action === 'swap' && o.plannedSessionId === c.pairedWithSessionId));
  // A removal belongs to the addition that takes its place, so they stay or go together.
  return withoutOrphanedRemovals(withoutOrphanedAdds(pairs, changes), changes);
}

// Only then can the run undo it.
const touchesRow = (c: PlanChangeItem) => c.action === 'add' || c.action === 'move' || c.action === 'swap' || c.action === 'remove';

/**
 * Repeats until the run removes nothing more, because a training may only stand thanks to one that just dropped
 * out. Without a result the run confirmed within `checks` rounds, only the changes that touch no row are left.
 */
export async function settleWithRound(
  changes: PlanChangeItem[],
  round: (current: PlanChangeItem[]) => Promise<PlanChangeItem[]>,
  checks: number,
): Promise<PlanChangeItem[]> {
  let current = changes;
  for (let i = 0; i < checks; i++) {
    if (!current.some(touchesRow)) return current;
    const kept = await round(current);
    if (kept.length === current.length) return current;
    current = kept;
  }
  // Not confirmed, so no row is added, removed or moved.
  return current.filter((c) => !touchesRow(c));
}

// When the removal drops out, so does the addition that would take its place. Otherwise a full week gets an extra
// training instead of a replacement.
function withoutOrphanedAdds(kept: PlanChangeItem[], all: PlanChangeItem[]): PlanChangeItem[] {
  const stays = new Set(kept);
  const letGo = new Set(all.filter((c) => c.action === 'remove' && c.plannedSessionId && !stays.has(c)).map((c) => c.plannedSessionId));
  if (letGo.size === 0) return kept;
  return kept.filter((c) => !(c.action === 'add' && c.replacesSessionId && letGo.has(c.replacesSessionId)));
}

// In a week without a free day the new training takes the day of another one, marked by `replacesSessionId`. When
// the addition drops out the removal goes too, or the week loses a training without a replacement. A removal
// without that link stays.
function withoutOrphanedRemovals(kept: PlanChangeItem[], all: PlanChangeItem[]): PlanChangeItem[] {
  const stays = new Set(kept);
  // Per dropped addition: the row it would replace, and its day.
  const letGo = new Map<string, string>();
  for (const c of all) {
    if (c.action !== 'add' || !c.replacesSessionId || !c.newSessionDraft || stays.has(c)) continue;
    letGo.set(c.replacesSessionId, c.newSessionDraft.scheduledDate);
  }
  if (letGo.size === 0) return kept;
  return kept.filter((c) => {
    if (c.action !== 'remove' || !c.plannedSessionId) return true;
    // The same row on the same day.
    const day = letGo.get(c.plannedSessionId);
    return !(day && (c.fromDate ?? c.toDate) === day);
  });
}

/** Drops additions and moves on a blocked day and additions of a kind you said no to, together with the removal that belongs to them. */
export function changesOnAllowedDays(changes: PlanChangeItem[], blockedDay: (date: string) => boolean, declinedKind: (templateId: string) => boolean = () => false): PlanChangeItem[] {
  const allowed = changes.filter((c) => {
    const day = c.action === 'add' ? c.newSessionDraft?.scheduledDate : c.action === 'move' ? c.toDate : undefined;
    return (!day || !blockedDay(day)) && !(c.action === 'add' && c.newSessionDraft && declinedKind(c.newSessionDraft.templateId));
  });
  return withoutOrphanedRemovals(allowed, changes);
}

export const samePlannedSession = (a: PlannedSession, b: PlannedSession) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What counts as a change of the plan, for the notice, the question and the change log. A 'replace' or 'reduce'
 * only counts when the row itself differs: otherwise it is a new calculation, and every week would report changes
 * that nobody can see. When the row does differ it is reported as usual, never silently.
 */
export function realPlanChanges(
  changes: PlanChangeItem[],
  opts: { before: PlannedSession[]; after: PlannedSession[] },
): PlanChangeItem[] {
  const beforeById = new Map(opts.before.map((s) => [s.id, s]));
  const afterById = new Map(opts.after.map((s) => [s.id, s]));
  return changes.filter((c) => {
    if (c.action === 'keep') return false;
    if (c.action !== 'replace' && c.action !== 'reduce') return true;
    const before = c.plannedSessionId ? beforeById.get(c.plannedSessionId) : undefined;
    const after = c.plannedSessionId ? afterById.get(c.plannedSessionId) : undefined;
    return !(before && after && samePlannedSession(before, after));
  });
}
