// ASCEND: de seconden per hartslag uit de volledige reeks, en de seconden per zone bij het lezen
// (spoor 9, docs/beslissingen/2026-11-29-tijd-per-zone.md).
//
// Per meetpunt telt de tijd tot het volgende punt, met hoogstens `MAX_STEP_SEC`: een pauze waarin
// het horloge niets opnam telt niet mee. Punten zonder hartslag tellen niet. De zones komen uit je
// instellingen (engine/heartRateZones.ts#zoneBpm); onder zone 1 telt als zone 1, boven zone 4 is zone 5.
//
// Pure: no React, no IndexedDB.

import type { StreamSet } from '../models/activityDetail';
import type { HrTime } from '../models/hrTime';
import type { Intensity } from '../data/workoutStructure';
import { zoneBpm, type HeartRateSettings } from './heartRateZones';
import { isNum } from '../utils/guards';

export const HR_TIME_RULES = { maxStepSec: 10, minBpm: 30, maxBpm: 240, maxBins: 211 } as const;

// [bpm, seconden] uit de reeks; leeg zonder bruikbare hartslag.
export function hrSecondsOf(set: Pick<StreamSet, 'timeSec' | 'heartRate'>): [number, number][] {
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
    sec.set(bpm, (sec.get(bpm) ?? 0) + Math.min(dt, HR_TIME_RULES.maxStepSec));
  }
  return [...sec.entries()].sort((a, b) => a[0] - b[0]).map(([b, s]) => [b, Math.round(s * 10) / 10]);
}

export function buildHrTime(set: Pick<StreamSet, 'timeSec' | 'heartRate'>, wholeKm: number, wholeMinutes: number, now: Date = new Date()): HrTime | undefined {
  const bins = hrSecondsOf(set);
  return bins.length ? { version: 1, wholeKm, wholeMinutes, builtAt: now.toISOString(), bins } : undefined;
}

export function isStaleHrTime(h: Pick<HrTime, 'wholeKm' | 'wholeMinutes'>, km: number, minutes: number): boolean {
  return Math.abs(h.wholeKm - km) > 0.005 || Math.abs(h.wholeMinutes - minutes) > 0.05;
}

// Een bewaard veld zoals het te geloven is: heel, of niet. Velden die de lezer niet kent vallen weg.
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
  return { version: 1, wholeKm: r.wholeKm, wholeMinutes: r.wholeMinutes, builtAt: r.builtAt, bins };
}

// Seconden in zone 1 tot 5 met je huidige zones; afwezig zonder hartslaginstelling.
export function zoneSeconds(h: Pick<HrTime, 'bins'>, hr: HeartRateSettings | undefined): [number, number, number, number, number] | undefined {
  const tops = ([1, 2, 3] as Intensity[]).map((z) => zoneBpm(z, hr)?.[1]);
  const four = zoneBpm(4, hr);
  if (!four || tops.some((x) => x === undefined)) return undefined;
  // Zone n loopt tot en met de bovengrens van n; een slag op de grens telt bij de lagere zone, zoals de zin "tot".
  const limits = [...(tops as number[]), four[1]];
  const out: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (const [bpm, s] of h.bins) {
    const i = limits.findIndex((top) => bpm <= top);
    out[i === -1 ? 4 : i] += s;
  }
  return out;
}

// De zonebalk als uitslag (spoor 9): de seconden per zone en de zin eronder, langste zone eerst, alleen
// zones met minstens een minuut. Afwezig zonder hartslaginstelling of met minder dan een minuut hartslag.
export interface ZoneResult {
  seconds: [number, number, number, number, number];
  // "32 min in zone 2, 6 min in zone 3 en 1 min in zone 1."
  line: string;
}

export function zoneResult(h: Pick<HrTime, 'bins'> | undefined, hr: HeartRateSettings | undefined): ZoneResult | undefined {
  if (!h) return undefined;
  const seconds = zoneSeconds(h, hr);
  if (!seconds || seconds.reduce((a, b) => a + b, 0) < 60) return undefined;
  const parts = seconds
    .map((sec, i) => ({ zone: i + 1, min: Math.round(sec / 60) }))
    .filter((p) => p.min >= 1)
    .sort((a, b) => b.min - a.min || a.zone - b.zone)
    .map((p) => `${p.min} min in zone ${p.zone}`);
  const line = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} en ${parts[parts.length - 1]}.` : `${parts[0]}.`;
  return { seconds, line };
}
