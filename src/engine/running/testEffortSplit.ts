// A linked test run in two parts, for load (2026-11-02-rpe-in-a-test-run.md). The watch gives one
// activity with one RPE, so warm-up and cool-down would count as heavy as the test. With a best 5 km from
// the series that is the hard part and the rest is easy; without it nothing changes. Never changes the log.

import type { SessionLog } from '../../models/training';
import { isStaleEffort, isUsableBestEffort, testTotals } from './bestEffort';
import { hasRole, type RoleCarrier } from '../planning/templateRoles';

/** Effort of warm-up and cool-down. */
export const EASY_PART_RPE = 3;
// Less than a minute left: the log is the test.
const MIN_EASY_MINUTES = 1;

export interface EffortSplit {
  /** Minutes of the fastest 5 km; standing still falls in the easy part. */
  hardMinutes: number;
  /** Warm-up, cool-down and standing still. */
  easyMinutes: number;
}

/** Only for the role `test`: a race is run at race effort as a whole. A best 5 km still waiting for Akkoord
 * counts too; not one for other totals or on a cut log. */
export function testEffortSplit(log: Pick<SessionLog, 'durationMinutes' | 'bestEffort' | 'trim' | 'cardioData' | 'outdoorData'>, template: RoleCarrier | undefined): EffortSplit | undefined {
  if (!template || !hasRole(template, 'test') || log.trim) return undefined;
  const b = log.bestEffort;
  if (!isUsableBestEffort(b)) return undefined;
  const { km, minutes } = testTotals(log);
  if (b.km > km + 0.05 || isStaleEffort(b, km, minutes)) return undefined;
  const total = Math.max(0, log.durationMinutes || 0);
  const easyMinutes = total - b.minutes;
  if (!(easyMinutes >= MIN_EASY_MINUTES)) return undefined;
  return { hardMinutes: b.minutes, easyMinutes };
}
