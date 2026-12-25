// A night that is doubtfully short. When the watch comes off at night, Garmin measures only a part and does not pass
// that on. ASCEND then does not decide that you slept badly: it asks, and stores only your verdict per date. The
// numbers from intervals.icu and the watch stay as they are.

import type { NightJudgment } from '../../models/checkIn';
import type { RecoveryMetric } from '../../models/metrics';

// Below 4 hours a night is always doubtful; also below half of your own average, when that rests on at least 7 days
// (the same minimum as MIN_BASELINE_DAYS in wellnessCheck.ts).
const DOUBTFUL_SLEEP_MINUTES = 240;
const MIN_OWN_DAYS = 7;
export const MAX_JUDGMENTS = 120;

export const HOUR_CHOICES = [5, 6, 7, 8, 9];

export function isDoubtfulShortNight(minutes: number, ownMinutes: number[]): boolean {
  if (minutes < DOUBTFUL_SLEEP_MINUTES) return true;
  if (ownMinutes.length < MIN_OWN_DAYS) return false;
  const avg = ownMinutes.reduce((a, b) => a + b, 0) / ownMinutes.length;
  return minutes < avg / 2;
}

export function shortSleepLabel(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} u` : `${h} u ${m}`;
}

export function nightQuestionText(minutes: number, quiet = false): string {
  // Opened by the user on a normal night: no "maar", because the app had no doubt.
  if (quiet) return `Je horloge zag ${shortSleepLabel(minutes)} slaap. Was het meer?`;
  return `Je horloge zag maar ${shortSleepLabel(minutes)} slaap. Klopt dat?`;
}

/**
 * A question the user opens never stores "Klopt": that would leave a lasting verdict and take the compact question
 * away. "Annuleren" does the same without those effects.
 */
export function nightAskChoices(quiet: boolean): ('klopt' | 'niet_goed')[] {
  return quiet ? ['niet_goed'] : ['klopt', 'niet_goed'];
}

export interface NightInfo {
  state: 'ask' | 'klopt' | 'ignored';
  minutes: number;
  hours?: number;
  hoursSkipped?: boolean;
}

// A verdict holds for the numbers the user saw: when the watch later shows other minutes for that night, it lapses. A
// verdict without minutes always holds.
function judgmentHolds(judgment: NightJudgment | undefined, minutes: number | undefined): boolean {
  if (!judgment) return false;
  return judgment.minutes === undefined || judgment.minutes === minutes;
}

export function nightInfo(minutes: number | undefined, ownMinutes: number[], rawJudgment: NightJudgment | undefined): NightInfo | undefined {
  if (minutes === undefined) return undefined;
  const judgment = judgmentHolds(rawJudgment, minutes) ? rawJudgment : undefined;
  if (judgment?.verdict === 'klopt') return { state: 'klopt', minutes };
  if (judgment?.verdict === 'niet_goed') return { state: 'ignored', minutes, hours: judgment.hours, hoursSkipped: judgment.hoursSkipped };
  return isDoubtfulShortNight(minutes, ownMinutes) ? { state: 'ask', minutes } : undefined;
}

/** With any measured night the user can say that the watch measured badly, also when the app had no doubt. */
export function judgeableNight(minutes: number | undefined, ownMinutes: number[], rawJudgment: NightJudgment | undefined): NightInfo | undefined {
  if (minutes === undefined) return undefined;
  return nightInfo(minutes, ownMinutes, rawJudgment) ?? { state: 'ask', minutes };
}

/**
 * A night the user can judge but the app does not ask about. Only then a tap on Slaap and a line in the sheet are
 * needed.
 */
export function quietJudgeable(reading: { night?: NightInfo; judgeable?: NightInfo } | undefined): NightInfo | undefined {
  return reading && !reading.night ? reading.judgeable : undefined;
}

export function judgmentFor(date: string, judgments: readonly NightJudgment[] | undefined): NightJudgment | undefined {
  return (judgments ?? []).find((j) => j.date === date);
}

/**
 * The dates whose sleep duration, sleep score and HRV stay out of the averages. With `metrics` a verdict only counts
 * as long as the measured sleep of that day is still what the user saw.
 */
export function ignoredNightDates(judgments: readonly NightJudgment[] | undefined, metrics?: readonly Pick<RecoveryMetric, 'date' | 'sleepMinutes'>[]): ReadonlySet<string> {
  const sleepOf = (date: string) => metrics?.find((m) => m.date === date && m.sleepMinutes !== undefined)?.sleepMinutes;
  return new Set((judgments ?? []).filter((j) => j.verdict === 'niet_goed' && (!metrics || judgmentHolds(j, sleepOf(j.date)))).map((j) => j.date));
}

/**
 * The one rule for every place that reads a verdict: with "Vragen bij een korte nacht" off no verdict counts. They
 * stay stored and hold again when the setting is back on. It always returns the same empty list, so that a useMemo
 * does not recalculate.
 */
const NO_JUDGMENTS: readonly NightJudgment[] = Object.freeze([]);
export function judgmentsInUse(settings: { askShortNight?: boolean; nightJudgments?: readonly NightJudgment[] }): readonly NightJudgment[] {
  return settings.askShortNight === false ? NO_JUDGMENTS : settings.nightJudgments ?? NO_JUDGMENTS;
}

export function upsertJudgment(list: readonly NightJudgment[] | undefined, judgment: NightJudgment): NightJudgment[] {
  return [...(list ?? []).filter((j) => j.date !== judgment.date), judgment].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_JUDGMENTS);
}

export function removeJudgment(list: readonly NightJudgment[] | undefined, date: string): NightJudgment[] {
  return (list ?? []).filter((j) => j.date !== date);
}

export interface NightOptions {
  // "Vragen bij een korte nacht" is on.
  ask?: boolean;
  judgments?: readonly NightJudgment[];
  // "Deze nacht niet meetellen": these mornings stay out of the averages of resting heart rate and HRV.
  excludedMornings?: ReadonlySet<string>;
}
