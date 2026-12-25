// What the sheet of a proposal (useHorizonChange.tsx) and a screen that draws one live (live/goalPlan.ts) share: the
// answer about a race day you fixed, two goals that come too close, and what is said after Akkoord.

import { withAcceptedConflicts, withResolvedConflicts, type HorizonApplyStatus, type HorizonChangeInput, type HorizonPlan } from '../../storage/planning/horizonPlan';
import { inputAgain } from '../../storage/planning/weekendConsent';

const STALE_NOTE = 'Je planning veranderde net nog. Er is niets aangepast; kies het opnieuw om het voorstel met de planning van nu te zien.';
// Only said when everything is back as it was; horizonPlan.ts puts it back first.
export const FAILED_NOTE = 'Het lukte niet om je planning nu bij te werken. Er is niets aangepast; probeer het zo nog eens.';
const PENDING_NOTE = 'Je planning wordt nog bijgewerkt. Zodra het klaar is, zie je onderin wat er veranderde, met ongedaan maken.';
const PARTIAL_NOTE = 'Dit lukte maar half. Onderin zie je wat er wel veranderde; met ongedaan maken zet je het terug.';
export const APPLIED_NOTE = 'Gelukt, het staat in je planning. Onderin zie je wat er veranderde en kun je het ongedaan maken.';
const LENGTHS_NOTE = 'Opgeslagen. Je trainingen blijven op hun dag en krijgen de lengte uit het voorstel.';
const UNCHANGED_NOTE = 'Opgeslagen. Je planning kon gewoon blijven zoals ze was.';
const NOTE_FOR: Record<HorizonApplyStatus, string> = {
  applied: APPLIED_NOTE, unchanged: UNCHANGED_NOTE, stale: STALE_NOTE, failed: FAILED_NOTE, pending: PENDING_NOTE, partial: PARTIAL_NOTE,
};
export const BOTH_NOTE = 'Je houdt allebei de doelen op hun datum. Je hoort hier niets meer over zolang de datums niet veranderen. De veiligheidsgrenzen tussen zware beendagen blijven gelden.';
export const TOO_SLOW_NOTE = 'Het voorstel maken duurde te lang. Er is niets veranderd. Probeer het nog eens.';
export const PROPOSAL_MS = 30000;

export const isStored = (status: HorizonApplyStatus): boolean => status === 'applied' || status === 'unchanged' || status === 'partial';

/** Nothing moved, but sessions got another length: it says that, and not that everything stayed. */
export const outcomeNote = (plan: HorizonPlan, status: HorizonApplyStatus): string =>
  (status === 'unchanged' && (plan.lengths.length > 0 || plan.hikes || plan.input.sameDays) ? LENGTHS_NOTE : NOTE_FOR[status]);

export type RaceAnswer = 'keep' | 'drop';
type Replan = (input: HorizonChangeInput) => Promise<HorizonPlan>;

export function withRaceAnswer(plan: HorizonPlan, answer: RaceAnswer, replan: Replan): Promise<HorizonPlan> {
  const ids = (plan.asksRaces ?? []).map((r) => r.id);
  return replan({ ...inputAgain(plan), ...(answer === 'drop' ? { dropRaces: ids } : { dropRaces: [], keepRaces: ids }) });
}

/** The proposal that keeps both goals on their dates ("Toch allebei"). */
export const keepingBoth = async (plan: HorizonPlan, replan: Replan): Promise<HorizonPlan> => replan(await withAcceptedConflicts(inputAgain(plan), plan.conflicts ?? []));

/**
 * What ASCEND suggests for two goals too close together (goalConflicts.ts): a shorter taper or a lower label. The notes
 * still say what collided. A collision it only tells about leaves the proposal as it is.
 */
export async function followingAdvice(plan: HorizonPlan, replan: Replan): Promise<HorizonPlan> {
  const conflicts = plan.conflicts ?? [];
  if (!conflicts.some((c) => c.resolution.kind !== 'tell')) return plan;
  const resolved = await replan(await withResolvedConflicts(inputAgain(plan), conflicts));
  return { ...resolved, notes: [...new Set([...conflicts.flatMap((c) => [c.message, c.suggestion]), ...resolved.notes])] };
}
