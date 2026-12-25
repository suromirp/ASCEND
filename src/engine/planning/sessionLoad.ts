// One currency for load: minutes times how hard it felt (RPE, 0 to 10). Without an answer the RPE is assumed from
// the intended intensity, and the caller can tell. An assumed value counts one point higher, to stay on the safe
// side.

import type { SessionLog } from '../../models/training';
import { PLANNED_RPE } from '../body/legFatigue';
import { EASY_PART_RPE, type EffortSplit } from '../running/testEffortSplit';

export type FeltWord = 'rustig' | 'pittig' | 'zwaar' | 'heel-zwaar';

export const FELT_RPE: Record<FeltWord, number> = { rustig: 3, pittig: 5, zwaar: 7, 'heel-zwaar': 9 };
export const FELT_LABEL: Record<FeltWord, string> = { rustig: 'Rustig', pittig: 'Pittig', zwaar: 'Zwaar', 'heel-zwaar': 'Heel zwaar' };

/** The nearest word. */
export function feltWordOf(rpe: number): FeltWord {
  return (Object.keys(FELT_RPE) as FeltWord[]).reduce((best, w) => (Math.abs(FELT_RPE[w] - rpe) < Math.abs(FELT_RPE[best] - rpe) ? w : best), 'rustig');
}

/** Only while there is no answer of your own: a given RPE is never overwritten. */
export function mayAskFelt(log: Pick<SessionLog, 'rpe' | 'rpeAssumed'>): boolean {
  return log.rpe === undefined || log.rpeAssumed === true;
}

export function assumedRpe(intensity: 'low' | 'moderate' | 'high'): number {
  return PLANNED_RPE[intensity] ?? PLANNED_RPE.moderate;
}

export interface SessionLoad {
  load: number;
  rpe: number;
  assumed: boolean;
}

/**
 * `intensity` is used only for a log without an RPE. With `split`, a test with warm-up and cool-down, the hard
 * minutes count at the RPE and the rest at `EASY_PART_RPE`, never above the RPE itself.
 */
export function sessionLoad(log: Pick<SessionLog, 'durationMinutes' | 'rpe' | 'rpeAssumed'>, intensity: 'low' | 'moderate' | 'high', split?: EffortSplit): SessionLoad {
  const minutes = Math.max(0, log.durationMinutes || 0);
  const given = typeof log.rpe === 'number' && Number.isFinite(log.rpe) ? Math.min(10, Math.max(0, log.rpe)) : undefined;
  const assumed = given === undefined || log.rpeAssumed === true;
  const base = given ?? assumedRpe(intensity);
  const rpe = assumed ? Math.min(10, base + 1) : base;
  if (split) return { load: Math.round(split.hardMinutes * rpe + split.easyMinutes * Math.min(EASY_PART_RPE, rpe)), rpe, assumed };
  return { load: Math.round(minutes * rpe), rpe, assumed };
}
