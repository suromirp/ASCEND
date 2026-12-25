// Sleep over the last 14 mornings against a fixed limit, never against your own average: an average of 28 days hides
// a long pattern of short nights. It is derived when reading; what it means for the
// week is in engine/today/adviceSleep.ts. It names only the duration: no
// phases, no score and no cause. The limits of 6 and 7 hours come from research; 14, 10 and 4 of 7 are own choices.

import type { RecoveryMetric } from '../../models/metrics';
import { addDays } from '../../utils/dates';
import { orderBySource } from '../integrations/sourcePrecedence';
import { shortSleepLabel } from './shortNight';
import { coachText } from '../../text/coach';

export const SLEEP_PATTERN_RULES = {
  // The window in mornings, up to and including today.
  windowDays: 14,
  // With fewer measured nights there is too little to see a pattern.
  minNights: 10,
  // The same limit as SHORT_NIGHT_MINUTES in wellnessCheck.ts.
  shortNightMinutes: 360,
  // This many short nights in the last week make the pattern short, also when the average is enough.
  shortInLastWeek: 4,
  lastWeekDays: 7,
} as const;

// Nothing stricter than 7 hours is offered.
const SLEEP_NEED_CHOICES = [420, 390] as const;
export type SleepNeedMinutes = (typeof SLEEP_NEED_CHOICES)[number];
const DEFAULT_SLEEP_NEED: SleepNeedMinutes = 420;
export const resolveSleepNeed = (v: unknown): SleepNeedMinutes => (v === 390 ? 390 : DEFAULT_SLEEP_NEED);

/** Absent means on. */
export const sleepPatternOn = (s: { sleepPattern?: boolean } | undefined): boolean => s?.sleepPattern !== false;
/** The proposal after two short weeks (engine/today/adviceSleep.ts). Absent means on. */
export const sleepProposalsOn = (s: { sleepProposals?: boolean } | undefined): boolean => s?.sleepProposals !== false;

interface SleepNight {
  date: string;
  // Absent: no measured night (watch off, badly measured, or the type is switched off).
  minutes?: number;
}

type SleepPatternState = 'none' | 'few' | 'enough' | 'short';

export interface SleepPattern {
  // none: the watch never gave any sleep; few: too few nights in the window.
  state: SleepPatternState;
  needMinutes: number;
  // Measured nights in the window.
  nights: number;
  // Per measured night, in whole minutes; only from minNights on.
  averageMinutes?: number;
  // Nights below the short limit: in the whole window (for the sentence) and in the last week (for the rule).
  shortNights: number;
  shortInLastWeek: number;
  // The window, oldest first, one row per morning.
  days: SleepNight[];
}

export interface SleepPatternInput {
  // The mornings as the watch gave them, already filtered on what is switched off.
  metrics: readonly RecoveryMetric[];
  today: string;
  // Nights called badly measured. Your own estimate for such a night does not count, because it is no measurement.
  ignored?: ReadonlySet<string>;
  needMinutes?: number;
}

const validMinutes = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1440;

// One value per day: with two sources the first in the fixed order, so that intervals.icu and Health Connect do not
// count the same night twice.
function nightsPerDay(metrics: readonly RecoveryMetric[], from: string, to: string, ignored?: ReadonlySet<string>): Map<string, number> {
  const perDay = new Map<string, number>();
  for (const m of orderBySource(metrics)) {
    if (!validMinutes(m.sleepMinutes)) continue;
    if (m.date < from || m.date > to || perDay.has(m.date) || ignored?.has(m.date)) continue;
    perDay.set(m.date, m.sleepMinutes);
  }
  return perDay;
}

export function sleepPattern(input: SleepPatternInput): SleepPattern {
  const rules = SLEEP_PATTERN_RULES;
  const need = input.needMinutes ?? DEFAULT_SLEEP_NEED;
  const from = addDays(input.today, -(rules.windowDays - 1));
  const perDay = nightsPerDay(input.metrics, from, input.today, input.ignored);
  const days: SleepNight[] = [];
  for (let i = 0; i < rules.windowDays; i++) {
    const date = addDays(from, i);
    const minutes = perDay.get(date);
    days.push(minutes === undefined ? { date } : { date, minutes });
  }
  const measured = days.filter((d): d is SleepNight & { minutes: number } => d.minutes !== undefined);
  const lastWeekFrom = addDays(input.today, -(rules.lastWeekDays - 1));
  const shortNights = measured.filter((d) => d.minutes < rules.shortNightMinutes).length;
  const shortInLastWeek = measured.filter((d) => d.date >= lastWeekFrom && d.minutes < rules.shortNightMinutes).length;
  const base = { needMinutes: need, nights: measured.length, shortNights, shortInLastWeek, days };

  if (measured.length < rules.minNights) {
    // Did the watch ever give sleep, also longer ago? Then it is "too few" and not "gives nothing".
    const ever = input.metrics.some((m) => validMinutes(m.sleepMinutes));
    return { ...base, state: ever || measured.length > 0 ? 'few' : 'none' };
  }
  const average = Math.round(measured.reduce((a, d) => a + d.minutes, 0) / measured.length);
  const short = average < need || shortInLastWeek >= rules.shortInLastWeek;
  return { ...base, state: short ? 'short' : 'enough', averageMinutes: average };
}

/** After a short night the sentence about the gap to the target time stays silent. */
export function shortSleepNow(p: SleepPattern | undefined): boolean {
  if (!p) return false;
  if (p.state === 'short') return true;
  return p.days.slice(-2).some((d) => d.minutes !== undefined && d.minutes < SLEEP_PATTERN_RULES.shortNightMinutes);
}

const nightsText = (n: number) => `${n} ${n === 1 ? 'nacht' : 'nachten'}`;

/** The dry fact first, and only the duration. */
export function sleepPatternSentence(p: SleepPattern): string {
  if (p.state === 'none') return 'Je horloge geeft geen slaap door, dus hier staat niets.';
  if (p.state === 'few' || p.averageMinutes === undefined) return 'Nog te weinig nachten van je horloge om een patroon te zien.';
  const head = `De laatste twee weken sliep je gemiddeld ${shortSleepLabel(p.averageMinutes)}`;
  if (p.state === 'short' && p.shortNights > 0) return `${head}, en ${nightsText(p.shortNights)} onder 6 uur.`;
  return `${head}.`;
}

export function sleepRowValue(p: SleepPattern): string | undefined {
  if (p.state === 'none') return undefined;
  if (p.state === 'few' || p.averageMinutes === undefined) return 'nog te weinig nachten';
  return `gemiddeld ${shortSleepLabel(p.averageMinutes)} in twee weken`;
}

export const sleepPatternWarn = (p: SleepPattern): boolean => p.state === 'short';

/** It names a link, not proof, and only the duration. */
export const SLEEP_INFO: string[] = [
  'Een korte nacht kost de volgende dag ongeveer 7 procent prestatie. Weken van minder dan 7 uur gaan samen met meer blessures en verkoudheid. Dat is een verband, geen bewijs dat het bij jou zo gaat.',
  'ASCEND telt alleen de duur; je horloge schat de fasen slecht. Een nacht die je Niet goed gemeten noemde, telt niet mee.',
  coachText.sleep.info,
];
