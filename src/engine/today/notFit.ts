// "Niet fit" on the mission card. The person says why and the app works out the move: no rule speaks here by itself.
// The move comes from the same suggestions as "Verplaatsen", so it obeys the same day rules.

import type { MoveSuggestion } from '../week/moveSuggestions';

export type NotFitReason = 'tired' | 'noTime' | 'pain' | 'ill';
export const NOT_FIT_REASONS: readonly NotFitReason[] = ['tired', 'noTime', 'pain', 'ill'];

/** The nearest day that needs no further question. A day that asks one (the same training twice) stays with "Verplaatsen". */
export function bestMove(suggestions: readonly MoveSuggestion[]): MoveSuggestion | undefined {
  return suggestions.find((s) => !s.twice && !s.proposal.confirm && s.proposal.changes.length > 0);
}

export interface PlannedName {
  id: string;
  date: string;
  name: string;
}

export interface MoveDay {
  date: string;
  // What stands on this day, before and after the move. Empty is a day without training.
  now: string[];
  later: string[];
}

/** Every day the move touches, in order, with what stands there before and after. */
export function movePreview(suggestion: Pick<MoveSuggestion, 'proposal'>, planned: readonly PlannedName[]): MoveDay[] {
  const changes = suggestion.proposal.changes.filter((c) => c.fromDate !== c.toDate);
  const dates = [...new Set(changes.flatMap((c) => [c.fromDate, c.toDate]))].sort();
  const moving = new Map(changes.map((c) => [c.sessionId, c]));
  return dates.map((date) => ({
    date,
    now: planned.filter((p) => p.date === date).map((p) => p.name),
    later: [
      ...planned.filter((p) => p.date === date && !moving.has(p.id)).map((p) => p.name),
      ...changes.filter((c) => c.toDate === date).map((c) => planned.find((p) => p.id === c.sessionId)?.name ?? c.templateName),
    ],
  }));
}
