// Kilometres and laps of a run from its full series; this measures only, judging is runDetailRules.ts.
// A km is read from the distance series with a straight line at each mark; laps only give boundaries
// and a label. A pause over 20 s does not count in a km time. The track is never kept. Pure.

import type { StreamSet } from '../../../models/activityDetail';
import type { StoredLap } from '../../../models/activityStreams';
import type { RunDetail, RunKm } from '../../../models/runDetail';
import { ELEVATION_COUNTER } from '../../route/elevation';
import { effortFingerprint, fastestWindow } from '../bestEffort';
import { isNum } from '../../../utils/guards';
import type { WindAgainst } from './wind';
import { trackOf, round, clockAt } from './track';
import { measuresOf, piecesOf, lineOf, lapsOf } from './pieces';

// The whole.

interface BuildRunDetailOptions {
  // Totals of the log, stored on the result so a correction at the source makes it stale.
  logKm: number;
  logMinutes: number;
  builtAt: string;
  laps?: StoredLap[];
  wind?: WindAgainst;
  // Best stretch of this length, 5 km by default. Null: do not look.
  bestKm?: number | null;
}

/** Undefined when the series cannot give kilometres (under 1 km, no distance or speed). */
export function buildRunDetail(set: StreamSet, opts: BuildRunDetailOptions): RunDetail | undefined {
  const tr = trackOf(set);
  if (!tr) return undefined;
  const m = measuresOf(set);
  const kms = piecesOf(tr, m, 0, tr.total, opts.wind);
  if (kms.length === 0) return undefined;
  const pauseSec = tr.p[tr.p.length - 1].t - tr.p[0].t - tr.moving[tr.moving.length - 1];
  const out: RunDetail = {
    version: 1,
    counter: ELEVATION_COUNTER,
    wholeKm: opts.logKm,
    wholeMinutes: opts.logMinutes,
    builtAt: opts.builtAt,
    totalM: round(tr.total, 0),
    movingSec: round(tr.moving[tr.moving.length - 1], 0),
    pauseSec: round(Math.max(0, pauseSec), 0),
    kms,
    line: lineOf(tr, m),
  };
  if (opts.wind) out.windKnown = kms.some((k) => k.headwindKmh !== undefined);
  const laps = opts.laps ? lapsOf(tr, m, opts.laps) : [];
  if (laps.length > 0) out.laps = laps;
  const bestKm = opts.bestKm === undefined ? 5 : opts.bestKm;
  if (bestKm && tr.total >= bestKm * 1000) {
    const w = fastestWindow(set, bestKm * 1000);
    if (w) {
      out.bestFive = {
        startM: round(w.startM, 0),
        endM: round(w.endM, 0),
        startSec: round(clockAt(tr, w.startM) - tr.p[0].t, 0),
        sec: round(w.seconds, 1),
        kms: piecesOf(tr, m, w.startM, w.endM, opts.wind),
      };
    }
  }
  return out;
}

// Standing still at the edges.

// Movement within this many metres of either end does not count as start or end of the run.
const EDGE_M = 10;

/** Seconds the watch ran before the first movement and after the last one. */
export interface EdgePauses {
  headSec: number;
  tailSec: number;
}

/** From the full series. A stop you ran on from, more than 10 m before the end, is not counted here. */
export function edgePausesOfStreams(set: StreamSet): EdgePauses | undefined {
  const tr = trackOf(set);
  if (!tr) return undefined;
  const moves = (k: number) => tr.pause[k] === 0 && tr.p[k + 1].d > tr.p[k].d;
  // Drift or a step at either end does not make the pause a stop during the run.
  let first = 0;
  while (first < tr.pause.length && !(moves(first) && tr.p[first + 1].d > EDGE_M)) first++;
  let last = tr.pause.length - 1;
  while (last >= 0 && !(moves(last) && tr.p[last].d < tr.total - EDGE_M)) last--;
  if (last < first) return { headSec: 0, tailSec: 0 };
  let headSec = 0;
  for (let k = 0; k < first; k++) headSec += tr.pause[k];
  let tailSec = 0;
  for (let k = last + 1; k < tr.pause.length; k++) tailSec += tr.pause[k];
  return { headSec: round(headSec, 0), tailSec: round(tailSec, 0) };
}

// Fingerprint.

export const runDetailFingerprint = effortFingerprint;

export function isStaleRunDetail(rd: Pick<RunDetail, 'wholeKm' | 'wholeMinutes'>, km: number, minutes: number): boolean {
  return Math.abs(rd.wholeKm - km) > 0.005 || Math.abs(rd.wholeMinutes - minutes) > 0.05;
}

/** The shape the screen relies on. */
export function isUsableRunDetail(raw: unknown): raw is RunDetail {
  if (typeof raw !== 'object' || raw === null) return false;
  const r = raw as Partial<RunDetail>;
  if (r.version !== 1 || !isNum(r.wholeKm) || !isNum(r.wholeMinutes) || !isNum(r.totalM) || !isNum(r.movingSec) || !isNum(r.pauseSec)) return false;
  if (!Array.isArray(r.kms) || r.kms.length === 0 || r.kms.length > 400) return false;
  const kmOk = (k: unknown) => typeof k === 'object' && k !== null && isNum((k as RunKm).index) && isNum((k as RunKm).sec) && isNum((k as RunKm).paceSecKm) && isNum((k as RunKm).distanceM) && isNum((k as RunKm).startM) && isNum((k as RunKm).endM);
  if (!r.kms.every(kmOk)) return false;
  const l = r.line;
  if (!l || !isNum(l.n) || l.n < 2 || ![l.distM, l.timeSec, l.paceSecKm, l.hr, l.altitudeM].every((a) => Array.isArray(a) && a.length === l.n)) return false;
  if (r.laps !== undefined && (!Array.isArray(r.laps) || !r.laps.every((x) => typeof x === 'object' && x !== null && isNum(x.startSec) && isNum(x.endSec) && isNum(x.sec)))) return false;
  if (r.bestFive !== undefined) {
    const b = r.bestFive;
    if (typeof b !== 'object' || b === null || !isNum(b.startM) || !isNum(b.endM) || !isNum(b.sec) || !isNum(b.startSec) || !Array.isArray(b.kms) || !b.kms.every(kmOk)) return false;
  }
  return true;
}
