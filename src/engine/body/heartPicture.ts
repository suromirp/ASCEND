// What the sheet Hartslag draws: your zones, every run with a chest strap of the past year from its average to its top, and
// your threshold through time with how sure it was then. Only reads.

import { addDays, daysBetween } from '../../utils/dates';
import { readHrTime } from '../history/hrTime';
import { anchorHistory, anchorStack } from './heartAnchors';
import { zoneBpm, type HeartRateSettings } from './heartRateZones';
import { runPeak } from './ownMaxHr';
import { thresholdEfforts, type ThresholdArgs } from './thresholdFromRuns';
import { thresholdMargin, type MarginInput } from './thresholdMargin';

const WINDOW_DAYS = 365;
const STEP_DAYS = 30;
// Beats above the top number that stay in sight.
const HEADROOM = 4;

export interface HeartPicture {
  from: string;
  low: number;
  high: number;
  /** From easy to all out: where each zone starts; the last one ends at `high`. */
  zones: number[];
  /** `at` runs from 0 (a year ago) to 1 (today). */
  runs: { at: number; avg: number; peak: number }[];
  /** The threshold with its margin; empty without a threshold. */
  line: { at: number; value: number; margin: number }[];
  /** What every test, race and lab test said by itself. */
  marks: { at: number; value: number }[];
}

const averageOf = (bins: readonly (readonly [number, number])[]) => bins.reduce((n, [bpm, sec]) => n + bpm * sec, 0) / bins.reduce((n, [, sec]) => n + sec, 0);

/** Undefined without zones: then there is nothing to lay the runs on. */
export function heartPicture({ settings, logs, options, today, streams }: MarginInput & Pick<ThresholdArgs, 'streams'>): HeartPicture | undefined {
  const hr: HeartRateSettings = settings.heartRate ?? {};
  const bands = ([1, 2, 3, 4] as const).flatMap((z) => { const b = zoneBpm(z, hr); return b ? [b] : []; });
  if (bands.length < 4) return undefined;
  const from = addDays(today, -WINDOW_DAYS);
  const at = (day: string) => daysBetween(from, day) / WINDOW_DAYS;
  const runs = logs.flatMap((l) => {
    const top = l.completedDate >= from ? runPeak(l, today) : undefined;
    const bins = top && readHrTime(l.hrTime)?.bins;
    return top && bins ? [{ at: at(l.completedDate), avg: Math.round(averageOf(bins)), peak: top.peak }] : [];
  }).sort((a, b) => a.at - b.at);

  const history = anchorHistory(settings).filter((e) => e.field === 'lthr');
  const line: HeartPicture['line'] = [];
  const marks: HeartPicture['marks'] = [];
  if (hr.lthr !== undefined) {
    // The number as it was on a day; what was there before the first line counts from the start.
    const valueOn = (day: string) => anchorStack(history.filter((e) => e.changedOn <= day), 'lthr').at(-1)?.value ?? history.find((e) => e.baseline)?.value;
    const changes = history.map((e) => e.changedOn).filter((d) => d > from && d <= today);
    const days = new Set([from, today, ...changes, ...changes.map((d) => addDays(d, -1))]);
    for (let d = STEP_DAYS; d < WINDOW_DAYS; d += STEP_DAYS) days.add(addDays(from, d));
    for (const day of [...days].sort()) {
      const value = day === today ? hr.lthr : valueOn(day);
      if (value === undefined) continue;
      const then = { ...settings, heartRate: { ...hr, lthr: value }, heartRateHistory: settings.heartRateHistory?.filter((e) => e.changedOn <= day), zoneAnswers: settings.zoneAnswers?.filter((a) => a.date <= day) };
      const margin = thresholdMargin({ settings: then, logs, options, today: day })?.margin;
      if (margin !== undefined) line.push({ at: at(day), value, margin });
    }
    for (const e of history) {
      const day = e.measuredOn ?? e.changedOn;
      if (!e.back && e.source === 'labtest' && day >= from && day <= today) marks.push({ at: at(day), value: e.value });
    }
    for (const e of thresholdEfforts({ settings, logs, options, today, streams }).full) if (e.date >= from) marks.push({ at: at(e.date), value: e.lthr });
  }
  const starts = [...bands.map((b) => b[0]), bands[3][1]];
  const tops = [hr.maxHr ?? 0, starts[4] + HEADROOM, ...runs.map((r) => r.peak), ...line.map((p) => p.value + p.margin), ...marks.map((m) => m.value)];
  return { from, low: starts[0], high: Math.max(...tops), zones: starts, runs, line, marks };
}
