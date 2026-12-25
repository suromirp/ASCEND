import type { LegFeeling } from './checkIn';

// Your own leg index (engine/body/legIndexLearning.ts). Both lists are append-only.

/**
 * An answer about your legs that dropped out of the last 60 morning checks. It is kept for 180 days, so the
 * calibration has its window of 90 days. 'goed' is "Gaat goed" (`allNormal`).
 */
export interface LegAnswer {
  /** ISO date of the morning. */
  date: string;
  legs: LegFeeling | 'goed';
  /** Only with soreness: it was in the upper body alone, so it does not count for the legs. */
  upper?: true;
  /** 'voorstel' when you confirmed the proposal of the app, 'zelf' when you chose. Absent on older mornings. */
  from?: 'voorstel' | 'zelf';
}

/**
 * Every decision about the factor; the last row that sets it holds.
 * - 'akkoord': `factor` holds from now on.
 * - 'liever-niet': the factor stays, the row starts a rest of 28 days.
 * - 'standaard': back to a factor of 1.
 * - 'uit': learning is off and the factor is 1 until you turn it on and accept again.
 */
export type LegFactorSource = 'akkoord' | 'liever-niet' | 'standaard' | 'uit';
export interface LegFactorEntry {
  /** ISO time of the decision. */
  at: string;
  /** The factor of the proposal; 1 for 'standaard' and 'uit'. */
  factor: number;
  source: LegFactorSource;
}
