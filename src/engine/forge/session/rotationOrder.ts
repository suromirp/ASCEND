// Keeps the sessions of a split in their own order within a week. Bovenlichaam A and B have the same type, duration
// and load, so the placement search has no reason to put A before B, but a split does. This only swaps dates between
// such interchangeable sessions, so a valid placement stays valid and costs the same.

import type { SessionTemplate } from '../../../models/training';
import { resolveEffectiveStressProfile } from '../../body/stressProfile';

export interface DatedPlacement {
  sessionOrDraft: string;
  date: string;
}

export function interchangeKey(template: SessionTemplate): string {
  return JSON.stringify([template.type, template.durationVariants.full, resolveEffectiveStressProfile(template)]);
}

/** First the weekday the template was designed for, then the name, with "Dag 2" before "Dag 10". */
export function compareRotation(a: SessionTemplate, b: SessionTemplate): number {
  return (a.defaultDayOfWeek ?? 99) - (b.defaultDayOfWeek ?? 99) || a.name.localeCompare(b.name, 'nl', { numeric: true }) || a.id.localeCompare(b.id);
}

export function orderRotation(placements: DatedPlacement[], templateOf: (key: string) => SessionTemplate | undefined): DatedPlacement[] {
  const groups = new Map<string, DatedPlacement[]>();
  for (const p of placements) {
    const template = templateOf(p.sessionOrDraft);
    if (!template) continue;
    const key = interchangeKey(template);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const newDate = new Map<string, string>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const dates = group.map((p) => p.date).sort();
    const ordered = [...group].sort((a, b) => compareRotation(templateOf(a.sessionOrDraft)!, templateOf(b.sessionOrDraft)!) || a.date.localeCompare(b.date));
    ordered.forEach((p, i) => newDate.set(p.sessionOrDraft, dates[i]));
  }
  return placements.map((p) => ({ ...p, date: newDate.get(p.sessionOrDraft) ?? p.date }));
}
