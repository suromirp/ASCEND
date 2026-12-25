// What the short test gave: reading it from the series, the word and the screen. Text only.
// Limits in shortTestRules.ts. Pure.

import type { SessionLog } from '../../models/training';
import type { StreamSet } from '../../models/activityDetail';
import type { ShortTestSeries } from '../../models/shortTest';
import { SHORT_TEST_RULES as R } from './shortTestRules';
import { distancePoints } from './bestEffort';
import { strapDuring, type NoStrapChoice } from '../body/thresholdEstimate';
import { mondayOfWeek } from '../../utils/dates';
import { isNum } from '../../utils/guards';
import { seriesPace, SHORT_TEST_RUN_ID, shortTestFits, clockPace } from './shortTest';

// The test piece in the series.

interface ShortTestFacts {
  // In the clock of the series.
  startSec: number;
  endSec: number;
  // Seconds per km.
  paceSecKm: number;
  // Mean heart rate of the last 60 seconds; undefined with a gap or without heart rate.
  hrEnd?: number;
  hrGap: boolean;
  noHr: boolean;
  // Drop in the minute after; only when you stood still and both points are there.
  dropBpm?: number;
  stood: boolean;
  // The series runs on for a minute after the test: only then standing still and the drop can be read.
  standRead: boolean;
  stopped: boolean;
  strapSeen: boolean;
}

interface Point {
  t: number;
  d: number;
}

// Distance at time `t`, linear between two points.
function distAt(p: Point[], t: number): number | undefined {
  if (p.length === 0 || t < p[0].t || t > p[p.length - 1].t) return undefined;
  let lo = 0;
  let hi = p.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = p[lo];
  const b = p[hi];
  if (b.t === a.t) return a.d;
  return a.d + ((b.d - a.d) * (t - a.t)) / (b.t - a.t);
}

// Mean of valid heart rate in [from, to]; undefined without a point.
function hrIn(set: StreamSet, from: number, to: number): number | undefined {
  const hr = set.heartRate;
  if (!hr) return undefined;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < set.timeSec.length; i++) {
    const t = set.timeSec[i];
    if (t < from || t > to) continue;
    const v = hr[i];
    if (!isNum(v) || v <= 0) continue;
    sum += v;
    n++;
  }
  return n > 0 ? sum / n : undefined;
}

// Time-weighted heart rate over [from, to), with the gap check, also at start and end.
function hrOver(set: StreamSet, from: number, to: number): { avg?: number; gap: boolean } {
  const hr = set.heartRate;
  if (!hr) return { gap: true };
  let sum = 0;
  let weight = 0;
  let last = from;
  let maxGap = 0;
  for (let i = 0; i < set.timeSec.length; i++) {
    const t = set.timeSec[i];
    if (t < from || t >= to) continue;
    const v = hr[i];
    if (!isNum(v) || v <= 0) continue;
    maxGap = Math.max(maxGap, t - last);
    last = t;
    const next = i + 1 < set.timeSec.length ? Math.min(set.timeSec[i + 1], to) : to;
    const dt = Math.min(Math.max(0, next - t), R.maxHrGapSec);
    sum += v * dt;
    weight += dt;
  }
  maxGap = Math.max(maxGap, to - last);
  return { avg: weight > 0 ? sum / weight : undefined, gap: maxGap > R.maxHrGapSec || weight === 0 };
}

// Standing still in [from, to]: under a few metres in more than 10 seconds.
function stopIn(p: Point[], from: number, to: number): boolean {
  const q = p.filter((x) => x.t >= from && x.t <= to);
  let a = 0;
  for (let i = 1; i < q.length; i++) {
    if (q[i].d - q[a].d >= R.stopMetres) a = i;
    else if (q[i].t - q[a].t > R.maxStopSec) return true;
  }
  return false;
}

/** The fastest 4 minutes beginning between minute 5 and 20; a test only within 8% of the test pace,
 * otherwise an ordinary easy run. */
export function findShortTest(set: StreamSet, targetSecKm: number): ShortTestFacts | undefined {
  if (!(targetSecKm > 0)) return undefined;
  const p = distancePoints(set);
  if (p.length < 2) return undefined;
  let best: { i: number; dist: number } | undefined;
  for (let i = 0; i < p.length; i++) {
    if (p[i].t < R.searchFromSec) continue;
    if (p[i].t > R.searchToSec) break;
    const end = p[i].t + R.testSec;
    if (end > p[p.length - 1].t) break;
    const d = distAt(p, end);
    if (d === undefined) break;
    const dist = d - p[i].d;
    if (!best || dist > best.dist) best = { i, dist };
  }
  if (!best || best.dist <= 0) return undefined;
  const pace = R.testSec / (best.dist / 1000);
  if (Math.abs(pace / targetSecKm - 1) > R.foundTolerance) return undefined;

  const startSec = p[best.i].t;
  const endSec = startSec + R.testSec;
  const noHr = !set.heartRate || !set.heartRate.some((v) => isNum(v) && v > 0);
  const last = hrOver(set, endSec - R.lastSec, endSec);
  const hrEnd = !noHr && !last.gap && last.avg !== undefined ? Math.round(last.avg) : undefined;
  const after = distAt(p, endSec + R.standSec);
  const atEnd = distAt(p, endSec);
  const stood = after !== undefined && atEnd !== undefined && after - atEnd < R.stillMetres;
  let dropBpm: number | undefined;
  if (stood && !noHr) {
    const a = hrIn(set, endSec - R.dropHalfSec, endSec);
    const b = hrIn(set, endSec + R.standSec - 2 * R.dropHalfSec, endSec + R.standSec);
    if (a !== undefined && b !== undefined) dropBpm = Math.round(a - b);
  }
  return {
    startSec, endSec, paceSecKm: pace, ...(hrEnd !== undefined ? { hrEnd } : {}), hrGap: !noHr && last.gap, noHr,
    ...(dropBpm !== undefined ? { dropBpm } : {}), stood, standRead: after !== undefined && atEnd !== undefined, stopped: stopIn(p, startSec, endSec), strapSeen: strapDuring(set, startSec, endSec),
  };
}

// Where the test sat outside minute 5 to 20, only to say why there is no test; never a result or part of
// your own median.
function locateShortTestOutside(set: StreamSet, targetSecKm: number): { startSec: number; paceSecKm: number } | undefined {
  if (!(targetSecKm > 0)) return undefined;
  const p = distancePoints(set);
  if (p.length < 2) return undefined;
  let best: { startSec: number; paceSecKm: number; off: number } | undefined;
  for (const point of p) {
    if (point.t >= R.searchFromSec && point.t <= R.searchToSec) continue;
    const end = point.t + R.testSec;
    if (end > p[p.length - 1].t) break;
    const d = distAt(p, end);
    if (d === undefined) break;
    const dist = d - point.d;
    if (dist <= 0) continue;
    const pace = R.testSec / (dist / 1000);
    const off = Math.abs(pace / targetSecKm - 1);
    if (off > R.foundTolerance) continue;
    if (!best || off < best.off) best = { startSec: point.t, paceSecKm: pace, off };
  }
  return best ? { startSec: best.startSec, paceSecKm: best.paceSecKm } : undefined;
}

// One test.

// Why a test gets no verdict and does not count in your own median.
type ShortTestReason = 'loose' | 'second' | 'noHr' | 'hrGap' | 'start' | 'stopped' | 'pace' | 'noStrap';
type ShortTestStrap = 'seen' | 'said' | 'wrist';
type DayPart = 'morning' | 'later';

export interface ShortTestResult {
  logId: string;
  date: string;
  /** completedAt, to pick one a day. */
  at: string;
  dayPart: DayPart;
  facts: ShortTestFacts;
  /** Only when you chose it. */
  rpe?: number;
  valid: boolean;
  reason?: ShortTestReason;
  strap?: ShortTestStrap;
}

interface ShortTestContext {
  paceSecKm: number;
  noStrap?: NoStrapChoice;
  // You said "Ik had hem wel om" for this log.
  strapSaid?: boolean;
}

// Morning or later, by 12 o'clock.
function dayPartOf(log: SessionLog): DayPart {
  const end = new Date(log.completedAt).getTime();
  if (!Number.isFinite(end)) return 'later';
  return new Date(end - (log.durationMinutes || 0) * 60_000).getHours() < 12 ? 'morning' : 'later';
}

/** Undefined when the series holds no short test. */
export function shortTestOf(log: SessionLog, set: StreamSet | undefined, ctx: ShortTestContext): ShortTestResult | undefined {
  if (!set || log.trim) return undefined;
  const facts = findShortTest(set, ctx.paceSecKm);
  if (!facts) return undefined;
  const base = {
    logId: log.id, date: log.completedDate, at: log.completedAt, dayPart: dayPartOf(log), facts,
    ...(isNum(log.rpe) && !log.rpeAssumed ? { rpe: log.rpe } : {}),
  };
  const reject = (reason: ShortTestReason): ShortTestResult => ({ ...base, valid: false, reason });
  if (facts.noHr) return reject('noHr');
  if (facts.hrGap || facts.hrEnd === undefined) return reject('hrGap');
  if (facts.startSec < R.validFromSec || facts.startSec > R.validToSec) return reject('start');
  if (facts.stopped) return reject('stopped');
  if (Math.abs(facts.paceSecKm / ctx.paceSecKm - 1) > R.paceTolerance) return reject('pace');
  let strap: ShortTestStrap;
  if (facts.strapSeen) strap = 'seen';
  else if (ctx.strapSaid) strap = 'said';
  else if (ctx.noStrap === 'margin') strap = 'wrist';
  else return reject('noStrap');
  return { ...base, valid: true, strap };
}

// Your own median and the verdict.

interface ShortTestBaseline {
  hr: number;
  // Median of your effort on those tests; undefined when none.
  rpe?: number;
  count: number;
}

const median = (v: number[]): number => {
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const order = (a: ShortTestResult, b: ShortTestResult) => a.date.localeCompare(b.date) || (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0) || a.logId.localeCompare(b.logId);

// Valid tests before `current`, oldest first: one a day, same part of day.
function earlierValid(results: readonly ShortTestResult[], current: ShortTestResult): ShortTestResult[] {
  const days = new Set<string>();
  return [...results]
    .sort(order)
    .filter((r) => {
      if (!r.valid || r.dayPart !== current.dayPart || order(r, current) >= 0 || r.date === current.date || days.has(r.date)) return false;
      days.add(r.date);
      return true;
    });
}

/** Median of your last four to six valid tests before this one in the same part of day; under four, none. */
export function shortTestBaseline(results: readonly ShortTestResult[], current: ShortTestResult): ShortTestBaseline | undefined {
  const last = earlierValid(results, current).slice(-R.baselineMax);
  if (last.length < R.baselineMin) return undefined;
  const rpes = last.map((r) => r.rpe).filter(isNum);
  return { hr: median(last.map((r) => r.facts.hrEnd!)), ...(rpes.length ? { rpe: median(rpes) } : {}), count: last.length };
}

type ShortTestWord = 'Normaal' | 'Beter' | 'Let op';

interface ShortTestVerdict {
  word?: ShortTestWord;
  line: string;
}

const beats = (n: number) => (n === 1 ? '1 slag' : `${n} slagen`);

/** Heart rate lower and not heavier is fitter, lower and heavier is tired, higher first the conditions, within
 * your spread nothing. Without effort only the facts. */
export function shortTestVerdict(current: ShortTestResult, baseline: ShortTestBaseline | undefined, earlier = 0): ShortTestVerdict {
  if (!baseline) {
    const left = Math.max(1, R.baselineMin - earlier);
    return { line: left === 1 ? 'Nog 1 test tot een eerste oordeel.' : `Nog ${left} tests tot een eerste oordeel.` };
  }
  const diff = Math.round(current.facts.hrEnd! - baseline.hr);
  const notable = current.strap === 'wrist' ? R.wristNotableBpm : R.notableBpm;
  if (Math.abs(diff) < notable) return { word: 'Normaal', line: 'Je hartslag lag binnen je gewone spreiding.' };
  if (current.rpe === undefined || baseline.rpe === undefined) return { line: 'Vul je zwaarte in bij deze loop voor een oordeel.' };
  const harder = current.rpe - baseline.rpe >= R.harderRpe;
  if (diff < 0) {
    return harder
      ? { word: 'Let op', line: `Je hartslag lag ${beats(-diff)} onder je gewone, maar het voelde zwaarder. Dat past bij vermoeidheid, niet bij fitter worden.` }
      : { word: 'Beter', line: `Je hartslag lag ${beats(-diff)} onder je gewone en het voelde niet zwaarder. Dat past bij fitter worden.` };
  }
  return { word: 'Let op', line: `Je hartslag lag ${beats(diff)} boven je gewone. Denk eerst aan warmte, slaap of een beginnende verkoudheid.` };
}

// What the log sheet shows.

/** Per week (day of the log) the earliest valid test on a log linked to a planned training; a loose run
 * ('loose') or a later one ('second') does not count, an invalid test displaces nothing. Not
 * shortTestSessionIds: what counts afterwards must not move with later logs. */
export function countedShortTests(found: readonly ShortTestResult[], logs: readonly Pick<SessionLog, 'id' | 'plannedSessionId'>[]): ShortTestResult[] {
  const linked = new Set(logs.filter((l) => !!l.plannedSessionId).map((l) => l.id));
  const firstOfWeek = new Map<string, string>();
  for (const r of [...found].sort(order)) {
    const week = mondayOfWeek(r.date);
    if (r.valid && linked.has(r.logId) && !firstOfWeek.has(week)) firstOfWeek.set(week, r.logId);
  }
  const out = (r: ShortTestResult, reason: ShortTestReason): ShortTestResult => {
    const { strap: _strap, ...rest } = r;
    void _strap;
    return { ...rest, valid: false, reason };
  };
  return found.map((r) => (!linked.has(r.logId) ? out(r, 'loose') : r.valid && firstOfWeek.get(mondayOfWeek(r.date)) !== r.logId ? out(r, 'second') : r));
}

/** Easy runs from the first day of the series, not cut, linked, plus the one you look at (`upTo`). */
export function shortTestLogIds(logs: readonly SessionLog[], series: ShortTestSeries | undefined, upTo?: string): string[] {
  if (seriesPace(series) === undefined) return [];
  const runs = logs
    .filter((l) => l.templateId === SHORT_TEST_RUN_ID && !l.trim && l.completedDate >= series!.date && (!!l.plannedSessionId || l.id === upTo))
    // Same order as `order`: day, clock, id.
    .sort((a, b) => a.completedDate.localeCompare(b.completedDate) || (Date.parse(a.completedAt) || 0) - (Date.parse(b.completedAt) || 0) || a.id.localeCompare(b.id));
  const end = upTo ? runs.findIndex((l) => l.id === upTo) : runs.length - 1;
  if (end < 0) return [];
  // Enough for six valid tests before, with room for runs without a test.
  return runs.slice(Math.max(0, end - 3 * R.baselineMax), end + 1).map((l) => l.id);
}

const REASON_LINE: Record<ShortTestReason, string> = {
  // Linking is not possible on the log sheet; it goes through "Hoort die bij elkaar?" on Vandaag.
  loose: 'Deze loop stond niet in je week, dus hij telt niet mee. Vraagt Vandaag of hij bij een geplande loop hoort, zeg dan Akkoord.',
  second: 'Deze week telde al een korte test. Je ziet de feiten, zonder oordeel.',
  noHr: 'Deze loop heeft geen hartslag, dus er is geen oordeel.',
  hrGap: 'In je hartslag zit een gat in de laatste minuut van je test, dus er is geen oordeel.',
  start: 'Je test begon niet tussen minuut 8 en 15. Dan is hij niet te vergelijken, dus er is geen oordeel.',
  stopped: 'Je stond stil tijdens je test, dus er is geen oordeel.',
  pace: 'Je tempo lag meer dan 2 procent naast je testtempo. Dan is hij niet te vergelijken, dus er is geen oordeel.',
  noStrap: 'Bij deze test zag ASCEND geen borstband. Je ziet de feiten, zonder oordeel.',
};

export interface ShortTestView {
  facts: string[];
  word?: ShortTestWord;
  /** "Test 2 van 5" while there is no verdict (valid tests only). */
  count?: string;
  line: string;
  /** One sentence for the row after a run: the word or the count, then the line. */
  headline: string;
  /** The text button "Ik had hem wel om". */
  askStrap: boolean;
}

interface ShortTestViewInput {
  logId: string;
  logs: readonly SessionLog[];
  streams: ReadonlyMap<string, StreamSet>;
  series: ShortTestSeries | undefined;
  noStrap?: NoStrapChoice;
  strapWorn?: readonly string[];
  // Setting "Korte test". Off: a run without a test says nothing.
  on?: boolean;
}

/** The one read for the log sheet (shortTestView) and the link proposal (linkShortTest.ts); not yet counted
 * per week. */
export function shortTestsFound(
  logs: readonly SessionLog[],
  ids: readonly string[],
  streams: ReadonlyMap<string, StreamSet>,
  ctx: { paceSecKm: number; noStrap?: NoStrapChoice; strapWorn?: readonly string[] },
): ShortTestResult[] {
  const wanted = new Set(ids);
  const found: ShortTestResult[] = [];
  for (const log of logs) {
    if (!wanted.has(log.id)) continue;
    const r = shortTestOf(log, streams.get(log.id), { paceSecKm: ctx.paceSecKm, noStrap: ctx.noStrap, strapSaid: ctx.strapWorn?.includes(log.id) });
    if (r) found.push(r);
  }
  return found;
}

const headlineOf = (lead: string | undefined, line: string) => (lead ? `${lead}. ${line}` : line);

// The planned easy run of the series that should have had the test: long enough, first of its week.
function expectedTest(logs: readonly SessionLog[], logId: string, series: ShortTestSeries): SessionLog | undefined {
  const log = logs.find((l) => l.id === logId);
  if (!log || log.templateId !== SHORT_TEST_RUN_ID || log.trim || !log.plannedSessionId || log.completedDate < series.date) return undefined;
  if (!shortTestFits(log.durationMinutes)) return undefined;
  const week = mondayOfWeek(log.completedDate);
  const firstOfWeek = logs
    .filter((l) => l.templateId === SHORT_TEST_RUN_ID && !l.trim && !!l.plannedSessionId && l.completedDate >= series.date && mondayOfWeek(l.completedDate) === week)
    .sort((a, b) => a.completedDate.localeCompare(b.completedDate) || (Date.parse(a.completedAt) || 0) - (Date.parse(b.completedAt) || 0) || a.id.localeCompare(b.id))[0];
  return firstOfWeek?.id === log.id ? log : undefined;
}

// Say why, never stay silent.
function missingView(input: ShortTestViewInput, pace: number, series: ShortTestSeries): ShortTestView | undefined {
  if (input.on === false || !expectedTest(input.logs, input.logId, series)) return undefined;
  const set = input.streams.get(input.logId);
  if (!set) return undefined;
  const outside = locateShortTestOutside(set, pace);
  let line = 'Geen teststuk gevonden.';
  if (outside) {
    const minute = Math.floor(outside.startSec / 60) + 1;
    line = outside.startSec < R.searchFromSec
      ? `Je test begon in minuut ${minute}. Loop eerst ${R.warmupSec / 60} minuten in.`
      : `Je test begon pas in minuut ${minute}. Begin hem tussen minuut ${R.validFromSec / 60} en ${R.validToSec / 60}.`;
  }
  return { facts: [], line, headline: line, askStrap: false };
}

/** What the log sheet of an easy run says about the short test; a run that did not need one says nothing. */
export function shortTestView(input: ShortTestViewInput): ShortTestView | undefined {
  const pace = seriesPace(input.series);
  if (pace === undefined) return undefined;
  const found = shortTestsFound(input.logs, shortTestLogIds(input.logs, input.series, input.logId), input.streams, { paceSecKm: pace, noStrap: input.noStrap, strapWorn: input.strapWorn });
  // One a week, only logs linked to a planned training.
  const results = countedShortTests(found, input.logs);
  const current = results.find((r) => r.logId === input.logId);
  if (!current) return missingView(input, pace, input.series!);
  const f = current.facts;
  const facts = [
    `Je liep ${clockPace(f.paceSecKm)} per km; je testtempo is ${clockPace(pace)}.`,
    ...(f.hrEnd !== undefined ? [`Je hartslag in de laatste minuut: ${f.hrEnd}.`] : []),
    f.dropBpm !== undefined ? `Na een minuut stilstaan ${beats(f.dropBpm)} lager.` : f.stood || !f.standRead ? 'De daling na de test is niet te lezen.' : 'Je stond niet stil na de test, dus er is geen daling.',
  ];
  if (!current.valid) {
    const line = REASON_LINE[current.reason!];
    return { facts, line, headline: line, askStrap: current.reason === 'noStrap' };
  }
  // The difference with your previous test, as a fact.
  const earlier = earlierValid(results, current);
  const previous = earlier[earlier.length - 1];
  if (previous && previous.facts.hrEnd !== undefined && f.hrEnd !== undefined) {
    const diff = Math.round(f.hrEnd - previous.facts.hrEnd);
    facts.push(diff === 0 ? 'Je hartslag was gelijk aan je vorige test.' : `Je hartslag was ${beats(Math.abs(diff))} ${diff < 0 ? 'lager' : 'hoger'} dan je vorige test.`);
  }
  const baseline = shortTestBaseline(results, current);
  const verdict = shortTestVerdict(current, baseline, earlier.length);
  const count = baseline ? undefined : `Test ${earlier.length + 1} van ${R.baselineMin + 1}`;
  return { facts, ...(verdict.word ? { word: verdict.word } : {}), ...(count ? { count } : {}), line: verdict.line, headline: headlineOf(verdict.word ?? count, verdict.line), askStrap: false };
}
