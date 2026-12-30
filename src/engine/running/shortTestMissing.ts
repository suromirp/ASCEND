// Why a run that should have held the short test gives no result: outside its window, split by a pause of the
// watch, or not run. Only words, never a ShortTestResult. Limits in shortTestRules.ts. Pure.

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

interface TestPiece {
  paceSecKm: number;
  /** The pauses inside it. */
  pauses: SeriesPause[];
}

// The fastest four minutes of running that begin between minute 5 and 20, with the pauses cut out of the clock.
function fastestRunning(p: readonly SeriesPoint[], pauses: readonly SeriesPause[]): TestPiece | undefined {
  let cut = 0;
  let next = 0;
  const running = p.map((x) => {
    while (next < pauses.length && pauses[next].toSec <= x.t) {
      cut += pauses[next].toSec - pauses[next].fromSec;
      next++;
    }
    return { t: x.t - cut, d: x.d };
  });
  let best: { i: number; dist: number } | undefined;
  for (let i = 0; i < p.length; i++) {
    if (p[i].t < R.searchFromSec) continue;
    if (p[i].t > R.searchToSec) break;
    const d = distAt(running, running[i].t + R.testSec);
    if (d === undefined) break;
    if (!best || d - p[i].d > best.dist) best = { i, dist: d - p[i].d };
  }
  if (!best || best.dist <= 0) return undefined;
  const startSec = p[best.i].t;
  let endSec = startSec + R.testSec;
  const inside: SeriesPause[] = [];
  for (const x of pauses) {
    if (x.fromSec < startSec) continue;
    if (x.fromSec >= endSec) break;
    inside.push(x);
    endSec += x.toSec - x.fromSec;
  }
  return { paceSecKm: R.testSec / (best.dist / 1000), pauses: inside };
}

const pauseLength = (sec: number) => (sec < 57.5 ? text.seconds(Math.round(sec / 5) * 5) : text.minutes(Math.round(sec / 60)));

export interface MissingShortTest {
  facts: string[];
  line: string;
}

/** What to say about a run in which `findShortTest` found nothing. */
export function missingShortTest(set: StreamSet, targetSecKm: number): MissingShortTest {
  const p = distancePoints(set);
  if (p.length < 2 || p[p.length - 1].d <= 0) return { facts: [], line: text.noDistance };
  const minutes = R.testSec / 60;
  const pauses = pausesOf(p);
  const fastest = fastestRunning(p, pauses);
  if (fastest && fastest.pauses.length > 0 && offPace(fastest.paceSecKm, targetSecKm) <= R.foundTolerance) {
    return { facts: [text.pacedAt(clockPace(fastest.paceSecKm), clockPace(targetSecKm))], line: text.paused(fastest.pauses.length, pauseLength(pauseSeconds(fastest.pauses))) };
  }
  const outside = locateOutside(p, targetSecKm);
  if (outside !== undefined) {
    const minute = Math.floor(outside / 60) + 1;
    return { facts: [], line: outside < R.searchFromSec ? text.early(minute, R.warmupSec / 60) : text.late(minute, R.validFromSec / 60, R.validToSec / 60) };
  }
  return { facts: fastest ? [text.fastest(minutes, clockPace(fastest.paceSecKm))] : [], line: text.none(minutes, clockPace(targetSecKm)) };
}
