// The weekdays a session prefers, such as those of the wizard's example. The search in candidatePlacement.ts reads them.

import type { SessionTemplate } from '../../models/training';
import { isoWeekday } from '../../utils/dates';
import type { PlacementRequest } from './candidatePlacement';

interface TentativePlacement { sessionOrDraft: string; date: string }

/** Exported so that a caller can translate the keys in the tentative placements back to templates. */
export function keyForPlacementRequest(request: PlacementRequest, index: number): string {
  return request.sessionId ?? `draft:${index}:${request.template.id}`;
}

// How many sessions are not on their preferred day. Always 0 without preferences, so that the order then stays the
// same.
export function preferenceMisses(placements: readonly TentativePlacement[], preferredByKey: ReadonlyMap<string, number>): number {
  if (preferredByKey.size === 0) return 0;
  let misses = 0;
  for (const p of placements) {
    const want = preferredByKey.get(p.sessionOrDraft);
    if (want !== undefined && isoWeekday(p.date) - 1 !== want) misses++;
  }
  return misses;
}

export function preferredKeys(toPlace: readonly PlacementRequest[]): Map<string, number> {
  const out = new Map<string, number>();
  toPlace.forEach((r, i) => {
    if (r.preferredWeekday !== undefined) out.set(keyForPlacementRequest(r, i), r.preferredWeekday);
  });
  return out;
}

// Every session on its preferred day, when each has one and the hard limits allow it.
export function preferredWeek(
  toPlace: PlacementRequest[],
  hardValidDatesProvider: (template: SessionTemplate, tentativePlacements: TentativePlacement[]) => string[],
): { placements: TentativePlacement[]; placedIndices: Set<number> } | undefined {
  const placements: TentativePlacement[] = [];
  for (const [i, request] of toPlace.entries()) {
    if (request.preferredWeekday === undefined) return undefined;
    const date = hardValidDatesProvider(request.template, placements).find((d) => isoWeekday(d) - 1 === request.preferredWeekday);
    if (!date) return undefined;
    placements.push({ sessionOrDraft: keyForPlacementRequest(request, i), date });
  }
  return { placements, placedIndices: new Set(toPlace.keys()) };
}
