// What to do differently next time, only when the numbers of this run support it. Words only: it never changes the
// plan or a pace. Silent with pain, on a test and in a race, because the caller passes only easy, long and block runs
// and this file checks the rest. The limits are own assumptions.

import type { RunDetail, RunLap, RunLine } from '../../models/runDetail';
import { isNum } from '../../utils/guards';
import type { PaceRange } from './racePaces';
import type { RunKind } from './detailView/runKind';
import { HILLY_M_PER_KM, MIN_REPEAT_M } from './runDetailRules';

export const NEXT_TIME = {
  // The last stretch above the target zone: at least this share of the distance and this long.
  stretchShare: 0.15,
  stretchMinutes: 8,
  // A stretch that began before this share is not the last part but the whole run.
  stretchFromShare: 0.15,
  // A dip under the limit does not end the stretch while this share of its points is above.
  stretchAboveShare: 0.85,
  // The pace of the stretch and of the run before it differ at most this much.
  samePacePct: 3,
  // Each half of the stretch and of the run before it stays this close to the stretch. Wider, because a few minutes
  // swing more on GPS than a whole part.
  halfPacePct: 5,
  // The heart rate has to be known this far into the run, and for this share of the points of both parts.
  knownUntilShare: 0.95,
  knownShare: 0.85,
  // Start this much slower than the pace of this run.
  slowerPct: 3,
  // Blocks: how many, how much faster than the mean the first was and how much slower the last.
  minLaps: 4,
  firstFastPct: 2,
  lastSlowPct: 3,
  // A last block shorter than this share of the ones before it was broken off and is no ending to judge.
  lastWholeShare: 0.8,
  roundSec: 5,
} as const;

export interface NextTime {
  kind: 'drift' | 'fastStart';
  /** Seconds per km to start with. */
  startPace: number;
  /** The part of the run it is about, in metres. */
  fromM: number;
  toM: number;
  /** Only for blocks: the pace of the first and the last one. */
  firstPace?: number;
  lastPace?: number;
}

export interface NextTimeInput {
  kind: RunKind;
  rd: Pick<RunDetail, 'line' | 'laps' | 'totalM'> | undefined;
  /** The pace of the whole run as the screen shows it. */
  paceSecKm: number | undefined;
  /** The top of the target zone in beats. */
  zoneTop: number | undefined;
  /** The easy pace of the plan. Absent without a test. */
  band?: PaceRange;
  pain: boolean;
}

const round5 = (sec: number) => Math.round(sec / NEXT_TIME.roundSec) * NEXT_TIME.roundSec;
const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** The index from which the heart rate stayed above `top` until the end of the run. */
function lastStretchFrom(line: RunLine, top: number): number | undefined {
  let above = 0;
  let known = 0;
  let from: number | undefined;
  for (let i = line.n - 1; i >= 0; i--) {
    const hr = line.hr[i];
    if (!isNum(hr)) continue;
    known++;
    if (hr > top) above++;
    const share = above / known;
    if (hr > top && share >= NEXT_TIME.stretchAboveShare) from = i;
    // Far below the share it can never come back within what is left.
    else if (above + i < NEXT_TIME.stretchAboveShare * (known + i)) break;
  }
  return from;
}

// A strap that fell off says nothing about the rest of the run.
function heartKnown(line: RunLine, from: number, last: number): boolean {
  const total = line.distM[last];
  let end = last;
  while (end > 0 && !isNum(line.hr[end])) end--;
  if (line.distM[end] / total < NEXT_TIME.knownUntilShare) return false;
  const share = (xs: readonly (number | null)[]) => xs.filter(isNum).length / xs.length;
  return share(line.hr.slice(0, from)) >= NEXT_TIME.knownShare && share(line.hr.slice(from, last + 1)) >= NEXT_TIME.knownShare;
}

// Seconds per km and seconds of running between two points, from the pace of the line.
function stretchOf(line: RunLine, from: number, to: number): { pace: number; sec: number } | undefined {
  let sec = 0;
  let metres = 0;
  for (let i = from; i < to; i++) {
    const pace = line.paceSecKm[i];
    const m = line.distM[i + 1] - line.distM[i];
    if (!isNum(pace) || !(m > 0)) continue;
    sec += (pace * m) / 1000;
    metres += m;
  }
  return metres > 0 ? { pace: (sec / metres) * 1000, sec } : undefined;
}

// The mean of a part can hide that you went faster or slower inside it, and that moves the heart rate too.
function evenPace(line: RunLine, from: number, last: number): boolean {
  const stretch = stretchOf(line, from, last);
  const before = stretchOf(line, 0, from);
  if (!stretch || !before) return false;
  const off = (pace: number) => Math.abs(pace / stretch.pace - 1) * 100;
  const [a, b] = [Math.round(from / 2), Math.round((from + last) / 2)];
  const halves = [stretchOf(line, 0, a), stretchOf(line, a, from), stretchOf(line, from, b), stretchOf(line, b, last)];
  return off(before.pace) <= NEXT_TIME.samePacePct && halves.every((h) => !!h && off(h.pace) <= NEXT_TIME.halfPacePct);
}

function climbPerKm(line: RunLine, from: number, to: number): number {
  const alt = line.altitudeM.slice(from, to + 1).filter(isNum);
  const km = (line.distM[to] - line.distM[from]) / 1000;
  const up = alt.slice(1).reduce((sum, a, i) => sum + Math.max(0, a - alt[i]), 0);
  return km > 0 ? up / km : 0;
}

/** The heart rate rose above the zone while the pace stayed: start slower. */
export function driftAdvice({ rd, paceSecKm, zoneTop, band }: Pick<NextTimeInput, 'rd' | 'paceSecKm' | 'zoneTop' | 'band'>): NextTime | undefined {
  const line = rd?.line;
  if (!line || zoneTop === undefined || !paceSecKm) return undefined;
  const last = line.n - 1;
  const total = line.distM[last];
  const from = lastStretchFrom(line, zoneTop);
  if (from === undefined || !(total > 0)) return undefined;
  const share = (total - line.distM[from]) / total;
  if (share < NEXT_TIME.stretchShare || line.distM[from] / total < NEXT_TIME.stretchFromShare) return undefined;
  const stretch = stretchOf(line, from, last);
  if (!heartKnown(line, from, last) || !stretch || stretch.sec < NEXT_TIME.stretchMinutes * 60 || !evenPace(line, from, last)) return undefined;
  // A climb at the end explains the heart rate by itself.
  if (climbPerKm(line, from, last) > HILLY_M_PER_KM.counted) return undefined;
  const wanted = round5(paceSecKm * (1 + NEXT_TIME.slowerPct / 100));
  // Inside the band, in whole steps, so that rounding never leaves it.
  const slowest = band ? Math.floor(band.slow / NEXT_TIME.roundSec) * NEXT_TIME.roundSec : wanted;
  const fastest = band ? Math.ceil(band.fast / NEXT_TIME.roundSec) * NEXT_TIME.roundSec : wanted;
  const startPace = Math.min(Math.max(wanted, fastest), slowest);
  // Already as slow as the band goes: there is nothing to advise.
  if (startPace < paceSecKm + 1) return undefined;
  return { kind: 'drift', startPace, fromM: line.distM[from], toM: total };
}

/** The work laps of a run with blocks, only when each has a pace the GPS can be trusted for. */
export function comparableLaps(laps: readonly RunLap[] | undefined): RunLap[] {
  const work = (laps ?? []).filter((l) => l.kind === 'work');
  return work.length > 0 && work.every((l) => isNum(l.paceSecKm) && l.distanceM >= MIN_REPEAT_M) ? work : [];
}

/** Whether the last block was as long as the ones before it, so that its pace says how you ended. */
export function lastLapIsWhole(work: readonly RunLap[]): boolean {
  if (work.length < 2) return false;
  return work[work.length - 1].distanceM >= NEXT_TIME.lastWholeShare * mean(work.slice(0, -1).map((l) => l.distanceM));
}

/** Blocks begun too fast: start at the mean pace of the ones in the middle. */
export function blocksAdvice(laps: readonly RunLap[] | undefined): NextTime | undefined {
  const work = comparableLaps(laps);
  if (work.length < NEXT_TIME.minLaps || !lastLapIsWhole(work)) return undefined;
  const paces = work.map((l) => l.paceSecKm as number);
  const all = mean(paces);
  const first = paces[0];
  const last = paces[paces.length - 1];
  if ((all - first) / all * 100 < NEXT_TIME.firstFastPct) return undefined;
  if (last < Math.max(...paces) || (last - all) / all * 100 < NEXT_TIME.lastSlowPct) return undefined;
  const startPace = round5(mean(paces.slice(1, -1)));
  if (startPace <= first) return undefined;
  const lap = work[work.length - 1];
  return { kind: 'fastStart', startPace, fromM: lap.startM, toM: lap.endM, firstPace: first, lastPace: last };
}

export function nextTime(input: NextTimeInput): NextTime | undefined {
  if (input.pain) return undefined;
  if (input.kind === 'easy' || input.kind === 'long') return driftAdvice(input);
  return input.kind === 'blocks' ? blocksAdvice(input.rd?.laps) : undefined;
}
