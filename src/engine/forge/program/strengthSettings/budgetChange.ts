import { isRecord, isNum } from '../../../../utils/guards';
import { stableJson } from '../../../planning/weeklyPrescriptionDiff';
import type { MuscleGroup } from '../../../../models/exercise';
import { isRealDay, isMuscle } from './storedValues';

/** One change of a muscle budget. A row is never rewritten. */
export interface BudgetChange {
  date: string;
  muscle: MuscleGroup;
  from: number;
  to: number;
  reason: string;
}
export const BUDGET_CHANGE_LIMITS = { maxRows: 2000, maxReason: 200, maxSets: 40 };

// Undefined for a broken row: no real date, no muscle, sets that are no number of 0 or more, or no reason. Otherwise
// a stored row stays exactly as it was: nothing is cut off and the reason is not rewritten.
export function intactBudgetChange(raw: unknown): BudgetChange | undefined {
  if (!isRecord(raw) || !isRealDay(raw.date) || !isMuscle(raw.muscle)) return undefined;
  const sets = (v: unknown) => isNum(v) && v >= 0;
  if (!sets(raw.from) || !sets(raw.to)) return undefined;
  if (typeof raw.reason !== 'string' || raw.reason.trim() === '') return undefined;
  return { date: raw.date, muscle: raw.muscle, from: raw.from as number, to: raw.to as number, reason: raw.reason };
}

/**
 * What a backup of budgetChanges keeps: all rows that are not broken, in their own order. Nothing is rewritten,
 * sorted or cut off.
 */
export function cleanBudgetChanges(raw: unknown): BudgetChange[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.map(intactBudgetChange).filter((c): c is BudgetChange => !!c);
}

/** For a full restore: no row is lost, and on the same day the device keeps the last one. */
export function mergeBudgetChanges(backup: readonly BudgetChange[] = [], device: readonly BudgetChange[] = []): BudgetChange[] {
  const mine = new Set(device.map((row) => stableJson(row)));
  const only = backup.filter((row) => !mine.has(stableJson(row)));
  return [...only, ...device].sort((a, b) => a.date.localeCompare(b.date)).slice(-BUDGET_CHANGE_LIMITS.maxRows);
}
