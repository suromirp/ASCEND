// A personal pace check between two tests. The test stays the source of the paces
// (2026-10-27-reading-the-test-run.md); this only says in one sentence whether training runs differ. Training is
// rarely all out, so it is a lower bound: faster beyond the spread of a test (TEST_NOISE), fits up to 10
// percent slower, calmer beyond that. Pure.

import type { SessionLog } from '../../models/training';
import { formatRaceTime, TEST_NOISE, type TestResult } from './racePrediction';
import { vdotOf } from './racePaces';
import { idHasRole, type RoleCarrier } from '../planning/templateRoles';
import { isIndoorLog, logSport } from '../history/sports';
import { addDays, formatDayMonthNL } from '../../utils/dates';

export const CURVE_MIN = { runs: 3, days: 21 };
// This much slower than the test still fits.
const CURVE_FITS_BELOW = 0.1;
const THREE_KM = 3;

export interface TrainingEffort {
  logId: string;
  date: string;
  km: number;
  minutes: number;
  vdot: number;
}

// The fastest three whole kilometres in a row, in seconds.
function fastestThree(kmsSec: number[]): number | undefined {
  let best: number | undefined;
  for (let i = 0; i + THREE_KM <= kmsSec.length; i++) {
    const sum = kmsSec[i] + kmsSec[i + 1] + kmsSec[i + 2];
    if (best === undefined || sum < best) best = sum;
  }
  return best;
}

/** `templates` recognise a test or race by its role; without a known template the roles of the id count. */
export function trainingEffort(log: SessionLog, templates?: Iterable<RoleCarrier>): TrainingEffort | undefined {
  if (idHasRole(log.templateId, 'test', templates) || idHasRole(log.templateId, 'race', templates)) return undefined;
  if (logSport(log) !== 'running' || isIndoorLog(log)) return undefined;
  const d = log.runDetail;
  if (!d) return undefined;
  const make = (km: number, sec: number): TrainingEffort | undefined =>
    sec > 0 ? { logId: log.id, date: log.completedDate, km, minutes: sec / 60, vdot: vdotOf(km, sec / 60) } : undefined;
  if (d.bestFive && d.bestFive.sec > 0) return make(5, d.bestFive.sec);
  // Whole kilometres only: the last piece is shorter.
  const whole = d.kms.filter((k) => !k.partial && k.distanceM >= 990).map((k) => k.sec);
  const three = fastestThree(whole);
  return three === undefined ? undefined : make(THREE_KM, three);
}

type PaceCurveVerdict = 'faster' | 'fits' | 'easier';

export type PaceCurve =
  | { state: 'wait'; test: TestResult; runs: number; readyFrom: string }
  | { state: 'ready'; test: TestResult; runs: number; best: TrainingEffort; verdict: PaceCurveVerdict };

/** `test` must come from pacesFromLogs (testJudgment.ts), never the last test log. Speaks only after three
 * runs and three weeks, so it says nothing in the week after a test (Smyth and Muniz-Pumares 2020,
 * moderate evidence). */
export function paceCurve(logs: readonly SessionLog[], test: TestResult | undefined, today: string, templates?: readonly RoleCarrier[]): PaceCurve | undefined {
  if (!test || test.km <= 0 || test.minutes <= 0) return undefined;
  const efforts = logs
    .filter((l) => l.completedDate > test.date && l.completedDate <= today)
    .map((l) => trainingEffort(l, templates))
    .filter((e): e is TrainingEffort => e !== undefined);
  const readyFrom = addDays(test.date, CURVE_MIN.days);
  if (efforts.length < CURVE_MIN.runs || today < readyFrom) return { state: 'wait', test, runs: efforts.length, readyFrom };
  const best = efforts.reduce((a, b) => (b.vdot > a.vdot || (b.vdot === a.vdot && b.date > a.date) ? b : a));
  const ratio = best.vdot / vdotOf(test.km, test.minutes);
  const verdict: PaceCurveVerdict = ratio - 1 > TEST_NOISE ? 'faster' : ratio >= 1 - CURVE_FITS_BELOW ? 'fits' : 'easier';
  return { state: 'ready', test, runs: efforts.length, best, verdict };
}

export function paceCurveLine(curve: Extract<PaceCurve, { state: 'ready' }>): string {
  const fact = `Je snelste ${curve.best.km} km in training sinds je test was ${formatRaceTime(curve.best.minutes)}, op ${formatDayMonthNL(curve.best.date)}.`;
  if (curve.verdict === 'faster') return `${fact} Je trainingen wijzen op iets sneller dan je laatste test. Een nieuwe test over een paar weken zegt meer.`;
  if (curve.verdict === 'easier') return `${fact} Dat is rustiger dan je test. In training loop je zelden voluit.`;
  return `${fact} Dat past bij je testtempo's.`;
}

/** While it waits: from when and how many runs there are. */
export function paceCurveWaitLine(curve: Extract<PaceCurve, { state: 'wait' }>, today: string): string {
  const runs = Math.max(0, CURVE_MIN.runs - curve.runs);
  const parts: string[] = [];
  if (today < curve.readyFrom) parts.push(`Vanaf ${formatDayMonthNL(curve.readyFrom)}`);
  if (runs > 0) parts.push(`${parts.length > 0 ? 'na' : 'Na'} nog ${runs} ${runs === 1 ? 'loop' : 'loopjes'} met details`);
  return `${parts.join(' en ')} staan je snelste stukken in training naast je test.`;
}
