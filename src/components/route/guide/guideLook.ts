import type { Ground } from '../../../engine/route/turns/terrain';
import { formatNumberNL } from '../../../utils/number';

/** By `steepnessOf`: up to 3, 6 and 10 per cent, and steeper. */
export const CLIMB_COLOR = ['var(--color-climb-0)', 'var(--color-climb-1)', 'var(--color-climb-2)', 'var(--color-climb-3)'];
export const GROUND_COLOR: Record<Ground, string> = { paved: 'var(--color-ground-paved)', gravel: 'var(--color-ground-gravel)', path: 'var(--color-ground-path)' };

/** Whole per cents: against the Dutch height survey nine of ten slopes were right within one. */
export const percentText = (grade: number): string => wholeText(grade * 100);

export const wholeText = (n: number): string => String(Math.round(n) || 0).replace('-', '\u2212');

/** In steps you can see while running: 40 m, 350 m, 1,2 km. */
export function metresText(m: number): { value: string; unit: 'm' | 'km' } {
  return m < 995 ? { value: String(Math.max(10, Math.round(m / 10) * 10)), unit: 'm' } : { value: formatNumberNL(m / 1000, 1), unit: 'km' };
}
