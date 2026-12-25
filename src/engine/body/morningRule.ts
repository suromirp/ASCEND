// The three watch numbers, each against your own average of the 28 days before. When two of the three are off, the
// morning asks whether you are tired. Adjusting on several signals together mostly gave recreational runners fewer
// bad outcomes (Nuuttila 2022, moderate evidence); "two of three" is derived from that, not a tested rule. It is only
// a question: the planning changes through a proposal with Akkoord, which this file does not make.

import type { EnergyFeeling } from '../../models/checkIn';
import type { RecoveryMetric } from '../../models/metrics';
import { baselineValues, dayRecord, MIN_BASELINE_DAYS, SHORT_NIGHT_MINUTES, sleepLabel } from './wellnessCheck';
import { capitalize } from '../../utils/capitalize';

const RHR_OFF = 5;
const SLEEP_SHORTER_OFF = 60;
// A smaller difference is called "normaal".
const RHR_SAME = 2;
const SLEEP_SAME = 20;

export type MorningSignalKey = 'restingHeartRate' | 'hrv' | 'sleep';

export interface MorningSignal {
  key: MorningSignalKey;
  // Against your own average.
  verdict: 'hoger' | 'lager' | 'korter' | 'langer' | 'normaal';
  // Off in the direction that deserves attention.
  off: boolean;
  // "rusthartslag 4 hoger dan normaal"
  text: string;
}

export interface MorningRule {
  date: string;
  signals: MorningSignal[];
  offCount: number;
  // Two or more of the three are off.
  askTired: boolean;
  // "Rusthartslag 6 hoger dan normaal · HRV lager dan normaal · slaap normaal"
  line: string;
}

export interface MorningRuleOptions {
  // Nights called badly measured: they do not count for sleep and HRV.
  ignoredNights?: ReadonlySet<string>;
  // Mornings the user left out: they do not count for resting heart rate and HRV.
  excludedMornings?: ReadonlySet<string>;
}

export const MORNING_RULE_QUESTION = 'Twee van de drie wijken af. Ben je moe?';

/** The answers as the energy of the morning check: "Ja" is Moe, "Nee" is Gewoon. */
export const TIRED_CHOICES: [EnergyFeeling, string][] = [['moe', 'Ja'], ['gewoon', 'Nee']];

/** The one word under a number on the morning card. Undefined when the rule does not judge that number. */
export function ruleWord(rule: MorningRule | undefined, key: MorningSignalKey): { word: MorningSignal['verdict']; off: boolean } | undefined {
  const s = rule?.signals.find((x) => x.key === key);
  return s ? { word: s.verdict, off: s.off } : undefined;
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function stdev(values: number[]): number {
  const m = mean(values);
  return Math.sqrt(values.reduce((a, b) => a + (b - m) ** 2, 0) / values.length);
}

function restingSignal(value: number, base: number[]): MorningSignal | undefined {
  if (base.length < MIN_BASELINE_DAYS) return undefined;
  const diff = value - Math.round(mean(base));
  if (diff >= RHR_SAME) return { key: 'restingHeartRate', verdict: 'hoger', off: diff >= RHR_OFF, text: `rusthartslag ${diff} hoger dan normaal` };
  if (diff <= -RHR_SAME) return { key: 'restingHeartRate', verdict: 'lager', off: false, text: `rusthartslag ${-diff} lager dan normaal` };
  return { key: 'restingHeartRate', verdict: 'normaal', off: false, text: 'rusthartslag normaal' };
}

function hrvSignal(value: number, base: number[]): MorningSignal | undefined {
  if (base.length < MIN_BASELINE_DAYS) return undefined;
  const avg = mean(base);
  const margin = Math.max(stdev(base), avg * 0.07);
  if (value < avg - margin) return { key: 'hrv', verdict: 'lager', off: true, text: 'HRV lager dan normaal' };
  if (value > avg + margin) return { key: 'hrv', verdict: 'hoger', off: false, text: 'HRV hoger dan normaal' };
  return { key: 'hrv', verdict: 'normaal', off: false, text: 'HRV normaal' };
}

// Word and colour come from one decision: a night under 6 hours is always "korter" and off, also when your own
// average is lower. Only above 6 hours the average decides.
function sleepSignal(minutes: number, base: number[]): MorningSignal {
  const short = minutes < SHORT_NIGHT_MINUTES;
  const diff = base.length < MIN_BASELINE_DAYS ? 0 : Math.round(minutes - mean(base));
  if (short) {
    const text = diff <= -SLEEP_SAME ? `slaap ${sleepLabel(-diff)} korter dan normaal` : `slaap ${sleepLabel(minutes)}, korter dan 6 uur`;
    return { key: 'sleep', verdict: 'korter', off: true, text };
  }
  if (base.length < MIN_BASELINE_DAYS) return { key: 'sleep', verdict: 'normaal', off: false, text: `slaap ${sleepLabel(minutes)}` };
  if (diff <= -SLEEP_SAME) return { key: 'sleep', verdict: 'korter', off: diff <= -SLEEP_SHORTER_OFF, text: `slaap ${sleepLabel(-diff)} korter dan normaal` };
  if (diff >= SLEEP_SAME) return { key: 'sleep', verdict: 'langer', off: false, text: `slaap ${sleepLabel(diff)} langer dan normaal` };
  return { key: 'sleep', verdict: 'normaal', off: false, text: 'slaap normaal' };
}

/** Undefined when the watch gave nothing yet, or when fewer than two of the three can be judged. */
export function morningRule(today: string, metrics: readonly RecoveryMetric[], options: MorningRuleOptions = {}): MorningRule | undefined {
  const list = [...metrics];
  const record = dayRecord(today, list);
  if (!record) return undefined;
  const ignored = options.ignoredNights ?? new Set<string>();
  const excluded = options.excludedMornings ?? new Set<string>();
  const nightIgnored = ignored.has(today);
  const morningExcluded = excluded.has(today);
  const signals: MorningSignal[] = [];
  if (record.restingHeartRate !== undefined && !morningExcluded) {
    const s = restingSignal(record.restingHeartRate, baselineValues(today, list, (m) => m.restingHeartRate, excluded));
    if (s) signals.push(s);
  }
  if (record.hrv !== undefined && !morningExcluded && !nightIgnored) {
    const s = hrvSignal(record.hrv, baselineValues(today, list, (m) => m.hrv, new Set([...ignored, ...excluded])));
    if (s) signals.push(s);
  }
  if (record.sleepMinutes !== undefined && !nightIgnored) {
    signals.push(sleepSignal(record.sleepMinutes, baselineValues(today, list, (m) => m.sleepMinutes, ignored)));
  }
  if (signals.length < 2) return undefined;
  const offCount = signals.filter((s) => s.off).length;
  const text = signals.map((s) => s.text).join(' · ');
  return { date: today, signals, offCount, askTired: offCount >= 2, line: capitalize(text) };
}
