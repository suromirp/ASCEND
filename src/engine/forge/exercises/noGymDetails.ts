// Apart from noGym.ts, so that the leave rules can use it without an import cycle.

import type { LeavePeriod, NoGymDetails } from '../../../models/leave';

// Only a period without a gym puts this session on the plan.
export const BODYWEIGHT_TEMPLATE_ID = 'tpl_bodyweight';

export const NO_GYM_ADVICE: NoGymDetails = { amount: 'light', strength: 'bodyweight', hills: false };

export function isNoGymDetails(v: unknown): v is NoGymDetails {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const d = v as Record<string, unknown>;
  return (d.amount === 'light' || d.amount === 'normal') && (d.strength === 'bodyweight' || d.strength === 'drop') && typeof d.hills === 'boolean';
}

/** The advice where the choices are missing or damaged. */
export function resolveNoGym(period: Pick<LeavePeriod, 'noGym'> | undefined): NoGymDetails {
  return isNoGymDetails(period?.noGym) ? period.noGym : NO_GYM_ADVICE;
}

/** Only strength is off, and running goes on as planned: a week without strength, at home or away. */
export function onlyStrengthOff(period: Pick<LeavePeriod, 'kind' | 'noGym'>): boolean {
  const d = resolveNoGym(period);
  return period.kind === 'no_gym' && d.amount === 'normal' && d.strength === 'drop' && !d.hills;
}

export function noGymLine(period: Pick<LeavePeriod, 'noGym'>): string {
  const d = resolveNoGym(period);
  if (d.strength === 'drop' && !d.hills) return 'Alleen lopen';
  return ['Lopen', ...(d.strength === 'bodyweight' ? ['eigen gewicht'] : []), ...(d.hills ? ['rustig heuvels op'] : [])].join(', ');
}
