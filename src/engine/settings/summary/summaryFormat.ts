// Words, numbers and dates that more than one group of rows uses.

import type { Weekday } from '../../../models/goalEngineConfig';
import { type DevicePermissions } from '../../core/deviceNotices';
import { SPORT_LIST, type Sport } from '../../history/sports';
import { formatNumberNL } from '../../../utils/number';
import { formatClock } from '../../../utils/clock';
import type { SettingsFacts } from './summaryTypes';

export const deviceOf = (f: SettingsFacts): DevicePermissions | undefined => (f.device && f.device !== 'unknown' ? f.device : undefined);
export const WEEKDAYS_SHORT = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
export const num = (n: number, decimals = 2) => formatNumberNL(n, decimals);
export const lower = (text: string) => text.toLowerCase();
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function listNL(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} en ${items[items.length - 1]}`;
}

// "14:02", in the time of the device.
export function clock(iso: string): string {
  return formatClock(iso);
}

export const SPORTS: Sport[] = SPORT_LIST;
const WEEKDAY_ORDER: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export function trainingDays(f: SettingsFacts): number {
  return WEEKDAY_ORDER.filter((d) => (f.dailyTimeBudget[d]?.preferredMinutes ?? 0) > 0).length;
}

export function restDayIndex(f: SettingsFacts): number {
  return (f.settings.restDay ?? 1) - 1;
}

// The last day with a weight from MacroFactor, the only state of that source.
export function lastMacroFactorWeight(s: SettingsFacts['settings']): string | undefined {
  return (s.weightEntries ?? []).filter((e) => e.source === 'macrofactor').map((e) => e.date).sort().pop();
}

export const countOn = (flags: boolean[]) => flags.filter(Boolean).length;
