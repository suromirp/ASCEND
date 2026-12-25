// Which goal wins when one session serves several active goals. Everything it reads is calculated elsewhere.

import type { ProgressionDecision } from '../../models/progression';

/**
 * Days before the goal in which a taper helps: endurance evidence supports up to about 21 days (E-TAPER-001 and
 * E-TAPER-002). The exact window per sport and person stays a heuristic.
 */
export const TAPER_WINDOW_DAYS = 21;

// The evidence supports 41 to 60% less volume at the end of the taper, with intensity and frequency mostly intact. A
// straight ramp to 50% is our own simplification, not a validated curve per day.
const TAPER_MAX_REDUCTION = 0.5;

export function taperReductionFactor(daysToGoal: number | undefined): number {
  if (daysToGoal === undefined || daysToGoal < 0 || daysToGoal > TAPER_WINDOW_DAYS) return 0;
  return Math.round(((TAPER_WINDOW_DAYS - daysToGoal) / TAPER_WINDOW_DAYS) * TAPER_MAX_REDUCTION * 100) / 100;
}

/** In the taper window every decision becomes 'taper', except 'recover': a real need for recovery is never hidden. */
export function applyTaperOverride(decision: ProgressionDecision, daysToGoal: number | undefined): ProgressionDecision {
  if (daysToGoal === undefined || daysToGoal < 0 || daysToGoal > TAPER_WINDOW_DAYS) return decision;
  if (decision.state === 'recover' || decision.state === 'taper') return decision;

  const factor = taperReductionFactor(daysToGoal);
  const pct = Math.round(factor * 100);

  return {
    ...decision,
    state: 'taper',
    reason: `${decision.reason} Doel is over ${daysToGoal} dag${daysToGoal === 1 ? '' : 'en'}. Afbouwen voor de tocht: ongeveer ${pct}% minder volume, tempo en aantal trainingen blijven ongeveer gelijk.`,
    ruleId: 'HEURISTIC-ADVENTURE-FRESHEN',
    taperReductionFactor: factor,
  };
}
