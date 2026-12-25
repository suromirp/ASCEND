// The weight outside Instellingen: the card on Je stand and a weighing as a line of its own in the Logboek. Nothing
// is stored here and the planning reads nothing from it.

import type { WeightEntry } from '../../models/metrics';
import type { SessionLog } from '../../models/training';
import { groupByWeek, mondayKey } from '../history/logbookMonth';
import { addDays } from '../../utils/dates';
import type { TrendPoint } from '../goals/readiness';
import { weightLineAt, weightShown } from './weightTrend';

const WEIGHT_LINE_WEEKS = 6;

/** "Gewicht op Je stand": absent means on as soon as there is a weighing. */
export const weightCardOn = (setting: boolean | undefined, entries: WeightEntry[] | undefined): boolean =>
  setting !== false && (entries ?? []).length > 0;

export interface WeightCardData {
  // Large: the trend, or the last weighing without a trend.
  kg: number;
  isTrend: boolean;
  // Small: the last weighing itself.
  latest: { kg: number; date: string; source: string };
  // One point per week, newest last. Fewer than two points is no line.
  points: TrendPoint[];
}

export function weightCardData(entries: WeightEntry[] | undefined, trendOn: boolean | undefined, today: string): WeightCardData | undefined {
  const shown = weightShown(entries, trendOn);
  if (!shown) return undefined;
  // The line comes from real weighings, so that a trend weight from MacroFactor and single weighings do not mix.
  const points: TrendPoint[] = [];
  for (let i = WEIGHT_LINE_WEEKS - 1; i >= 0; i--) {
    const day = addDays(today, -7 * i);
    const at = weightLineAt(entries, day, trendOn);
    if (at) points.push({ label: day, value: at.kg });
  }
  return { kg: shown.kg, isTrend: shown.trend !== undefined, latest: { kg: shown.latest.kg, date: shown.latest.date, source: shown.latest.source }, points };
}

export function weightSourceLabel(source: string): string {
  if (source === 'macrofactor') return 'MacroFactor';
  if (source === 'health-connect') return 'Health Connect';
  if (source === 'garmin') return 'Garmin';
  if (source === 'import') return 'Import';
  return 'Zelf ingevuld';
}

/** Newest first. */
export function weighingsInRange(entries: WeightEntry[] | undefined, start: string, end: string): WeightEntry[] {
  return (entries ?? []).filter((e) => e.date >= start && e.date <= end).sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * The Logboek per week, with the weighings as lines between the trainings: newest day first, and on one day the
 * training before the weighing. A week with only a weighing is there too.
 */
export type LogbookItem = { kind: 'log'; log: SessionLog } | { kind: 'weight'; entry: WeightEntry };

export function logbookWeeks(logs: SessionLog[], weighings: WeightEntry[]): { weekStart: string; items: LogbookItem[] }[] {
  const weeks = new Map<string, LogbookItem[]>();
  for (const w of groupByWeek(logs)) weeks.set(w.weekStart, w.logs.map((log) => ({ kind: 'log', log })));
  for (const entry of weighings) {
    const key = mondayKey(entry.date);
    weeks.set(key, [...(weeks.get(key) ?? []), { kind: 'weight', entry }]);
  }
  const dayOf = (i: LogbookItem) => (i.kind === 'log' ? i.log.completedDate : i.entry.date);
  return [...weeks.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([weekStart, items]) => ({
      weekStart,
      items: items
        .map((item, n) => ({ item, n }))
        .sort((a, b) => dayOf(b.item).localeCompare(dayOf(a.item)) || (a.item.kind === b.item.kind ? a.n - b.n : a.item.kind === 'log' ? -1 : 1))
        .map((x) => x.item),
    }));
}
