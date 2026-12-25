// The gap to a goal in weeks of work (W). A ratio of times makes a gap look small: 47:00 against 57:20 is 82%, while
// performance grows by about half a percent a week. The fill is HALF_WEEKS / (HALF_WEEKS + W): full at 0 weeks and
// half at HALF_WEEKS. Meters of capacity (distance, volume, pack) stay a fraction of best over need.

import { HALF_WEEKS } from '../../data/goalGrowth';

export interface WeeksOfWorkInput {
  // In the same unit: minutes, kilos or watts.
  now: number;
  need: number;
  // True for a time, false for power or an estimated maximum.
  lowerIsBetter: boolean;
  // Average growth per week as a fraction, such as 0.0055.
  weeklyGain: number;
}

/** 0 when the goal is already met, or when the input cannot be calculated with. */
export function weeksOfWork({ now, need, lowerIsBetter, weeklyGain }: WeeksOfWorkInput): number {
  if (!(now > 0) || !(need > 0) || !(weeklyGain > 0) || weeklyGain >= 1) return 0;
  if (lowerIsBetter) return now > need ? Math.log(now / need) / -Math.log(1 - weeklyGain) : 0;
  return need > now ? Math.log(need / now) / Math.log(1 + weeklyGain) : 0;
}

/** From 0 to 1, and never 0 as long as something was measured. */
export function fillFromWeeks(weeks: number): number {
  const w = Math.max(0, weeks);
  return HALF_WEEKS / (HALF_WEEKS + w);
}

export interface GapMeter {
  key: string;
  share: number;
}

/**
 * The meter that costs the most percentage points: weight times what is missing. A meter without weight, or a full
 * one, never counts.
 */
export function weightedGapWeakest<T extends GapMeter>(meters: T[], weightOf: (m: T) => number = () => 1): T | undefined {
  let best: T | undefined;
  let bestGap = 0;
  for (const m of meters) {
    const gap = weightOf(m) * (1 - m.share);
    if (m.share < 1 && gap > bestGap) { best = m; bestGap = gap; }
  }
  return best;
}
