// Limits for what someone types, each with a short text, so that nothing disappears without an explanation.

import { thresholdText } from '../../../text/threshold';
import type { HeartRateSettings } from '../../body/heartRateZones';

/** In minutes. A training of more than ten hours is almost always a typo (999). */
export const LONG_SESSION_MIN = 600;

/** The duration as it is stored: empty, 0, negative or no number is 0, which means no duration. */
export function entryMinutes(value: number | '' | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

/** A training without a duration does not exist, so saving stays off, with this text under the field. */
export const SHORT_DURATION_TEXT = 'Vul een duur in van minstens 1 minuut.';

export function durationTooShort(value: number | '' | undefined): boolean {
  return entryMinutes(value) < 1;
}

/** A distance or height you type: 0 means "I do not know" and becomes empty, so that the log never says "0 km". */
export function entryAmount(value: number | '' | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

export function durationNeedsCheck(minutes: number): boolean {
  return minutes > LONG_SESSION_MIN;
}

export function longDurationText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${minutes} min is ${h} uur${m > 0 ? ` en ${m} min` : ''}`;
}

export type HeartRateField = keyof HeartRateSettings;

const HEART_RATE_LIMITS: Record<HeartRateField, [number, number]> = {
  lthr: [100, 220],
  lt1Hr: [80, 210],
  maxHr: [120, 230],
  restingHr: [30, 110],
};

const LABEL: Record<HeartRateField, string> = { lthr: 'Je drempelhartslag', lt1Hr: thresholdText.firstName, maxHr: 'Je maximale hartslag', restingHr: 'Je hartslag in rust' };

/**
 * The message when `value` cannot be right for `field`. Undefined when it is allowed, also when empty, because
 * clearing a field is always allowed. `hr` holds the other values as they are now.
 */
export function heartRateProblem(field: HeartRateField, value: number | undefined, hr: HeartRateSettings): string | undefined {
  if (value === undefined) return undefined;
  const [min, max] = HEART_RATE_LIMITS[field];
  if (!Number.isFinite(value) || value < min || value > max) return `${LABEL[field]} ligt tussen ${min} en ${max} bpm. Dit getal is niet bewaard.`;
  const next = { ...hr, [field]: value };
  if (next.restingHr !== undefined && next.lthr !== undefined && next.restingHr >= next.lthr) return 'Je hartslag in rust moet lager zijn dan je drempel- en je maximale hartslag. Dit getal is niet bewaard.';
  if (next.lthr !== undefined && next.maxHr !== undefined && next.lthr > next.maxHr) {
    // The sentence names the field you typed, with the number of the other field.
    if (field === 'maxHr') return `Je maximale hartslag kan niet lager zijn dan je drempel van ${next.lthr}. Dit getal is niet bewaard.`;
    return `Je drempelhartslag kan niet hoger zijn dan je maximum van ${next.maxHr}. Dit getal is niet bewaard.`;
  }
  return undefined;
}
