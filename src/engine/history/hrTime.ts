// Seconds per heart rate from the full series, and seconds per zone when they are read. A reading counts until the
// next one, up to a limit, so a pause in which the watch recorded nothing does not count.

import type { StreamSet } from '../../models/activityDetail';
import type { HrTime } from '../../models/hrTime';
import type { Intensity } from '../../data/workoutStructure';
import { zoneBpm, type HeartRateSettings } from '../body/heartRateZones';
import { isNum } from '../../utils/guards';

const HR_TIME_RULES = { maxStepSec: 10, minBpm: 30, maxBpm: 240, maxBins: 211 } as const;

// The longest that one reading counts, in seconds. A stored field without its own value was read with the default.
const HR_GAP_CHOICES = [5, 10, 30] as const;
export type HrGapSec = (typeof HR_GAP_CHOICES)[number];
export function resolveHrGapSec(s: { hrTimeMaxGapSec?: unknown } | undefined): HrGapSec {
  const v = s?.hrTimeMaxGapSec;
  return (HR_GAP_CHOICES as readonly unknown[]).includes(v) ? (v as HrGapSec) : HR_TIME_RULES.maxStepSec;
}
const hrTimeGapOf = (h: Pick<HrTime, 'maxStepSec'>): number => h.maxStepSec ?? HR_TIME_RULES.maxStepSec;

// [bpm, seconds]; empty without a usable heart rate.
export function hrSecondsOf(set: Pick<StreamSet, 'timeSec' | 'heartRate'>, maxStepSec: number = HR_TIME_RULES.maxStepSec): [number, number][] {
  const { timeSec: t, heartRate: hr } = set;
  if (!hr || t.length < 2) return [];
  const sec = new Map<number, number>();
  for (let i = 0; i < t.length - 1; i++) {
    const v = hr[i];
    if (v == null || !Number.isFinite(v)) continue;
    const bpm = Math.round(v);
    if (bpm < HR_TIME_RULES.minBpm || bpm > HR_TIME_RULES.maxBpm) continue;
    const dt = t[i + 1] - t[i];
    if (!Number.isFinite(dt) || dt <= 0) continue;
    sec.set(bpm, (sec.get(bpm) ?? 0) + Math.min(dt, maxStepSec));
  }
  return [...sec.entries()].sort((a, b) => a[0] - b[0]).map(([b, s]) => [b, Math.round(s * 10) / 10]);
}

export function buildHrTime(set: Pick<StreamSet, 'timeSec' | 'heartRate'>, wholeKm: number, wholeMinutes: number, now: Date = new Date(), maxStepSec: number = HR_TIME_RULES.maxStepSec): HrTime | undefined {
  const bins = hrSecondsOf(set, maxStepSec);
  // The default is not stored, so a field without it stays equal to a new one.
  return bins.length ? { version: 1, wholeKm, wholeMinutes, builtAt: now.toISOString(), bins, ...(maxStepSec !== HR_TIME_RULES.maxStepSec ? { maxStepSec } : {}) } : undefined;
}

// Other totals mean the field no longer belongs to the log. With `maxStepSec` another gap setting counts too: then it
// is read again from the stored series.
export function isStaleHrTime(h: Pick<HrTime, 'wholeKm' | 'wholeMinutes' | 'maxStepSec'>, km: number, minutes: number, maxStepSec?: number): boolean {
  if (maxStepSec !== undefined && hrTimeGapOf(h) !== maxStepSec) return true;
  return Math.abs(h.wholeKm - km) > 0.005 || Math.abs(h.wholeMinutes - minutes) > 0.05;
}

// A stored field is accepted whole or not at all. Fields the reader does not know are dropped.
export function readHrTime(raw: unknown): HrTime | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || !isNum(r.wholeKm) || !isNum(r.wholeMinutes) || typeof r.builtAt !== 'string' || r.builtAt.length > 40) return undefined;
  if (!Array.isArray(r.bins) || r.bins.length === 0 || r.bins.length > HR_TIME_RULES.maxBins) return undefined;
  const bins: [number, number][] = [];
  let prev = 0;
  for (const b of r.bins) {
    if (!Array.isArray(b) || b.length !== 2 || !isNum(b[0]) || !isNum(b[1])) return undefined;
    const [bpm, s] = b as [number, number];
    if (!Number.isInteger(bpm) || bpm < HR_TIME_RULES.minBpm || bpm > HR_TIME_RULES.maxBpm || bpm <= prev || s <= 0 || s > 86400) return undefined;
    prev = bpm;
    bins.push([bpm, s]);
  }
  const gap = r.maxStepSec;
  if (gap !== undefined && !(isNum(gap) && gap > 0 && gap <= 600)) return undefined;
  return { version: 1, wholeKm: r.wholeKm, wholeMinutes: r.wholeMinutes, builtAt: r.builtAt, bins, ...(gap !== undefined ? { maxStepSec: gap } : {}) };
}

// Seconds in zones 1 to 5 with your current zones; undefined without heart rate settings.
export function zoneSeconds(h: Pick<HrTime, 'bins'>, hr: HeartRateSettings | undefined): [number, number, number, number, number] | undefined {
  const tops = ([1, 2, 3] as Intensity[]).map((z) => zoneBpm(z, hr)?.[1]);
  const four = zoneBpm(4, hr);
  if (!four || tops.some((x) => x === undefined)) return undefined;
  // A beat on the border counts in the lower zone, as "tot" in the text says.
  const limits = [...(tops as number[]), four[1]];
  const out: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (const [bpm, s] of h.bins) {
    const i = limits.findIndex((top) => bpm <= top);
    out[i === -1 ? 4 : i] += s;
  }
  return out;
}

// The longest zone goes first. A zone under a minute is on the bar, but the line names it apart ("Minder dan een
// minuut in zone 4."). Absent without heart rate settings or with less than a minute of heart rate.
export interface ZoneResult {
  seconds: [number, number, number, number, number];
  // "32 min in zone 2, 6 min in zone 3 en 1 min in zone 1." A hard space between number and word keeps "zone 3." on
  // one line.
  line: string;
}

const NBSP = '\u00a0';
const andList = (xs: string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} en ${xs[xs.length - 1]}` : xs[0]);

export function zoneResult(h: Pick<HrTime, 'bins'> | undefined, hr: HeartRateSettings | undefined): ZoneResult | undefined {
  if (!h) return undefined;
  const seconds = zoneSeconds(h, hr);
  if (!seconds || seconds.reduce((a, b) => a + b, 0) < 60) return undefined;
  const zones = seconds.map((sec, i) => ({ zone: i + 1, sec }));
  const parts = zones
    .filter((p) => p.sec >= 60)
    .map((p) => ({ zone: p.zone, min: Math.round(p.sec / 60) }))
    .sort((a, b) => b.min - a.min || a.zone - b.zone)
    .map((p) => `${p.min}${NBSP}min in zone${NBSP}${p.zone}`);
  const short = zones.filter((p) => p.sec > 0 && p.sec < 60).map((p) => `${p.zone}`);
  const shortLine = short.length ? `Minder dan een minuut in zone${NBSP}${andList(short)}.` : '';
  const line = [parts.length ? `${andList(parts)}.` : '', shortLine].filter(Boolean).join(' ');
  return { seconds, line };
}
