// Which kinds of data from intervals.icu ASCEND uses. What is switched off is not fetched, not shown and not used in
// any calculation. A preference of the device, never part of an export.

import type { RecoveryMetric } from '../../models/metrics';
import type { ExternalActivity } from './activityImport/externalActivity';

export interface WatchUse {
  activities: boolean;
  sleep: boolean;
  restingHeartRate: boolean;
  hrv: boolean;
  /**
   * The series of a run or trek: one request per stored training, of which a short profile is kept. Needs `activities`.
   */
  details: boolean;
}

export type WatchUseKey = keyof WatchUse;

export const DEFAULT_WATCH_USE: WatchUse = { activities: true, sleep: true, restingHeartRate: true, hrv: true, details: true };

/** Anything that is not an explicit false is on, so that an older or damaged record never switches something off. */
export function normalizeWatchUse(raw: unknown): WatchUse {
  const r = raw && typeof raw === 'object' ? (raw as Partial<Record<WatchUseKey, unknown>>) : {};
  return {
    activities: r.activities !== false,
    sleep: r.sleep !== false,
    restingHeartRate: r.restingHeartRate !== false,
    hrv: r.hrv !== false,
    details: r.details !== false,
  };
}

export function wellnessWanted(use: WatchUse): boolean {
  return use.sleep || use.restingHeartRate || use.hrv;
}

export function nothingWanted(use: WatchUse): boolean {
  return !use.activities && !wellnessWanted(use);
}

/** A record with nothing left is dropped. */
export function filterRecovery(metrics: RecoveryMetric[], use: WatchUse): RecoveryMetric[] {
  if (use.sleep && use.restingHeartRate && use.hrv) return metrics;
  const kept: RecoveryMetric[] = [];
  for (const m of metrics) {
    const copy: RecoveryMetric = { ...m };
    if (!use.sleep) {
      delete copy.sleepMinutes;
      delete copy.sleepScore;
    }
    if (!use.restingHeartRate) delete copy.restingHeartRate;
    if (!use.hrv) delete copy.hrv;
    const hasData = copy.sleepMinutes !== undefined || copy.sleepScore !== undefined || copy.restingHeartRate !== undefined || copy.hrv !== undefined;
    if (hasData) kept.push(copy);
  }
  return kept;
}

/** The details come with the activities, so without those there are none. */
export function detailsWanted(use: WatchUse): boolean {
  return use.activities && use.details;
}

/** Without the running dynamics and the list of series when the switch is off. */
export function filterActivityDetails(activities: ExternalActivity[], use: WatchUse): ExternalActivity[] {
  if (use.details) return activities;
  return activities.map((a) => {
    if (!a.dynamics && !a.streamsAvailable && !a.otherStreams) return a;
    const { dynamics: _d, streamsAvailable: _s, otherStreams: _o, ...rest } = a;
    void _d;
    void _s;
    void _o;
    return rest;
  });
}
