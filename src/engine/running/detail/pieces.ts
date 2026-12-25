// The pieces of a run detail: per km, per lap and the line.

import type { StreamSet } from '../../../models/activityDetail';
import type { StoredLap } from '../../../models/activityStreams';
import type { RunKm, RunLap, RunLine } from '../../../models/runDetail';
import { isNum } from '../../../utils/guards';
import { type Series, stretchByDistance, climbOver, gapPace, meanOver, maxOver, stretchByTime } from './stretches';
import { type Track, clockAt, round, atTime, movingAt, atDistance } from './track';
import type { WindAgainst } from './wind';

// A shorter last piece is left out; up to 1 km it shows as partial.
export const MIN_PIECE_M = 100;
// GAP is shown from this much climb or descent in a km (own assumption).
const GAP_MIN_CHANGE_M = 10;
const LINE_POINTS = 150;

interface Measures {
  hr: Series;
  cadence: Series;
  step: Series;
  osc: Series;
  ratio: Series;
  stance: Series;
  balance: Series;
  power: Series;
  resp: Series;
}

export function measuresOf(set: StreamSet): Measures {
  return {
    hr: set.heartRate,
    cadence: set.cadence,
    step: set.stepLengthM,
    osc: set.verticalOscillationMm,
    ratio: set.verticalRatioPct,
    stance: set.stanceTimeMs,
    balance: set.stanceBalanceLeftPct,
    power: set.powerW,
    resp: set.respirationRpm,
  };
}

function pauseWithin(tr: Track, a: number, b: number): number {
  let sec = 0;
  for (let k = 0; k < tr.pause.length; k++) {
    if (tr.pause[k] <= 0) continue;
    const da = tr.p[k].d;
    const db = tr.p[k + 1].d;
    if (db > da) {
      const overlap = Math.min(b, db) - Math.max(a, da);
      if (overlap > 0) sec += tr.pause[k] * (overlap / (db - da));
    } else if (da >= a && (da < b || (b >= tr.total && da <= b))) {
      sec += tr.pause[k];
    }
  }
  return sec;
}

function kmOf(tr: Track, m: Measures, index: number, a: number, b: number, wind: WindAgainst | undefined): RunKm {
  const distanceM = b - a;
  const elapsed = clockAt(tr, b) - clockAt(tr, a);
  const pauseSec = pauseWithin(tr, a, b);
  const sec = Math.max(1, elapsed - pauseSec);
  const s = stretchByDistance(tr, a, b);
  const climb = climbOver(tr, s);
  const km: RunKm = {
    index,
    startM: round(a, 1),
    endM: round(b, 1),
    distanceM: round(distanceM, 1),
    sec: round(sec, 1),
    paceSecKm: round((sec / distanceM) * 1000, 1),
  };
  if (pauseSec > 0.5) km.pauseSec = round(pauseSec, 1);
  if (climb) {
    km.gainM = round(climb.gain, 1);
    km.lossM = round(climb.loss, 1);
    if (Math.max(climb.gain, climb.loss) >= GAP_MIN_CHANGE_M) {
      const gap = gapPace(tr, s, sec);
      if (gap !== undefined) km.gapSecKm = round(gap, 1);
    }
  }
  const put = (key: 'hrAvg' | 'cadence' | 'stepLengthM' | 'oscillationMm' | 'verticalRatioPct' | 'stanceTimeMs' | 'stanceBalanceLeftPct' | 'powerW' | 'respirationRpm', series: Series, decimals: number) => {
    const v = meanOver(tr, series, s);
    if (v !== undefined) km[key] = round(v, decimals);
  };
  put('hrAvg', m.hr, 1);
  const hrMax = maxOver(tr, m.hr, s);
  if (hrMax !== undefined) km.hrMax = Math.round(hrMax);
  put('cadence', m.cadence, 1);
  put('stepLengthM', m.step, 3);
  put('oscillationMm', m.osc, 1);
  put('verticalRatioPct', m.ratio, 2);
  put('stanceTimeMs', m.stance, 0);
  put('stanceBalanceLeftPct', m.balance, 1);
  put('powerW', m.power, 0);
  put('respirationRpm', m.resp, 1);
  const against = wind?.(a, b);
  if (isNum(against)) km.headwindKmh = round(against, 1);
  if (distanceM < 1000 - 1e-6 && b >= tr.total - 1e-6) km.partial = true;
  return km;
}

// Pieces of 1000 metres from `from`; the last one is kept from MIN_PIECE_M.
export function piecesOf(tr: Track, m: Measures, from: number, to: number, wind: WindAgainst | undefined): RunKm[] {
  const out: RunKm[] = [];
  for (let a = from, index = 1; a < to - 1e-6; a += 1000, index++) {
    const b = Math.min(a + 1000, to);
    if (b - a < MIN_PIECE_M) break;
    out.push(kmOf(tr, m, index, a, b, wind));
  }
  return out;
}

// Laps.

export function lapsOf(tr: Track, m: Measures, stored: StoredLap[]): RunLap[] {
  const firstT = tr.p[0].t;
  const lastT = tr.p[tr.p.length - 1].t;
  const valid = stored
    .filter((l) => isNum(l.startSec) && isNum(l.endSec) && l.endSec > l.startSec + 1 && l.endSec > firstT && l.startSec < lastT)
    .sort((a, b) => a.startSec - b.startSec);
  const out: RunLap[] = [];
  valid.forEach((l, n) => {
    const startSec = Math.max(l.startSec, firstT);
    const endSec = Math.min(l.endSec, lastT);
    const s = stretchByTime(tr, startSec, endSec);
    const startM = atTime(tr, startSec, (k) => tr.p[k].d);
    const endM = atTime(tr, endSec, (k) => tr.p[k].d);
    const movingStart = atTime(tr, startSec, (k) => tr.moving[k]);
    const movingEnd = atTime(tr, endSec, (k) => tr.moving[k]);
    const sec = Math.max(1, movingEnd - movingStart);
    const distanceM = endM - startM;
    const lap: RunLap = {
      index: n + 1,
      startSec: round(startSec, 1),
      endSec: round(endSec, 1),
      startM: round(startM, 1),
      endM: round(endM, 1),
      distanceM: round(distanceM, 1),
      sec: round(sec, 1),
    };
    if (l.kind) lap.kind = l.kind;
    if (l.label) lap.label = l.label;
    if (distanceM >= 20) lap.paceSecKm = round((sec / distanceM) * 1000, 1);
    const climb = climbOver(tr, s);
    if (climb) {
      lap.gainM = round(climb.gain, 1);
      lap.lossM = round(climb.loss, 1);
      if (distanceM >= 200 && Math.max(climb.gain, climb.loss) >= GAP_MIN_CHANGE_M) {
        const gap = gapPace(tr, s, sec);
        if (gap !== undefined) lap.gapSecKm = round(gap, 1);
      }
    }
    const hr = meanOver(tr, m.hr, s);
    if (hr !== undefined) lap.hrAvg = round(hr, 1);
    const hrMax = maxOver(tr, m.hr, s);
    if (hrMax !== undefined) lap.hrMax = Math.round(hrMax);
    const cadence = meanOver(tr, m.cadence, s);
    if (cadence !== undefined) lap.cadence = round(cadence, 1);
    const step = meanOver(tr, m.step, s);
    if (step !== undefined) lap.stepLengthM = round(step, 3);
    const power = meanOver(tr, m.power, s);
    if (power !== undefined) lap.powerW = round(power, 0);
    // Fall of the heart rate in the first minute of a recovery.
    if (l.kind === 'recovery' && endSec - startSec >= 65 && m.hr) {
      const head = meanOver(tr, m.hr, stretchByTime(tr, startSec, startSec + 5));
      const later = meanOver(tr, m.hr, stretchByTime(tr, startSec + 55, startSec + 65));
      if (head !== undefined && later !== undefined) lap.hrDropFirstMinute = Math.round(head - later);
    }
    out.push(lap);
  });
  // One lap that is the whole run says nothing.
  return out.length >= 2 ? out : [];
}

// The reduced line.

export function lineOf(tr: Track, m: Measures): RunLine {
  const n = Math.min(LINE_POINTS, Math.max(2, tr.p.length));
  const step = tr.total / (n - 1);
  const half = Math.max(step / 2, 25);
  const t0 = tr.p[0].t;
  const line: RunLine = { n, distM: [], timeSec: [], paceSecKm: [], hr: [], altitudeM: [] };
  const has = (s: Series) => !!s && s.some(isNum);
  const extra: [keyof RunLine, Series, number][] = [
    ['cadence', m.cadence, 0],
    ['stepLengthM', m.step, 2],
    ['stanceTimeMs', m.stance, 0],
    ['oscillationMm', m.osc, 0],
    ['powerW', m.power, 0],
  ];
  for (const [key, series] of extra) if (has(series)) (line as unknown as Record<string, unknown>)[key] = [];
  for (let j = 0; j < n; j++) {
    const d = j * step;
    const a = Math.max(0, d - half);
    const b = Math.min(tr.total, d + half);
    line.distM.push(round(d, 0));
    line.timeSec.push(round(clockAt(tr, d) - t0, 0));
    const dm = movingAt(tr, b) - movingAt(tr, a);
    line.paceSecKm.push(b - a > 0 && dm > 0 ? round(((dm / (b - a)) * 1000), 0) : null);
    const s = stretchByDistance(tr, a, b);
    const hr = meanOver(tr, m.hr, s);
    line.hr.push(hr === undefined ? null : Math.round(hr));
    const altitude = tr.set.altitudeM ? atDistance(tr, d, (k) => tr.set.altitudeM![tr.p[k].i] ?? Number.NaN) : Number.NaN;
    line.altitudeM.push(Number.isFinite(altitude) ? round(altitude, 1) : null);
    for (const [key, series, decimals] of extra) {
      const arr = (line as unknown as Record<string, (number | null)[] | undefined>)[key];
      if (!arr) continue;
      const v = meanOver(tr, series, s);
      arr.push(v === undefined ? null : round(v, decimals));
    }
  }
  return line;
}
