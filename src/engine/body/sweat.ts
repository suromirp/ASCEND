// Sweat loss follows from weight: 1 kg less is about 1 litre, plus what you drank, minus what you peed (Sawka 2007,
// ACSM). It differs strongly per person and day, from 0.5 to 4 litres per hour (Baker 2017; NATA 2017), so your own
// measurements go first. The goal is to lose less than 2% of body weight, not to drink everything back (Sawka 2007):
// the app names the loss and never prescribes drinking. intervals.icu has no field for it.

import { isWalkOrTripLog, logSport } from '../history/sports';
import { mean } from '../../utils/stats';
import type { SessionLog } from '../../models/training';
import type { SweatActivity, SweatEntry } from '../../models/sweat';
import { isNum } from '../../utils/guards';
import { locale } from '../../text/language';

// Shorter than this the scale (in steps of 100 g) weighs too heavily in the rate.
const MIN_SWEAT_MINUTES = 30;
// Above this (ml per hour) it is a mistake in the input and not sweat.
const MAX_SWEAT_ML_PER_HOUR = 4000;
// Measurements within this many degrees count as near.
const NEAR_TEMP_C = 4;

type SweatBasis = 'measured' | 'watch' | 'default';

export interface SweatRate {
  mlPerHour: number;
  basis: SweatBasis;
  // How many measurements contributed (0 for the default).
  count: number;
  // The temperature it holds for.
  tempC: number;
}

/**
 * Running is 'run', a walk or trek 'walk'; the rest gets no sweat measurement. A mountain trek without a modality
 * counts as a walk and a bike tour does not (sports.ts#isWalkOrTripLog).
 */
export function sweatActivityOfLog(log: Pick<SessionLog, 'type' | 'sport' | 'cardioData' | 'outdoorData'> & { countedSport?: SessionLog['countedSport']; customSport?: string; templateId?: string }): SweatActivity | undefined {
  if (logSport(log) === 'running') return 'run';
  return isWalkOrTripLog(log) ? 'walk' : undefined;
}

export function isSweatLog(log: Pick<SessionLog, 'type' | 'sport' | 'cardioData' | 'outdoorData'>): boolean {
  return sweatActivityOfLog(log) !== undefined;
}

/**
 * The measurements as the calculation reads them: only of trainings still in the log, with the duration of the log
 * itself, which is also right after trimming or a correction. A measurement of a training that is gone stays stored
 * but does not count.
 */
export function usableSweatEntries(entries: SweatEntry[] | undefined, logs: Pick<SessionLog, 'id' | 'durationMinutes'>[] | undefined): SweatEntry[] {
  const byId = new Map((logs ?? []).map((l) => [l.id, l]));
  return (entries ?? []).flatMap((e) => {
    const log = byId.get(e.logId);
    if (!log) return [];
    return [isNum(log.durationMinutes) && log.durationMinutes > 0 ? { ...e, durationMinutes: log.durationMinutes } : e];
  });
}

/** In ml. Undefined without both weighings. */
export function sweatLossMl(e: Pick<SweatEntry, 'weightBeforeKg' | 'weightAfterKg' | 'drankMl' | 'peeMl'>): number | undefined {
  if (!isNum(e.weightBeforeKg) || !isNum(e.weightAfterKg)) return undefined;
  return Math.round((e.weightBeforeKg - e.weightAfterKg) * 1000 + (e.drankMl ?? 0) - (e.peeMl ?? 0));
}

export interface EntryRate {
  mlPerHour: number;
  source: 'weighed' | 'watch';
}

/**
 * A weighing goes before the estimate of the watch. Undefined when the measurement is too short, negative or
 * impossibly large.
 */
export function entryRate(e: SweatEntry): EntryRate | undefined {
  if (!(e.durationMinutes >= MIN_SWEAT_MINUTES)) return undefined;
  const hours = e.durationMinutes / 60;
  const ok = (ml: number | undefined) => (isNum(ml) && ml > 0 && ml / hours <= MAX_SWEAT_ML_PER_HOUR ? Math.round(ml / hours) : undefined);
  const w = ok(sweatLossMl(e));
  if (w !== undefined) return { mlPerHour: w, source: 'weighed' };
  const h = ok(e.watchMl);
  return h !== undefined ? { mlPerHour: h, source: 'watch' } : undefined;
}

/** Only your own weighings, not the estimate of the watch. */
export function weighedCount(entries: SweatEntry[] | undefined): number {
  return (entries ?? []).filter((e) => entryRate(e)?.source === 'weighed').length;
}

/** The date of the n-th own weighing, oldest first, for "af sinds". */
export function weighedDate(entries: SweatEntry[] | undefined, n: number): string | undefined {
  const dates = (entries ?? []).filter((e) => entryRate(e)?.source === 'weighed').map((e) => e.date).sort();
  return dates[n - 1];
}

// The default without measurements: a line from 500 ml per hour at 10 degrees or colder to 1,250 at 30 or warmer. It
// is derived from the averages of 1.0 to 1.5 litres per hour for endurance athletes in the heat (NATA 2017, ACSM),
// not a published model. Walking with a pack costs about half to two thirds of the energy of an easy run, and sweat
// follows energy, so walking gets 60% of the line (also derived).
const WALK_SWEAT_FACTOR = 0.6;

export function defaultSweatRate(tempC: number, activity?: SweatActivity): number {
  const t = Math.min(30, Math.max(10, tempC));
  const run = 500 + ((t - 10) / 20) * 750;
  return Math.round((activity === 'walk' ? run * WALK_SWEAT_FACTOR : run) / 50) * 50;
}

const round50 = (v: number) => Math.max(100, Math.round(v / 50) * 50);

interface Point { rate: number; tempC?: number }

// From the measurements of one kind (weighed or watch). Undefined when there are none.
function fromPoints(points: Point[], tempC: number): { mlPerHour: number; count: number } | undefined {
  if (points.length === 0) return undefined;
  const withTemp = points.filter((p): p is Point & { tempC: number } => isNum(p.tempC));
  const temps = withTemp.map((p) => p.tempC);
  // 1. A line, when the temperatures differ enough and the asked one lies not far outside them.
  if (withTemp.length >= 3) {
    const lo = Math.min(...temps);
    const hi = Math.max(...temps);
    if (hi - lo >= 5 && tempC >= lo - NEAR_TEMP_C && tempC <= hi + NEAR_TEMP_C) {
      const mt = mean(temps);
      const mr = mean(withTemp.map((p) => p.rate));
      const sxx = withTemp.reduce((a, p) => a + (p.tempC - mt) ** 2, 0);
      const sxy = withTemp.reduce((a, p) => a + (p.tempC - mt) * (p.rate - mr), 0);
      // Sweating does not go down with heat: a negative slope is noise, so it gives the average.
      const slope = Math.max(0, sxy / sxx);
      return { mlPerHour: round50(mr + slope * (tempC - mt)), count: withTemp.length };
    }
  }
  // 2. The average of what was measured near that temperature.
  const near = withTemp.filter((p) => Math.abs(p.tempC - tempC) <= NEAR_TEMP_C);
  if (near.length > 0) return { mlPerHour: round50(mean(near.map((p) => p.rate))), count: near.length };
  // 3. Measurements at another temperature: your ratio to the default, on the default line of now. A measurement at
  // 13 degrees then moves along to a warm day.
  if (withTemp.length > 0) {
    const factor = mean(withTemp.map((p) => p.rate / defaultSweatRate(p.tempC)));
    return { mlPerHour: round50(defaultSweatRate(tempC) * factor), count: withTemp.length };
  }
  // 4. Measurements without a temperature: the plain average.
  return { mlPerHour: round50(mean(points.map((p) => p.rate))), count: points.length };
}

/**
 * In ml per hour. Your own weighings first, then the watch, then the default. Measurements of the same kind go first,
 * because running gives more sweat than walking at the same temperature.
 */
export function sweatRateAt(entries: SweatEntry[] | undefined, tempC: number, activity?: SweatActivity): SweatRate {
  const rated = (entries ?? []).flatMap((e) => {
    const r = entryRate(e);
    return r ? [{ e, r }] : [];
  });
  for (const source of ['weighed', 'watch'] as const) {
    const ofSource = rated.filter((x) => x.r.source === source);
    const same = activity ? ofSource.filter((x) => x.e.activity === activity) : [];
    const pool = same.length > 0 ? same : ofSource;
    const found = fromPoints(pool.map((x) => ({ rate: x.r.mlPerHour, tempC: x.e.tempC })), tempC);
    if (found) return { mlPerHour: found.mlPerHour, basis: source === 'weighed' ? 'measured' : 'watch', count: found.count, tempC };
  }
  return { mlPerHour: defaultSweatRate(tempC, activity), basis: 'default', count: 0, tempC };
}

export function basisLabel(rate: Pick<SweatRate, 'basis' | 'count'>): string {
  if (rate.basis === 'measured') return rate.count === 1 ? 'op je eigen meting' : `op je ${rate.count} eigen metingen`;
  if (rate.basis === 'watch') return 'op de schatting van je horloge';
  return 'nog niet gemeten, naar algemene cijfers';
}

/** Above 1,000 ml in litres. */
export function mlPerHourText(ml: number): string {
  return ml >= 1000 ? `${(ml / 1000).toLocaleString(locale(), { maximumFractionDigits: 2 })} liter per uur` : `${Math.round(ml)} ml per uur`;
}

export function entryResultLine(e: SweatEntry): string | undefined {
  const r = entryRate(e);
  if (!r) return undefined;
  const loss = r.source === 'weighed' ? sweatLossMl(e) : e.watchMl;
  const source = r.source === 'weighed' ? 'Gewogen' : 'Schatting van je horloge';
  return `${source}: ongeveer ${loss} ml verloren, ${mlPerHourText(r.mlPerHour)}.`;
}

const MAX_SWEAT_ENTRIES = 500;

/**
 * Merging on restore: one measurement per training, and the one on this device wins, also when it is older. A
 * measurement that only the backup has is added, so one that was erased here comes back.
 */
export function mergeSweatEntries(current: SweatEntry[] | undefined, incoming: SweatEntry[] | undefined): SweatEntry[] | undefined {
  if (!current && !incoming) return undefined;
  const byLog = new Map<string, SweatEntry>();
  // First the backup (the newest of two for one training), then what this device has overwrites it.
  for (const e of incoming ?? []) {
    const seen = byLog.get(e.logId);
    if (!seen || e.updatedAt > seen.updatedAt) byLog.set(e.logId, e);
  }
  const mine = new Map<string, SweatEntry>();
  for (const e of current ?? []) {
    const seen = mine.get(e.logId);
    if (!seen || e.updatedAt > seen.updatedAt) mine.set(e.logId, e);
  }
  for (const [logId, e] of mine) byLog.set(logId, e);
  return [...byLog.values()].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).slice(-MAX_SWEAT_ENTRIES);
}
