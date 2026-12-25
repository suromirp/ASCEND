import type { HorizonDiff } from '../../engine/goals/horizonChange';
import type { SessionTemplate } from '../../models/training';

/** A first plan only adds. Its rest days are no trainings, and the sheet lists the first two weeks. */
export function firstPlanSummary(diff: HorizonDiff, templates: SessionTemplate[]): string | undefined {
  if (diff.counts.moved || diff.counts.changed || diff.counts.removed) return undefined;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const trains = diff.items.some((i) => { const t = i.newSessionDraft && byId.get(i.newSessionDraft.templateId); return !!t && t.type !== 'recovery'; });
  // No total: a number for months ahead only scares who starts.
  return trains ? 'Hieronder je eerste twee weken.' : undefined;
}
