// The focus block: the groups, how long it runs and the proposal for the next focus. It calculates and proposes only,
// and never plans or writes: a focus is always a proposal with Akkoord, and what happens then is up to the caller.

import type { MuscleGroup } from '../../../models/exercise';
import { PHASE_TAPER } from '../../../models/program';
import { addDays } from '../../../utils/dates';
import { type FocusGroupId } from '../session/forgeReasons';
import { PHASE_MOUNTAIN, PHASE_EXPEDITION } from '../../planning/programLayout';

export type { FocusGroupId } from '../session/forgeReasons';

/** One focus at a time, from these groups. Their order also decides when all else is equal. */
export const FOCUS_GROUPS: Readonly<Record<FocusGroupId, readonly MuscleGroup[]>> = {
  rug: ['lats', 'upper_back', 'rear_delts'],
  borst: ['chest'],
  schouders: ['side_delts', 'rear_delts'],
  armen: ['biceps', 'triceps'],
  benen: ['quadriceps', 'hamstrings', 'glutes'],
  bil: ['glutes'],
  kuit: ['calves'],
};
export const FOCUS_ORDER: readonly FocusGroupId[] = ['rug', 'borst', 'schouders', 'armen', 'benen', 'bil', 'kuit'];
export const FOCUS_LABEL: Record<FocusGroupId, string> = { rug: 'Rug', borst: 'Borst', schouders: 'Schouders', armen: 'Armen', benen: 'Benen', bil: 'Bil', kuit: 'Kuit' };

// 6 to 8 weeks, advice 8, the same as the block.
const FOCUS_WEEKS = { min: 6, max: 8, advice: 8 } as const;
export const focusWeeks = (weeks: number | undefined): number =>
  Math.min(FOCUS_WEEKS.max, Math.max(FOCUS_WEEKS.min, Math.round(Number.isFinite(weeks) ? (weeks as number) : FOCUS_WEEKS.advice)));

/** A stored focus (forgePlan[strategyId].focus). */
export interface StoredFocus {
  muscles: readonly MuscleGroup[];
  from: string;
}

/** Exactly the same muscles, otherwise no group (a choice of your own). */
export function groupOfFocus(muscles: readonly MuscleGroup[]): FocusGroupId | undefined {
  const set = new Set(muscles);
  return FOCUS_ORDER.find((g) => FOCUS_GROUPS[g].length === set.size && FOCUS_GROUPS[g].every((m) => set.has(m)));
}

// No focus on legs (or glutes) in the mountain, expedition and taper phases. Without a phase, and in maintenance, it
// is allowed.
const NO_LEG_FOCUS = new Set<string>([PHASE_MOUNTAIN, PHASE_EXPEDITION, PHASE_TAPER]);
export function focusAllowed(group: FocusGroupId, phaseId?: string): boolean {
  if (group !== 'benen' && group !== 'bil') return true;
  return !phaseId || !NO_LEG_FOCUS.has(phaseId);
}

type FocusState = 'geen' | 'loopt' | 'bijna_klaar' | 'klaar';
export interface FocusBlock {
  state: FocusState;
  group?: FocusGroupId;
  /** The week of the block (1 is the first); 0 without a focus or before the start. */
  week: number;
  weeks: number;
  /** The first day after the block. */
  endsOn?: string;
}

/**
 * Where a focus block stands on `date`. In the last week it is nearly done, and then the proposal comes, so you can
 * choose before the block ends.
 */
export function focusBlock(args: { focus: StoredFocus | undefined; date: string; weeks?: number }): FocusBlock {
  const weeks = focusWeeks(args.weeks);
  const f = args.focus;
  if (!f || f.muscles.length === 0) return { state: 'geen', week: 0, weeks };
  const group = groupOfFocus(f.muscles);
  const endsOn = addDays(f.from, weeks * 7);
  const base = { weeks, endsOn, ...(group ? { group } : {}) };
  if (args.date < f.from) return { state: 'geen', week: 0, ...base };
  if (args.date >= endsOn) return { state: 'klaar', week: weeks, ...base };
  const days = Math.round((Date.parse(`${args.date}T00:00:00Z`) - Date.parse(`${f.from}T00:00:00Z`)) / 86_400_000);
  const week = Math.floor(days / 7) + 1;
  return { state: week >= weeks ? 'bijna_klaar' : 'loopt', week, ...base };
}
