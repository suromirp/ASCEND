import type { RouteProposal, RouteTarget } from '../../../models/route';
import { askedSize, loopSize } from './runTime';
import { CLEAN_REPEAT_MAX } from '../routeGeometry';

// Within this share of the distance a round loop is on length (setting RouteTarget.loopBand).
export const LOOP_BAND = 0.1;
const LOOP_BAND_VALUES = [0.05, 0.1, 0.15] as const;
type LoopBandSetting = (typeof LOOP_BAND_VALUES)[number];
export const resolveLoopBand = (raw: unknown): LoopBandSetting => (LOOP_BAND_VALUES.includes(raw as LoopBandSetting) ? (raw as LoopBandSetting) : LOOP_BAND);
// How much of a round loop outside the approach may repeat (RouteTarget.loopRepeat).
const LOOP_REPEAT_VALUES = [0.05, 0.1, 0.2] as const;
type LoopRepeatSetting = (typeof LOOP_REPEAT_VALUES)[number];
export const resolveLoopRepeat = (raw: unknown): LoopRepeatSetting => (LOOP_REPEAT_VALUES.includes(raw as LoopRepeatSetting) ? (raw as LoopRepeatSetting) : CLEAN_REPEAT_MAX);
const loopBandOf = (target: Pick<RouteTarget, 'loopBand'>): number => resolveLoopBand(target.loopBand);
export const loopRepeatOf = (target: Pick<RouteTarget, 'loopRepeat'>): number => resolveLoopRepeat(target.loopRepeat);
// More than this share off the distance: offer no round loop, out and back becomes the proposal.
export const LOOP_FAR = 0.25;
// More than this share walked twice is not a loop but out and back.
export const LOOP_HALF = 0.25;

// How far a loop is from what the training asks, as a share of it: in time for a run on time, else in distance.
export const lengthOff = (p: Pick<RouteProposal, 'distanceM' | 'ascentM'>, target: RouteTarget): number => {
  const d = askedSize(target);
  return d > 0 ? Math.abs(loopSize(p, target) - d) / d : 0;
};
// This close to the time of the training a loop fits: 2 minutes of 40, 4 of 85. The search goes on until then, and only
// between loops this close does something else than time decide.
export const TIME_CLOSE = 0.05;
export const closeOnTime = (p: Pick<RouteProposal, 'distanceM' | 'ascentM'>, target: RouteTarget): boolean => lengthOff(p, target) <= TIME_CLOSE + 1e-9;
// A loop this little off the time of the training is not worth an amber word: 3 minutes, or a tenth of a long run.
const TIME_QUIET_MIN = 3;
const TIME_QUIET_SHARE = 0.1;
export const timeOffMatters = (loopMinutes: number, askedMinutes: number): boolean => Math.abs(loopMinutes - askedMinutes) > Math.max(TIME_QUIET_MIN, askedMinutes * TIME_QUIET_SHARE);
/** The difference between two loops of a run that says nothing, in flat metres: the quiet band of `timeOffMatters`. */
export const quietSizeM = (fromM: number, paceSecKm: number): number => Math.max((TIME_QUIET_MIN * 60 * 1000) / paceSecKm, fromM * TIME_QUIET_SHARE);
/** A run that is planned in minutes; a walk has its own norm and a fixed distance is no time. */
export const isTimedRun = (target: Pick<RouteTarget, 'minutes' | 'run'>): boolean => target.minutes === undefined && target.run?.flatKm !== undefined;

export const withinLoopBand = (p: Pick<RouteProposal, 'distanceM' | 'ascentM'>, target: RouteTarget): boolean => lengthOff(p, target) <= loopBandOf(target) + 1e-9;
