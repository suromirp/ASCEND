// One tap after an outdoor training moves the bonus per sport a degree (first tap) or half a
// degree, at most four either way. Stored in the optional AppSettings.clothingAdjust, absent is
// 0, so no migration.

import { SPORT_LIST, type Sport } from '../history/sports';
import { decimalSign } from '../../utils/number';
import { weatherText } from '../../text/weather';

export type ClothingFeel = 'too_warm' | 'good' | 'too_cold';
export type ClothingAdjust = Partial<Record<Sport, number>>;

export const CLOTHING_FEEL_LABEL: Record<ClothingFeel, string> = weatherText.feel;

const FEEDBACK_STEP_C = 0.5;
// The first tap for a sport moves a whole degree, so one tap is felt.
const FIRST_STEP_C = 1;
export const MAX_ADJUST_C = 4;
const SPORTS: Sport[] = SPORT_LIST;
const snap = (n: number) => Math.round(Math.max(-MAX_ADJUST_C, Math.min(MAX_ADJUST_C, n)) / FEEDBACK_STEP_C) * FEEDBACK_STEP_C;

// Reads whatever is stored: finite numbers for a known sport, snapped to half degrees. Out of
// range is refused and zero is not stored. `skipped` counts rejected or repaired entries.
export function cleanClothingAdjust(raw: unknown): { value: ClothingAdjust; skipped: number } {
  const value: ClothingAdjust = {};
  let skipped = 0;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { value, skipped: raw === undefined ? 0 : 1 };
  const r = raw as Record<string, unknown>;
  for (const key of Object.keys(r)) {
    if (!(SPORTS as string[]).includes(key)) { skipped++; continue; }
    const v = r[key];
    if (typeof v !== 'number' || !Number.isFinite(v)) { skipped++; continue; }
    // Out of range is refused, not clamped; only a stray half degree is corrected.
    if (Math.abs(v) > MAX_ADJUST_C) { skipped++; continue; }
    const fixed = snap(v);
    if (fixed !== v) skipped++;
    if (fixed !== 0) value[key as Sport] = fixed;
  }
  return { value, skipped };
}

export const readClothingAdjust = (raw: unknown): ClothingAdjust => cleanClothingAdjust(raw).value;

// Degrees for one sport, 0 when never nudged.
export const adjustFor = (raw: unknown, sport: Sport | undefined): number => (sport ? readClothingAdjust(raw)[sport] ?? 0 : 0);

export function applyClothingFeedback(raw: unknown, sport: Sport, feel: ClothingFeel): ClothingAdjust {
  const current = readClothingAdjust(raw);
  if (feel === 'good') return current;
  const was = current[sport] ?? 0;
  const step = was === 0 ? FIRST_STEP_C : FEEDBACK_STEP_C;
  const next = snap(was + (feel === 'too_warm' ? step : -step));
  const out = { ...current };
  if (next === 0) delete out[sport];
  else out[sport] = next;
  return out;
}

const degrees = (n: number) => String(Math.abs(n)).replace('.', decimalSign());

// Without the weather the garment cannot be named, so the sentence says a piece only changes
// when the day sits on a limit.
export function feedbackSentence(raw: unknown, sport: Sport, feel: ClothingFeel): string {
  const T = weatherText.feedback;
  if (feel === 'good') return T.good;
  const now = adjustFor(applyClothingFeedback(raw, sport, feel), sport);
  const warmer = feel === 'too_cold';
  if (now === 0) return T.standard;
  const end = Math.abs(now) === MAX_ADJUST_C && Math.sign(now) === (warmer ? -1 : 1) ? ` ${T.limit(MAX_ADJUST_C)}` : '';
  const how = (now > 0 ? T.lighter : T.warmer)(degrees(now), Math.abs(now) === 1);
  // The garment line only after the first tap.
  const first = adjustFor(raw, sport) === 0 ? ` ${T.firstTime}` : '';
  // Against the direction already set: still lighter or warmer than the default, but less than
  // before.
  const against = warmer ? now > 0 : now < 0;
  if (against) return (warmer ? T.bitWarmer : T.bitLighter)(how);
  return `${(warmer ? T.nextWarmer : T.nextLighter)(how)}${first}${end}`;
}

export const hasClothingAdjust = (raw: unknown): boolean => Object.keys(readClothingAdjust(raw)).length > 0;
