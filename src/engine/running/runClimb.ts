// One number for the climb of a run, the same everywhere (2026-11-23-climbing-and-illness-signs.md).
// The watch number is the total unless it cannot be believed (watchClimbTrusted); then the own count. The
// km in run in detail are scaled to that total for display only; stored ones stay, and rules with a limit
// on own climb read the field with its mark (climbLimitFor). Pure.

import type { SessionLog } from '../../models/training';
import type { RunDetail, RunKm } from '../../models/runDetail';
import { isStaleRunDetail } from './detail/buildRunDetail';
import { testTotals } from './racePrediction';
import { gainDisagreement, gainSidesFor, ownGainOf, type GainSide } from '../route/elevation';

/** A 0 is no measurement. Otherwise it must agree with the own count (elevation.ts#gainDisagreement). The
 * old dead band always counted too low, so with that mark only a number that is too high is telling. */
export const WATCH_CLIMB_DISTRUST: { old: readonly GainSide[]; counted: readonly GainSide[] } = { old: ['high'], counted: ['low', 'high'] };

export function watchClimbTrusted(log: Pick<SessionLog, 'detail'>, reported: number | undefined): reported is number {
  if (reported === undefined || !Number.isFinite(reported) || reported <= 0) return false;
  const detail = log.detail;
  if (!detail) return true;
  const apart = gainDisagreement(detail.quality.gainAgreementPct, ownGainOf(detail), reported);
  return apart === undefined || !gainSidesFor(detail.counter, WATCH_CLIMB_DISTRUST).includes(apart);
}

const sumOf = (pieces: readonly { gainM?: number }[]): number | undefined =>
  pieces.some((p) => p.gainM !== undefined) ? pieces.reduce((n, p) => n + (p.gainM ?? 0), 0) : undefined;
const lossOf = (pieces: readonly { lossM?: number }[]): number | undefined =>
  pieces.some((p) => p.lossM !== undefined) ? pieces.reduce((n, p) => n + (p.lossM ?? 0), 0) : undefined;

/** You put your own numbers back (watchAlign.ts#restoreManual): what was derived from the source is still on the log, but
 * it no longer speaks for it. */
export const isOnOwnNumbers = (log: Pick<SessionLog, 'externalId' | 'source'>): boolean => !log.externalId && log.source === 'manual';

/** You put your own numbers back: the kilometres and the profile belong to the numbers of the source, which are gone. */
export function hasLeftoverDetail(log: SessionLog): boolean {
  const { km, minutes } = testTotals(log);
  return !log.externalId && !!log.runDetail && isStaleRunDetail(log.runDetail, km, minutes);
}

// The own count: the km of run in detail when present (that is what you see), else the profile.
function ownGain(log: SessionLog): number | undefined {
  if (isOnOwnNumbers(log) || hasLeftoverDetail(log)) return undefined;
  const fromKms = log.runDetail ? sumOf(log.runDetail.kms) : undefined;
  if (fromKms !== undefined) return fromKms;
  return log.detail && log.detail.slices.length > 0 ? ownGainOf(log.detail) : undefined;
}

export interface RunClimb {
  gainM: number;
  // 'log': the number on the log (watch or by hand); 'own': the own count from the series.
  from: 'log' | 'own';
}

/** For every place that names the climb of a training. */
export function runClimb(log: SessionLog): RunClimb | undefined {
  const reported = (log.cardioData ?? log.outdoorData)?.elevationGainM;
  if (!isOnOwnNumbers(log) && watchClimbTrusted(log, reported)) return { gainM: reported, from: 'log' };
  const own = ownGain(log);
  if (own !== undefined) return { gainM: own, from: 'own' };
  return reported !== undefined && Number.isFinite(reported) ? { gainM: reported, from: 'log' } : undefined;
}

/** The same number as the log sheet, "(geschat)" only when the number on the log is estimated. Totals add
 * the number on the log instead. */
export function climbOfLine(log: SessionLog): { elevationGainM?: number; elevationEstimated?: boolean } {
  const climb = runClimb(log);
  if (!climb) return {};
  return { elevationGainM: climb.gainM, elevationEstimated: climb.from === 'log' && !!(log.cardioData ?? log.outdoorData)?.estimatedElevation };
}

/** The factor by which the km of run in detail follow the climb and descent of the log. 1 when the total is
 * the own count, when there is nothing to scale, or when the km belong to other totals. */
export function climbScale(log: SessionLog): { gain: number; loss: number } {
  const one = { gain: 1, loss: 1 };
  const rd = log.runDetail;
  const d = log.cardioData ?? log.outdoorData;
  if (!rd || !d) return one;
  if (d.distanceKm !== undefined && Math.abs(rd.wholeKm - d.distanceKm) > 0.05) return one;
  const climb = runClimb(log);
  const own = sumOf(rd.kms);
  if (!climb || climb.from !== 'log' || own === undefined || !(own > 0)) return one;
  const ownLoss = lossOf(rd.kms);
  const watchLoss = d.elevationLossM;
  const loss = watchLoss !== undefined && watchLoss > 0 && ownLoss !== undefined && ownLoss > 0 ? watchLoss / ownLoss : 1;
  return { gain: climb.gainM / own, loss };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function scalePiece<T extends Pick<RunKm, 'gainM' | 'lossM'>>(p: T, s: { gain: number; loss: number }): T {
  return {
    ...p,
    ...(p.gainM !== undefined ? { gainM: round1(p.gainM * s.gain) } : {}),
    ...(p.lossM !== undefined ? { lossM: round1(p.lossM * s.loss) } : {}),
  };
}

/** A copy with km, laps and best 5 km scaled to the total. For display only, never store. */
export function withClimbScale(rd: RunDetail, s: { gain: number; loss: number }): RunDetail {
  if (s.gain === 1 && s.loss === 1) return rd;
  return {
    ...rd,
    kms: rd.kms.map((k) => scalePiece(k, s)),
    ...(rd.laps ? { laps: rd.laps.map((l) => scalePiece(l, s)) } : {}),
    ...(rd.bestFive ? { bestFive: { ...rd.bestFive, kms: rd.bestFive.kms.map((k) => scalePiece(k, s)) } } : {}),
  };
}

/** `shown` for numbers on the screen; `rules` are the stored km, for every verdict with a limit on own climb. */
export function runDetailViews(log: SessionLog, rd: RunDetail): { shown: RunDetail; rules: RunDetail } {
  return { shown: withClimbScale(rd, climbScale(log)), rules: rd };
}
