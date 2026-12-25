// Which direction counts as better belongs to the unit and not to the capability: a lower running pace and a higher
// cycling power are both an improvement within the same dimension.

import { formatNumberNL } from '../utils/number';

export type Unit =
  | 'km' | 'min' | 'min_per_km' | 'watts' | 'kg'
  | 'm_elevation_gain' | 'm_elevation_loss' | 'days' | 'bpm';

export type ComparisonDirection = 'higher_is_more' | 'lower_is_more';

export const UNIT_COMPARISON_DIRECTION: Record<Unit, ComparisonDirection> = {
  km: 'higher_is_more',
  min: 'higher_is_more',
  min_per_km: 'lower_is_more',
  watts: 'higher_is_more',
  kg: 'higher_is_more',
  m_elevation_gain: 'higher_is_more',
  m_elevation_loss: 'higher_is_more',
  days: 'higher_is_more',
  bpm: 'higher_is_more',
};

export interface MeasuredValue {
  amount: number;
  unit: Unit;
}

/** The label on screen. The unit key itself is never shown. */
export const UNIT_LABEL: Record<Unit, string> = {
  km: 'km',
  min: 'min',
  min_per_km: 'min/km',
  watts: 'W',
  kg: 'kg',
  m_elevation_gain: 'm',
  m_elevation_loss: 'm',
  days: 'dagen',
  bpm: 'bpm',
};

function formatPace(minPerKm: number): string {
  const totalSeconds = Math.round(minPerKm * 60);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')} min/km`;
}

/** The one place that turns a value into text, so no screen shows a raw number or a unit key. */
export function formatMeasuredValue(value: MeasuredValue): string {
  if (value.unit === 'min_per_km') return formatPace(value.amount);
  const decimals = value.unit === 'm_elevation_gain' || value.unit === 'm_elevation_loss' || value.unit === 'days' ? 0 : 1;
  return `${formatNumberNL(value.amount, decimals)} ${UNIT_LABEL[value.unit]}`;
}

/** Long times read as hours: "5 u 30 min", not "330 min". */
export function formatCapabilityValue(value: MeasuredValue): string {
  if (value.unit === 'min' && value.amount >= 60) {
    const h = Math.floor(value.amount / 60);
    const m = Math.round(value.amount % 60);
    return m > 0 ? `${h} u ${m} min` : `${h} uur`;
  }
  if (value.unit === 'm_elevation_gain') return `${formatNumberNL(value.amount, 0)} m D+`;
  if (value.unit === 'm_elevation_loss') return `${formatNumberNL(value.amount, 0)} m D−`;
  return formatMeasuredValue(value);
}
