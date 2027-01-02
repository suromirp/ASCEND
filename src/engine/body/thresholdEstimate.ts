// The threshold heart rate from test runs. Per test: the average heart rate over the last 20 minutes of the test part
// times the factor, only for an effort of 24 to 40 minutes without a gap in the heart rate. A test without a chest strap
// only counts when the user says it was worn, or chose "Telt met ruime marge". Together: the median of the last three
// valid estimates within 12 months. A race flat out joins them (raceEffort.ts). Nothing is stored; it is derived from the
// logs each time.

import type { SessionLog } from '../../models/training';
import type { StreamSet } from '../../models/activityDetail';
import type { TestResult } from '../running/racePrediction';
import { isStaleRunDetail, isUsableRunDetail } from '../running/detail/buildRunDetail';
import { distancePoints, testTotals } from '../running/bestEffort';
import { heartbeatsCover } from '../history/activityDetail';
import { isNum } from '../../utils/guards';

export const THRESHOLD_RULES = {
  // The effort the factor holds for, in seconds (24:00 up to and including 40:00).
  minEffortSec: 24 * 60,
  maxEffortSec: 40 * 60,
  // A longer race still lies near the threshold up to here; beyond it only says "at least".
  maxRaceSec: 70 * 60,
  // The window at the end of the test part. In a race over `maxEffortSec` it starts at this second, which leaves out the
  // rushed start, most of the drift and the final sprint.
  windowSec: 20 * 60,
  raceWindowFromSec: 20 * 60,
  // This many kilometres with a heart rate (of 2 to 5) are needed without a stream.
  minKms: 3,
  // A longer stop in the window and the test does not count: the clock went on while the heart rate dropped.
  maxStopSec: 30,
  // Fewer metres forward than this in a stretch of time is standing still.
  stopMetres: 3,
  // Slack when looking for start and end: startM and endM are rounded to whole metres.
  edgeSlackM: 1,
  // A longer gap in the heart rate, or a smaller share covered, and the test does not count.
  maxHrGapSec: 30,
  minHrCover: 0.9,
  // The ground contact balance covers at least this share of the test part: the strap was there.
  strapCover: 0.9,
  // The margin in the proposal, with a strap and at the wrist.
  margin: 5,
  raceMargin: 6,
  wideMargin: 10,
  // At the wrist two tests must lie within this many beats of each other.
  wristAgree: 5,
  // Together: at most this many tests, from this many months.
  take: 3,
  monthsBack: 12,
  // Ask "Had je hem om?" only when the strap was there on at least this many of the last runs.
  strapExpectedOf: 10,
  strapExpectedMin: 6,
} as const;

export type LthrFactorChoice = 'careful' | 'friel';
export type NoStrapChoice = 'skip' | 'margin';

export const LTHR_FACTOR: Record<LthrFactorChoice, number> = { careful: 0.98, friel: 1 };

export const resolveLthrFactor = (v: unknown): LthrFactorChoice => (v === 'friel' ? 'friel' : 'careful');
export const resolveNoStrapTest = (v: unknown): NoStrapChoice => (v === 'margin' ? 'margin' : 'skip');

// The stream (last 20 minutes) or the kilometres (2 to 5).
type EffortWindow = 'stream' | 'km';
// Seen in the data, said by the user, or not there (at the wrist, with a wide margin).
type StrapBasis = 'seen' | 'said' | 'wrist';
/** Why a test does not count for the threshold. The first three are silent: there is nothing to measure. */
export type NotForThreshold = 'noData' | 'stale' | 'noHr' | 'short' | 'long' | 'hrGap' | 'stopped' | 'noStrap' | 'strapLost';

export interface EffortEstimate {
  ok: true;
  logId: string;
  date: string;
  lthr: number;
  low: number;
  high: number;
  minutes: number;
  window: EffortWindow;
  strap: StrapBasis;
}

export interface EffortRejected {
  ok: false;
  logId: string;
  date: string;
  reason: NotForThreshold;
  minutes: number;
}

export interface EffortContext {
  // The stream of this test, only when it matches the totals of the log.
  streams?: StreamSet;
  factor?: LthrFactorChoice;
  noStrap?: NoStrapChoice;
  // The user said "Ik had hem wel om" for this test.
  strapSaid?: boolean;
  // A race: the whole run counts instead of the fastest 5 km, and it may last longer.
  race?: boolean;
}

const round = (n: number) => Math.round(n);

// Whole seconds, as the test counts them.
const effortSec = (t: Pick<TestResult, 'minutes'>) => Math.round(t.minutes * 60);

interface StretchHr {
  avg?: number;
  gap: boolean;
}

// The time-weighted average heart rate in [from, to), with the check on gaps.
function windowHr(set: StreamSet, from: number, to: number): StretchHr {
  const t = set.timeSec;
  const hr = set.heartRate;
  if (!hr) return { gap: true };
  let sum = 0;
  let weight = 0;
  let lastValid = from;
  let maxGap = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] < from || t[i] >= to) continue;
    const v = hr[i];
    if (!isNum(v) || v <= 0) continue;
    maxGap = Math.max(maxGap, t[i] - lastValid);
    lastValid = t[i];
    const next = i + 1 < t.length ? Math.min(t[i + 1], to) : to;
    const dt = Math.min(Math.max(0, next - t[i]), THRESHOLD_RULES.maxHrGapSec);
    sum += v * dt;
    weight += dt;
  }
  maxGap = Math.max(maxGap, to - lastValid);
  const gap = maxGap > THRESHOLD_RULES.maxHrGapSec || weight < (to - from) * THRESHOLD_RULES.minHrCover;
  return { avg: weight > 0 ? sum / weight : undefined, gap };
}

/**
 * Whether a strap measured [from, to): never when the list of sensors knows only the wrist, and then by the heartbeats or the
 * balance. A strap of the list counts without them, but not when its balance falls away in this piece: then it came loose.
 */
export function strapDuring(set: StreamSet, from: number, to: number): boolean {
  if (set.heartSensor === 'wrist') return false;
  if (heartbeatsCover(set)) return true;
  const bal = set.stanceBalanceLeftPct;
  if (!bal) return set.heartSensor === 'strap';
  let n = 0;
  let seen = 0;
  for (let i = 0; i < set.timeSec.length; i++) {
    if (set.timeSec[i] < from || set.timeSec[i] >= to) continue;
    n++;
    if (isNum(bal[i])) seen++;
  }
  return n > 0 && seen / n >= THRESHOLD_RULES.strapCover;
}

/** The mark on the log is there from a tenth of the run; to change a number the strap must cover the run itself. */
export const strapThroughout = (set: StreamSet | undefined): boolean => !!set && strapDuring(set, 0, Infinity);

// The test part in the clock of the stream. `bestFive.startSec` is clock time but `bestFive.sec` leaves standing
// still out, so the two are never added up. Start and end are read from the stream by distance, with a metre of
// slack: a recording that stops at the finish would otherwise never reach an endM that was rounded up. Without a
// fastest 5 km it is the whole stream. Undefined when the stream does not fit the fastest 5 km.
function stretchOf(log: SessionLog, set: StreamSet): [number, number] | undefined {
  const t = set.timeSec;
  if (t.length < 2) return undefined;
  const rd = log.runDetail;
  if (!isUsableRunDetail(rd) || !rd.bestFive) return [t[0], t[t.length - 1]];
  const p = distancePoints(set);
  const slack = THRESHOLD_RULES.edgeSlackM;
  const from = p.find((q) => q.d >= rd.bestFive!.startM - slack);
  const to = p.find((q) => q.d >= rd.bestFive!.endM - slack);
  if (!from || !to || to.t <= from.t) return undefined;
  return [from.t, to.t];
}

// Standing still: less than a few metres forward in more than the allowed time.
function stoodStill(set: StreamSet, from: number, to: number): boolean {
  const p = distancePoints(set).filter((q) => q.t >= from && q.t <= to);
  let a = 0;
  for (let i = 1; i < p.length; i++) {
    if (p[i].d - p[a].d >= THRESHOLD_RULES.stopMetres) a = i;
    else if (p[i].t - p[a].t > THRESHOLD_RULES.maxStopSec) return true;
  }
  return false;
}

// Kilometres 2 to 5 of the fastest 5 km, weighted by time: the estimate without a stream.
function kmHr(log: SessionLog): number | undefined {
  const rd = log.runDetail;
  if (!isUsableRunDetail(rd) || !rd.bestFive) return undefined;
  const kms = [...rd.bestFive.kms].sort((a, b) => a.startM - b.startM).slice(1).filter((k) => typeof k.hrAvg === 'number' && k.hrAvg > 0 && k.sec > 0);
  if (kms.length < THRESHOLD_RULES.minKms) return undefined;
  const sec = kms.reduce((n, k) => n + k.sec, 0);
  return kms.reduce((n, k) => n + k.hrAvg! * k.sec, 0) / sec;
}

/**
 * The estimate from one test, or why it does not count for the threshold. For the paces it still counts: those are
 * two separate questions.
 */
export function lthrFromEffort(log: SessionLog, test: TestResult, ctx: EffortContext = {}): EffortEstimate | EffortRejected {
  const base = { logId: log.id, date: test.date, minutes: test.minutes };
  const reject = (reason: NotForThreshold): EffortRejected => ({ ok: false, ...base, reason });
  if (log.trim) return reject('noData');
  const rd = log.runDetail;
  const { km, minutes } = testTotals(log);
  const rdStale = isUsableRunDetail(rd) && isStaleRunDetail(rd, km, minutes);
  if (rdStale) return reject('stale');

  const sec = effortSec(test);
  if (sec < THRESHOLD_RULES.minEffortSec) return reject('short');
  if (sec > (ctx.race ? THRESHOLD_RULES.maxRaceSec : THRESHOLD_RULES.maxEffortSec)) return reject('long');

  let avg: number | undefined;
  let window: EffortWindow;
  let seen: boolean;
  let lost = false;
  const set = ctx.streams;
  if (set) {
    // A stream that is there is used or rejects the test; it never falls back on the kilometres.
    const stretch: [number, number] | undefined = ctx.race && set.timeSec.length > 1 ? [set.timeSec[0], set.timeSec[set.timeSec.length - 1]] : stretchOf(log, set);
    if (!stretch) return reject('noData');
    if (!set.heartRate) return reject('noHr');
    const [from, to] = stretch;
    const long = sec > THRESHOLD_RULES.maxEffortSec;
    const start = long ? from + THRESHOLD_RULES.raceWindowFromSec : Math.max(from, to - THRESHOLD_RULES.windowSec);
    const end = long ? start + THRESHOLD_RULES.windowSec : to;
    if (stoodStill(set, start, end)) return reject('stopped');
    const hr = windowHr(set, start, end);
    if (hr.gap) return reject('hrGap');
    avg = hr.avg;
    window = 'stream';
    seen = strapDuring(set, from, to);
    lost = !seen && log.detail?.quality.chestStrapSeen === true;
  } else {
    // The fastest 5 km of a race says nothing about its window.
    if (ctx.race) return reject('noData');
    avg = kmHr(log);
    window = 'km';
    seen = log.detail?.quality.chestStrapSeen === true;
  }
  if (avg === undefined) return reject('noHr');

  let strap: StrapBasis;
  if (seen) strap = 'seen';
  else if (ctx.strapSaid) strap = 'said';
  else if (ctx.noStrap === 'margin') strap = 'wrist';
  else return reject(lost ? 'strapLost' : 'noStrap');

  const lthr = round(avg * LTHR_FACTOR[ctx.factor ?? 'careful']);
  const m = strap === 'wrist' ? THRESHOLD_RULES.wideMargin : sec > THRESHOLD_RULES.maxEffortSec ? THRESHOLD_RULES.raceMargin : THRESHOLD_RULES.margin;
  return { ok: true, ...base, lthr, low: lthr - m, high: lthr + m, window, strap };
}

export interface CombinedLthr {
  lthr: number;
  low: number;
  high: number;
  // The estimates it rests on, oldest first.
  used: EffortEstimate[];
}

/** Exactly `months` months earlier, or the last day of that month when it is shorter. */
export function monthsBefore(today: string, months: number): string {
  const [y, m, d] = today.slice(0, 10).split('-').map(Number);
  const total = y * 12 + (m - 1) - months;
  const yy = Math.floor(total / 12);
  const mm = (total % 12) + 1;
  const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  return `${yy}-${String(mm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

const median = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : round((s[mid - 1] + s[mid]) / 2);
};

/**
 * The median of the last three valid estimates within 12 months. Undefined without a valid one. The order they come
 * in does not matter: they are sorted by date and log.
 */
export function combinedLthr(estimates: EffortEstimate[], today: string): CombinedLthr | undefined {
  const from = monthsBefore(today, THRESHOLD_RULES.monthsBack);
  const last = estimates
    .filter((e) => e.date >= from && e.date <= today.slice(0, 10))
    .sort((a, b) => a.date.localeCompare(b.date) || a.logId.localeCompare(b.logId))
    .slice(-THRESHOLD_RULES.take);
  // A test at the wrist only counts when another of those three lies within `wristAgree` beats.
  const used = last.filter((e) => e.strap !== 'wrist' || last.some((o) => o !== e && Math.abs(o.lthr - e.lthr) <= THRESHOLD_RULES.wristAgree));
  if (used.length === 0) return undefined;
  const wrist = used.some((e) => e.strap === 'wrist');
  const lthr = median(used.map((e) => e.lthr));
  const m = wrist ? THRESHOLD_RULES.wideMargin : used.length === 1 ? used[0].high - used[0].lthr : THRESHOLD_RULES.margin;
  return { lthr, low: lthr - m, high: lthr + m, used };
}

/**
 * Whether the strap was seen on most of the last runs, because only then the question "Had je hem om?" makes sense.
 * Counts only runs with a profile of the stream, and not the test itself.
 */
export function strapExpected(logs: SessionLog[], exceptLogId?: string): boolean {
  const runs = logs
    .filter((l) => l.id !== exceptLogId && !!l.cardioData && !!l.detail)
    .sort((a, b) => (b.completedAt ?? b.completedDate).localeCompare(a.completedAt ?? a.completedDate))
    .slice(0, THRESHOLD_RULES.strapExpectedOf);
  const seen = runs.filter((l) => l.detail?.quality.chestStrapSeen === true).length;
  // With fewer runs than that: the majority, with at least three.
  const need = runs.length >= THRESHOLD_RULES.strapExpectedOf ? THRESHOLD_RULES.strapExpectedMin : Math.max(3, Math.floor(runs.length / 2) + 1);
  return seen >= need;
}

const minutesText = (minutes: number, reason: 'short' | 'long') => {
  const whole = Math.floor(minutes + 1e-9);
  const exact = Math.abs(minutes - whole) < 1 / 120;
  return reason === 'long' && !exact ? `ruim ${whole}` : `${whole}`;
};

/** The sentence below a test that does not count for the threshold. Undefined when there is nothing to say. */
export function notForThresholdLine(r: EffortRejected, current: number | undefined): string | undefined {
  const stays = current !== undefined ? `Je drempel blijft ${current}.` : 'Je drempel verandert niet.';
  switch (r.reason) {
    case 'short':
      return `Je test duurde ${minutesText(r.minutes, 'short')} minuten. Goed voor je tempo's, te kort voor je drempel.`;
    case 'long':
      return `Je test duurde ${minutesText(r.minutes, 'long')} minuten. Goed voor je tempo's, te lang voor je drempel.`;
    case 'noStrap':
      return `Bij deze test zag ASCEND geen borstband. Je tempo's tellen. ${stays}`;
    case 'strapLost':
      return `Je borstband viel weg tijdens je test. Je tempo's tellen. ${stays}`;
    case 'hrGap':
      return `In je hartslag zit een gat tijdens je test. Je tempo's tellen. ${stays}`;
    case 'stopped':
      return `Je stond tijdens je test langer dan 30 seconden stil. Je tempo's tellen. ${stays}`;
    default:
      return undefined;
  }
}
