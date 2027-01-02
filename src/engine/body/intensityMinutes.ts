// Easy is zone 1 and 2 and everything below, middle is zone 3, hard is zone 4 and higher. With too little heart rate,
// or without a threshold and a maximum, there is no result and the caller falls back on the purpose of the training.

import type { SessionLog } from '../../models/training';
import { heartRateFor, zoneBpm, type HeartRateBasis } from './heartRateZones';

export interface ZoneMinutes {
  easy: number;
  middle: number;
  hard: number;
}

// With less heart rate than this share of the time the profile says too little.
const MIN_HEART_RATE_COVERAGE_PCT = 80;

export function minutesByZone(log: SessionLog, basis: HeartRateBasis | undefined): ZoneMinutes | undefined {
  const hr = heartRateFor(basis, log.completedDate);
  const detail = log.detail;
  const zone3 = zoneBpm(3, hr);
  const zone4 = zoneBpm(4, hr);
  if (!detail || !zone3 || !zone4) return undefined;
  if (detail.quality.heartRateCoveragePct < MIN_HEART_RATE_COVERAGE_PCT) return undefined;
  const slices = detail.slices.filter((s) => s.sec > 0 && typeof s.heartRate === 'number' && s.heartRate > 0);
  const seconds = slices.reduce((sum, s) => sum + s.sec, 0);
  if (seconds <= 0 || log.durationMinutes <= 0) return undefined;
  const out: ZoneMinutes = { easy: 0, middle: 0, hard: 0 };
  for (const s of slices) {
    const bpm = s.heartRate as number;
    const kind = bpm >= zone4[0] ? 'hard' : bpm >= zone3[0] ? 'middle' : 'easy';
    out[kind] += (s.sec / seconds) * log.durationMinutes;
  }
  return out;
}
