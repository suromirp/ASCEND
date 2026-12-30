// Why a run that should have held the short test gives no result: split by a pause of the watch, outside its
// window, or nothing near the test pace. Only words, never a ShortTestResult, and only what was measured.
// Limits in shortTestRules.ts. Pure.

import type { StreamSet } from '../../models/activityDetail';
import { SHORT_TEST_RULES as R } from './shortTestRules';
import { distancePoints } from './bestEffort';
import { clockPace } from './shortTest';
import { distAt, pausesOf, pauseSeconds, type SeriesPause, type SeriesPoint } from './seriesPauses';
import { shortTestText as text } from '../../text/shortTest';

const offPace = (pace: number, target: number) => Math.abs(pace / target - 1);

// Where the test sat outside minute 5 to 20; never part of your own median.
function locateOutside(p: readonly SeriesPoint[], targetSecKm: number): number | undefined {
  let best: { startSec: number; off: number } | undefined;
  for (const point of p) {
    if (point.t >= R.searchFromSec && point.t <= R.searchToSec) continue;
    const end = point.t + R.testSec;
    if (end > p[p.length - 1].t) break;
    const d = distAt(p, end);
    if (d === undefined) break;
    const dist = d - point.d;
    if (dist <= 0) continue;
    const off = offPace(R.testSec / (dist / 1000), targetSecKm);
    if (off > R.foundTolerance) continue;
    if (!best || off < best.off) best = { startSec: point.t, off };
  }
  return best?.startSec;
}

// One moment of running: the seconds and metres of the pauses are cut out. `clock` is the time on the watch, for the
// moment of a pause the time you went on.
interface RunningPoint extends SeriesPoint {
  clock: number;
}

function runningOf(p: readonly SeriesPoint[], pauses: readonly SeriesPause[]): RunningPoint[] {
  const out: RunningPoint[] = [];
  let sec = 0;
  let metres = 0;
  let next = 0;
  for (const x of p) {
    while (next < pauses.length && pauses[next].toSec <= x.t) {
      sec += pauses[next].toSec - pauses[next].fromSec;
      metres += pauses[next].metres;
      next++;
    }
    const point = { t: x.t - sec, d: x.d - metres, clock: x.t };
    if (out.length > 0 && point.t <= out[out.length - 1].t) out[out.length - 1] = point;
    else out.push(point);
  }
  return out;
}

const paceBetween = (r: readonly RunningPoint[], from: number, to: number): number => {
  const a = distAt(r, from);
  const b = distAt(r, to);
  return a === undefined || b === undefined || b <= a ? Infinity : (to - from) / ((b - a) / 1000);
};

/** The fastest four minutes of running that begin between these moments on the watch. */
function fastestRunning(r: readonly RunningPoint[], fromSec: number, toSec: number): { start: number; paceSecKm: number } | undefined {
  let best: { start: number; paceSecKm: number } | undefined;
  for (const x of r) {
    if (x.clock < fromSec) continue;
    if (x.clock > toSec || x.t + R.testSec > r[r.length - 1].t) break;
    const paceSecKm = paceBetween(r, x.t, x.t + R.testSec);
    if (Number.isFinite(paceSecKm) && (!best || paceSecKm < best.paceSecKm)) best = { start: x.t, paceSecKm };
  }
  return best;
}

// A pause splits the test only with running at about test pace on both sides; one just before or after it does not.
function splitTest(r: readonly RunningPoint[], pauses: readonly SeriesPause[], targetSecKm: number): { paceSecKm: number; pauses: SeriesPause[] } | undefined {
  const best = fastestRunning(r, R.searchFromSec, R.searchToSec);
  if (!best || offPace(best.paceSecKm, targetSecKm) > R.foundTolerance) return undefined;
  const end = best.start + R.testSec;
  const inside: SeriesPause[] = [];
  const at: number[] = [];
  let cut = 0;
  for (const x of pauses) {
    const moment = x.fromSec - cut;
    cut += x.toSec - x.fromSec;
    if (moment - best.start < R.splitSideSec || end - moment < R.splitSideSec) continue;
    inside.push(x);
    at.push(moment);
  }
  if (inside.length === 0) return undefined;
  const sides = [paceBetween(r, best.start, at[0]), paceBetween(r, at[at.length - 1], end)];
  return sides.every((pace) => offPace(pace, targetSecKm) <= R.splitTolerance) ? { paceSecKm: best.paceSecKm, pauses: inside } : undefined;
}

const pauseLength = (sec: number) => (sec < 57.5 ? text.seconds(Math.round(sec / 5) * 5) : text.minutes(Math.round(sec / 30) / 2));

export interface MissingShortTest {
  facts: string[];
  line: string;
}

/** What to say about a run in which `findShortTest` found nothing. */
export function missingShortTest(set: StreamSet, targetSecKm: number): MissingShortTest {
  const p = distancePoints(set);
  if (p.length < 2 || p[p.length - 1].d <= 0) return { facts: [], line: text.noPace };
  const asked = clockPace(targetSecKm);
  const pauses = pausesOf(set);
  const running = runningOf(p, pauses);
  const split = splitTest(running, pauses, targetSecKm);
  if (split) return { facts: [text.pacedAt(clockPace(split.paceSecKm), asked)], line: text.paused(split.pauses.length, pauseLength(pauseSeconds(split.pauses))) };
  const outside = locateOutside(p, targetSecKm);
  if (outside !== undefined) {
    const minute = Math.floor(outside / 60) + 1;
    return { facts: [], line: outside < R.searchFromSec ? text.early(minute, R.warmupSec / 60) : text.late(minute, R.validFromSec / 60, R.validToSec / 60) };
  }
  // Over the whole run, because the sentence speaks about the whole run.
  const fastest = fastestRunning(running, 0, Infinity);
  if (!fastest || offPace(fastest.paceSecKm, targetSecKm) <= R.foundTolerance) return { facts: [], line: text.unreadable };
  return { facts: [], line: text.none(R.testSec / 60, clockPace(fastest.paceSecKm), asked) };
}
