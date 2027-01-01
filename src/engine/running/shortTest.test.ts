(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { StreamSet } from '../../models/activityDetail';
import type { RacePaces } from './racePaces';
import {
  findShortTest,
  shortTestBaseline,
  shortTestLogIds,
  shortTestOf,
  shortTestVerdict,
  shortTestView,
  type ShortTestResult,
} from './shortTestOutcome';
import {
  seriesPaceOf,
  shortTestBrief,
  shortTestFits,
  shortTestOffer,
  shortTestBriefing,
  shortTestSessionIds,
  shortTestWay,
  nextShortTestRun,
  watchShortTest,
} from './shortTest';

// Made up easy runs of 40 minutes, one point a second: easy at 6:30 per km, at `start` 4 minutes at
// `testPace`, a minute standing (or running on), then easy. Heart rate 140, rising to `hrEnd` in the last
// minute of the test, dropping by `drop` while standing.
const PACE = 320;
interface RunOpts {
  start?: number;
  testPace?: number;
  hrEnd?: number;
  drop?: number;
  stand?: boolean;
  strap?: boolean;
  noTest?: boolean;
  gapAt?: [number, number];
  stopAt?: number;
  stopFor?: number;
  easy?: number;
  // Four minutes at 4:40 from here.
  fastFrom?: number;
  step?: number;
}

function run(o: RunOpts = {}): StreamSet {
  const start = o.start ?? 600;
  const testPace = o.testPace ?? PACE;
  const hrEnd = o.hrEnd ?? 165;
  const drop = o.drop ?? 30;
  const standing = o.stand ?? true;
  const step = o.step ?? 1;
  const end = start + 240;
  const timeSec: number[] = [];
  for (let t = 0; t <= 2400; t += step) timeSec.push(t);
  const speed = (t: number): number => {
    if (o.fastFrom !== undefined && t >= o.fastFrom && t < o.fastFrom + 240) return 1000 / 280;
    if (o.noTest) return 1000 / (o.easy ?? 390);
    if (o.stopAt !== undefined && t >= o.stopAt && t < o.stopAt + (o.stopFor ?? 12)) return 0;
    if (t >= start && t < end) return 1000 / testPace;
    if (standing && t >= end && t < end + 60) return 0;
    return 1000 / 390;
  };
  let d = 0;
  const distanceM = timeSec.map((t, i) => {
    if (i > 0) for (let s = timeSec[i - 1]; s < t; s++) d += speed(s);
    return d;
  });
  const heartRate = timeSec.map((t) => {
    if (o.gapAt && t >= o.gapAt[0] && t < o.gapAt[1]) return null;
    if (o.noTest || t < start) return 140;
    if (t < end - 60) return 150 + ((t - start) / 180) * (hrEnd - 150);
    if (t < end) return hrEnd;
    if (t < end + 60) return hrEnd - (drop * (t - end)) / 60;
    return 140;
  });
  return { timeSec, distanceM, heartRate, stanceBalanceLeftPct: timeSec.map(() => (o.strap === false ? null : 50)) };
}

// The watch on pause at second `at` of running for `sec`: the clock runs on without readings, then goes on where you stood.
function paused(set: StreamSet, pauses: [at: number, sec: number][]): StreamSet {
  const from: number[] = [];
  const timeSec: number[] = [];
  let late = 0;
  set.timeSec.forEach((t, i) => {
    from.push(i);
    timeSec.push(t + late);
    const pause = pauses.find(([at]) => at === t);
    if (!pause) return;
    late += pause[1];
    from.push(i);
    timeSec.push(t + late);
  });
  const pick = <T,>(v: readonly T[] | undefined) => (v ? from.map((i) => v[i]) : undefined);
  return { ...set, timeSec, distanceM: pick(set.distanceM), heartRate: pick(set.heartRate), stanceBalanceLeftPct: pick(set.stanceBalanceLeftPct) } as StreamSet;
}

function log(id: string, date: string, extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id, templateId: 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T08:45:00`, variant: 'full', durationMinutes: 40,
    cardioData: { distanceKm: 6, durationMinutes: 40 }, rpe: 4, ...extra,
  } as unknown as SessionLog;
}

const paces = (fast: number, slow: number): RacePaces => ({ threshold: { fast, slow } } as unknown as RacePaces);

describe('the test piece in the series', () => {
  it('finds 4 minutes at test pace, the heart rate of the last minute and the drop', () => {
    const f = findShortTest(run(), PACE)!;
    expect(f.startSec).toBe(600);
    expect(f.endSec).toBe(840);
    expect(f.paceSecKm).toBeCloseTo(320, 0);
    expect(f.hrEnd).toBe(165);
    expect(f.stood).toBe(true);
    expect(f.dropBpm).toBeGreaterThanOrEqual(26);
    expect(f.dropBpm).toBeLessThanOrEqual(31);
    expect(f.strapSeen).toBe(true);
    expect(f.stopped).toBe(false);
  });

  it('an ordinary easy run has no test', () => {
    expect(findShortTest(run({ noTest: true }), PACE)).toBeUndefined();
  });

  it('not stood still: no drop, but the rest', () => {
    const f = findShortTest(run({ stand: false }), PACE)!;
    expect(f.stood).toBe(false);
    expect(f.dropBpm).toBeUndefined();
    expect(f.hrEnd).toBe(165);
  });

  it('a series that stops within the minute after the test: the drop cannot be read', () => {
    const set = run();
    const n = set.timeSec.findIndex((t) => t > 870);
    const cut = { timeSec: set.timeSec.slice(0, n), distanceM: set.distanceM!.slice(0, n), heartRate: set.heartRate!.slice(0, n), stanceBalanceLeftPct: set.stanceBalanceLeftPct!.slice(0, n) };
    const f = findShortTest(cut, PACE)!;
    expect([f.standRead, f.stood, f.dropBpm]).toEqual([false, false, undefined]);
    const v = shortTestView({ logId: 'c', logs: [log('c', '2026-11-02', { plannedSessionId: 'pc' })], streams: new Map([['c', cut]]), series: { answer: 'accepted', date: '2026-10-01', paceSecKm: PACE } })!;
    expect(v.facts[2]).toBe('De daling na de test is niet te lezen.');
  });

  it('recording on Smart, a point every few seconds, works too', () => {
    const f = findShortTest(run({ step: 4 }), PACE)!;
    expect(f.hrEnd).toBeGreaterThanOrEqual(164);
    expect(f.hrEnd).toBeLessThanOrEqual(165);
    expect(f.dropBpm).toBeDefined();
  });

  it('a gap in the heart rate in the last minute', () => {
    const f = findShortTest(run({ gapAt: [790, 820] }), PACE)!;
    expect(f.hrGap).toBe(true);
    expect(f.hrEnd).toBeUndefined();
  });
});

describe('one test: valid or not', () => {
  const ctx = { paceSecKm: PACE };
  it('valid with a strap', () => {
    const r = shortTestOf(log('a', '2026-11-02'), run(), ctx)!;
    expect([r.valid, r.strap, r.dayPart, r.rpe]).toEqual([true, 'seen', 'morning', 4]);
  });

  it('3 percent too fast does not count', () => {
    expect(shortTestOf(log('a', '2026-11-02'), run({ testPace: PACE * 0.97 }), ctx)!.reason).toBe('pace');
  });

  it('started too late does not count', () => {
    expect(shortTestOf(log('a', '2026-11-02'), run({ start: 17 * 60 }), ctx)!.reason).toBe('start');
  });

  it('a stop in the test piece does not count', () => {
    expect(shortTestOf(log('a', '2026-11-02'), run({ stopAt: 700 }), ctx)?.reason).toBe('stopped');
  });

  it('without a strap: facts without a verdict, unless you said you wore it or chose Telt met ruime marge', () => {
    const set = run({ strap: false });
    expect(shortTestOf(log('a', '2026-11-02'), set, ctx)!.reason).toBe('noStrap');
    expect(shortTestOf(log('a', '2026-11-02'), set, { ...ctx, strapSaid: true })!.strap).toBe('said');
    expect(shortTestOf(log('a', '2026-11-02'), set, { ...ctx, noStrap: 'margin' })!.strap).toBe('wrist');
  });

  it('an assumed effort does not count as effort', () => {
    expect(shortTestOf(log('a', '2026-11-02', { rpeAssumed: true }), run(), ctx)!.rpe).toBeUndefined();
  });

  it('a shortened run reads nothing', () => {
    expect(shortTestOf(log('a', '2026-11-02', { trim: { startSec: 0, endSec: 100 } } as Partial<SessionLog>), run(), ctx)).toBeUndefined();
  });
});

function result(date: string, hr: number, rpe?: number, extra: Partial<ShortTestResult> = {}): ShortTestResult {
  return {
    logId: `l${date}`, date, at: `${date}T08:45:00`, dayPart: 'morning', valid: true, strap: 'seen', ...(rpe !== undefined ? { rpe } : {}),
    facts: { startSec: 600, endSec: 840, paceSecKm: PACE, hrEnd: hr, hrGap: false, noHr: false, stood: true, standRead: true, stopped: false, strapSeen: true },
    ...extra,
  };
}

describe('your own middle and the verdict', () => {
  const four = [result('2026-11-02', 166, 4), result('2026-11-09', 164, 4), result('2026-11-16', 165, 5), result('2026-11-23', 167, 4)];

  it('after three tests no verdict yet; the fifth test gets one', () => {
    const fourth = four[3];
    expect(shortTestBaseline(four, fourth)).toBeUndefined();
    expect(shortTestVerdict(fourth, undefined, 3).line).toBe('Nog 1 test tot een eerste oordeel.');
    const fifth = result('2026-11-30', 165, 4);
    expect(shortTestBaseline([...four, fifth], fifth)).toEqual({ hr: 165.5, rpe: 4, count: 4 });
    expect(shortTestVerdict(fifth, shortTestBaseline([...four, fifth], fifth)).word).toBe('Normaal');
  });

  it('lower and not heavier is Beter; lower and heavier is Let op', () => {
    const better = result('2026-11-30', 159, 4);
    expect(shortTestVerdict(better, shortTestBaseline([...four, better], better))).toEqual({ word: 'Beter', line: 'Je hartslag lag 6 slagen onder je gewone en het voelde niet zwaarder. Dat past bij fitter worden.' });
    const tired = result('2026-11-30', 160, 6);
    expect(shortTestVerdict(tired, shortTestBaseline([...four, tired], tired)).word).toBe('Let op');
  });

  it('higher: Let op, first the circumstances', () => {
    const high = result('2026-11-30', 171, 4);
    expect(shortTestVerdict(high, shortTestBaseline([...four, high], high)).line).toContain('Denk eerst aan warmte');
  });

  it('without effort with a clear difference: no word', () => {
    const quiet = result('2026-11-30', 160);
    expect(shortTestVerdict(quiet, shortTestBaseline([...four, quiet], quiet)).word).toBeUndefined();
  });

  it('at the wrist a wider limit', () => {
    const wrist = result('2026-11-30', 160, 4, { strap: 'wrist' });
    expect(shortTestVerdict(wrist, shortTestBaseline([...four, wrist], wrist)).word).toBe('Normaal');
  });

  it('invalid tests, another part of the day and a second test on one day do not count', () => {
    const bad = result('2026-11-25', 150, 4, { valid: false, reason: 'pace' });
    const evening = result('2026-11-26', 150, 4, { dayPart: 'later' });
    const twice = { ...result('2026-11-23', 150, 4), logId: 'lz' };
    const now = result('2026-11-30', 165, 4);
    expect(shortTestBaseline([...four, bad, evening, twice, now], now)!.hr).toBe(165.5);
  });

  it('two tests on one day: the first in time counts, not the one with the lowest log id', () => {
    const early = { ...result('2026-11-28', 150, 4), logId: 'zz', at: '2026-11-28T07:00:00' };
    const late = { ...result('2026-11-28', 180, 4), logId: 'aa', at: '2026-11-28T09:00:00' };
    const now = result('2026-11-30', 165, 4);
    const base = shortTestBaseline([...four.slice(1), early, late, now], now)!;
    expect(base.hr).toBe(164.5);
  });

  it('the order of arrival changes nothing', () => {
    const now = result('2026-11-30', 165, 4);
    expect(shortTestBaseline([now, ...[...four].reverse()], now)).toEqual(shortTestBaseline([...four, now], now));
  });
});

describe('the proposal and the day', () => {
  it('the test pace: the middle of your threshold pace to 5 seconds', () => {
    expect(seriesPaceOf(paces(311, 327))).toBe(320);
    expect(seriesPaceOf(undefined)).toBeUndefined();
  });

  it('a proposal only with the setting on, without an answer and with a test run', () => {
    expect(shortTestOffer({ on: true, series: undefined, paces: paces(311, 327) })?.paceSecKm).toBe(320);
    expect(shortTestOffer({ on: false, series: undefined, paces: paces(311, 327) })).toBeUndefined();
    expect(shortTestOffer({ on: true, series: { answer: 'declined', date: '2026-11-01' }, paces: paces(311, 327) })).toBeUndefined();
    expect(shortTestOffer({ on: true, series: undefined, paces: undefined })).toBeUndefined();
  });

  const s = (id: string, date: string, templateId = 'tpl_easy_run', status: PlannedSession['status'] = 'planned', order = 0): PlannedSession =>
    ({ id, templateId, scheduledDate: date, weekStartDate: date, status, order } as PlannedSession);
  const sessions = [
    s('e1', '2026-11-17'), s('e2', '2026-11-19'), s('t1', '2026-11-16', 'tpl_intervals'),
    s('e3', '2026-11-23', 'tpl_easy_run', 'skipped'), s('e4', '2026-11-25'), s('e5', '2026-11-27'),
    s('e0', '2026-11-10'),
  ];
  const accepted = { answer: 'accepted' as const, date: '2026-11-15', paceSecKm: 320 };

  it('per week the first easy run that is not skipped, from the day of Akkoord', () => {
    expect([...shortTestSessionIds(sessions, accepted, true)].sort()).toEqual(['e1', 'e4']);
  });

  it('without Akkoord, after Liever niet or with the setting off: no test', () => {
    expect(shortTestSessionIds(sessions, undefined, true).size).toBe(0);
    expect(shortTestSessionIds(sessions, { answer: 'declined', date: '2026-11-15' }, true).size).toBe(0);
    expect(shortTestSessionIds(sessions, accepted, false).size).toBe(0);
  });

  it('a short easy run has no room for it', () => {
    expect(shortTestFits(24)).toBe(false);
    expect(shortTestFits(25)).toBe(true);
    expect(shortTestFits(undefined)).toBe(false);
  });

  it('the Briefing: the proposal without an answer, the block on the test day, otherwise nothing', () => {
    const base = { minutes: 40, sessions, on: true, paces: paces(311, 327), today: '2026-11-16', logged: new Set<string>() };
    expect(shortTestBriefing({ ...base, session: sessions[0], series: undefined })?.kind).toBe('offer');
    expect(shortTestBriefing({ ...base, session: sessions[0], series: accepted })?.kind).toBe('brief');
    expect(shortTestBriefing({ ...base, session: sessions[1], series: accepted })).toBeUndefined();
    expect(shortTestBriefing({ ...base, session: sessions[0], series: { answer: 'declined', date: '2026-11-15' } })).toBeUndefined();
    expect(shortTestBriefing({ ...base, session: sessions[6], series: undefined })).toBeUndefined();
    expect(shortTestBriefing({ ...base, session: sessions[2], series: undefined })).toBeUndefined();
    expect(shortTestBriefing({ ...base, session: sessions[0], series: accepted, minutes: 20 })).toBeUndefined();
    expect(shortTestBriefing({ ...base, session: sessions[0], series: accepted, on: false })).toBeUndefined();
  });

  it('the proposal is only on the run that after Akkoord today is the first to get the test', () => {
    const base = { minutes: 40, sessions, on: true, paces: paces(311, 327), series: undefined, logged: new Set<string>() };
    // Today is the day before e1: e1 gets it, not e2 later that week or e4 the week after.
    expect(shortTestBriefing({ ...base, today: '2026-11-16', session: sessions[0] })?.kind).toBe('offer');
    expect(shortTestBriefing({ ...base, today: '2026-11-16', session: sessions[1] })).toBeUndefined();
    expect(shortTestBriefing({ ...base, today: '2026-11-16', session: sessions[4] })).toBeUndefined();
    // e1 is behind you, e2 is first from today.
    expect(shortTestBriefing({ ...base, today: '2026-11-18', session: sessions[1] })?.kind).toBe('offer');
    expect(nextShortTestRun(sessions, 320, { today: '2026-11-18', logged: new Set() })?.id).toBe('e2');
    // e2 is past, next is e4 (e3 skipped).
    expect(shortTestBriefing({ ...base, today: '2026-11-20', session: sessions[4] })?.kind).toBe('offer');
    expect(shortTestBriefing({ ...base, today: '2026-11-20', session: sessions[5] })).toBeUndefined();
  });

  it('no proposal on a run you already ran today', () => {
    const base = { minutes: 40, sessions, on: true, paces: paces(311, 327), series: undefined, today: '2026-11-18', session: sessions[1] };
    expect(shortTestBriefing({ ...base, logged: new Set<string>() })?.kind).toBe('offer');
    expect(shortTestBriefing({ ...base, logged: new Set<string>([sessions[1].id]) })).toBeUndefined();
  });

  it('Akkoord on the proposal gives the test to the same run', () => {
    const today = '2026-11-18';
    const next = nextShortTestRun(sessions, 320, { today, logged: new Set() })!;
    const ids = shortTestSessionIds(sessions, { answer: 'accepted', date: today, paceSecKm: 320 }, true, { today, logged: new Set() });
    expect(ids.has(next.id)).toBe(true);
    const base = { minutes: 40, sessions, on: true, paces: paces(311, 327), today, logged: new Set<string>(), session: next };
    expect(shortTestBriefing({ ...base, series: undefined })?.kind).toBe('offer');
    expect(shortTestBriefing({ ...base, series: { answer: 'accepted', date: today, paceSecKm: 320 } })?.kind).toBe('brief');
  });

  it('the Briefing: only with running, not on the StairMaster', () => {
    const base = { minutes: 40, sessions, on: true, paces: paces(311, 327), today: '2026-11-16', logged: new Set<string>(), series: accepted, session: sessions[0] };
    expect(shortTestBriefing({ ...base, place: 'stairmaster' })).toBeUndefined();
    expect(shortTestBriefing(base)?.kind).toBe('brief');
    expect(shortTestWay('stairmaster')).toBe(false);
    expect(shortTestWay(undefined)).toBe(true);
  });

  it('a missed first easy run: the next one of that week gets the test', () => {
    const today = '2026-11-18';
    expect([...shortTestSessionIds(sessions, accepted, true, { today, logged: new Set() })].sort()).toEqual(['e2', 'e4']);
    expect([...shortTestSessionIds(sessions, accepted, true, { today, logged: new Set(['e1']) })].sort()).toEqual(['e1', 'e4']);
  });

  it('to the watch: the same rule, nothing without Akkoord or with the workout off', () => {
    const done = { today: '2026-11-16', logged: new Set<string>() };
    expect(watchShortTest({ shortTestSeries: accepted }, sessions, done)).toEqual({ ids: new Set(['e1', 'e4']), paceSecKm: 320 });
    expect(watchShortTest({ shortTestSeries: accepted, shortTestWatch: false }, sessions, done)).toBeUndefined();
    expect(watchShortTest({}, sessions, done)).toBeUndefined();
  });

  it('the block in the Briefing names the pace', () => {
    expect(shortTestBrief(320).steps[1]).toBe('4 minuten op 5:20 per km, zo gelijk mogelijk.');
  });
});

describe('the log sheet', () => {
  const series = { answer: 'accepted' as const, date: '2026-10-01', paceSecKm: PACE };
  const dates = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02'];
  // Each run hangs on a planned easy run: only those count for your median.
  const logs = dates.map((d, i) => log(`r${i}`, d, { plannedSessionId: `p${i}` }));
  const streams = new Map(logs.map((l, i) => [l.id, run({ hrEnd: i === 4 ? 158 : 165 })]));

  it('the fifth test: facts, word and sentence', () => {
    const v = shortTestView({ logId: 'r4', logs, streams, series })!;
    expect(v.word).toBe('Beter');
    expect(v.facts[0]).toBe('Je liep 5:20 per km en je testtempo is 5:20.');
    expect(v.facts[1]).toBe('Je hartslag in de laatste minuut: 158.');
    expect(v.facts[2]).toMatch(/^Na een minuut stilstaan \d+ slagen lager\.$/);
  });

  it('the second test: no verdict yet', () => {
    expect(shortTestView({ logId: 'r1', logs, streams, series })).toMatchObject({ line: 'Nog 3 tests tot een eerste oordeel.', askStrap: false });
  });

  it('without a strap: the question whether you wore it', () => {
    const v = shortTestView({ logId: 'r4', logs, streams: new Map([...streams, ['r4', run({ strap: false })]]), series })!;
    expect([v.word, v.askStrap]).toEqual([undefined, true]);
  });

  it('a run without a test says why; without a series or series of the run: nothing', () => {
    expect(shortTestView({ logId: 'r4', logs, streams: new Map([...streams, ['r4', run({ noTest: true })]]), series })?.line).toBe('Je snelste 4 minuten liep je op 6:30 per km en je testtempo is 5:20, dus er is geen test te lezen.');
    expect(shortTestView({ logId: 'r4', logs, streams: new Map(), series })).toBeUndefined();
    expect(shortTestView({ logId: 'r4', logs, streams, series: undefined })).toBeUndefined();
  });

  it('only easy runs from the series on', () => {
    const other = log('x', '2026-10-20', { templateId: 'tpl_intervals' } as Partial<SessionLog>);
    const before = log('y', '2026-09-20');
    expect(shortTestLogIds([...logs, other, before], series)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
  });
});

describe('the short test always says something', () => {
  const series = { answer: 'accepted' as const, date: '2026-10-01', paceSecKm: PACE };
  const view = (set: StreamSet, extra: Partial<SessionLog> = {}, others: SessionLog[] = [], on?: boolean) => {
    const l = log('m', '2026-11-02', { plannedSessionId: 'pm', ...extra });
    return shortTestView({ logId: 'm', logs: [...others, l], streams: new Map([['m', set]]), series, ...(on === undefined ? {} : { on }) });
  };

  it('a test in minute 1 gives a reason, not silence', () => {
    const v = view(run({ start: 20 }))!;
    expect(v.line).toBe('Je test begon in minuut 1. Loop eerst 10 minuten in.');
    expect(v.headline).toBe(v.line);
    expect(v.word).toBeUndefined();
  });

  it('a test after minute 20 says when it belongs', () => {
    expect(view(run({ start: 1500 }))!.line).toBe('Je test begon pas in minuut 26. Begin hem tussen minuut 8 en 15.');
  });

  it('a run without a fast piece says so, with your fastest four minutes', () => {
    const v = view(run({ noTest: true }))!;
    expect(v.line).toBe('Je snelste 4 minuten liep je op 6:30 per km en je testtempo is 5:20, dus er is geen test te lezen.');
    expect(v.facts).toEqual([]);
  });

  it('a run without distance or speed says the test cannot be read', () => {
    const { distanceM: _none, ...bare } = run();
    void _none;
    expect(view(bare as StreamSet)!.line).toBe('Bij deze loop is je tempo onderweg niet bewaard, dus je test is niet te lezen.');
  });

  it('a test split by a pause of the watch is recognised, and gives no verdict', () => {
    const v = view(paused(run(), [[700, 114]]))!;
    expect(v.line).toBe('Je pauzeerde 2 minuten tijdens je test, dus hij telt niet mee en je plan blijft gelijk.');
    expect(v.facts).toEqual(['Je liep 5:20 per km en je testtempo is 5:20.']);
    expect([v.word, v.count, v.askStrap]).toEqual([undefined, undefined, false]);
  });

  it('two pauses are counted together', () => {
    expect(view(paused(run(), [[660, 30], [760, 25]]))!.line).toMatch(/^Je pauzeerde 2 keer tijdens je test, samen 55 seconden, /);
  });

  it('a split test is no result and never counts in your middle', () => {
    const set = paused(run(), [[700, 114]]);
    expect(findShortTest(set, PACE)).toBeUndefined();
    expect(shortTestOf(log('m', '2026-11-02', { plannedSessionId: 'pm' }), set, { paceSecKm: PACE })).toBeUndefined();
  });

  it('a pause before the test leaves the test valid', () => {
    expect(view(paused(run(), [[300, 60]]))!.count).toBe('Test 1 van 5');
  });

  it('a pause in an easy run without a test is not called a test', () => {
    expect(view(paused(run({ noTest: true }), [[700, 114]]))!.line).toMatch(/^Je snelste 4 minuten liep je op /);
  });

  it('a pause while you stand still after a test that was too fast does not split the test', () => {
    expect(view(paused(run({ testPace: 270 }), [[850, 90]]))!.line).toMatch(/^Je snelste 4 minuten liep je op /);
  });

  it('a pause just before the test is not in the test', () => {
    expect(view(paused(run(), [[600, 60], [700, 114]]))!.line).toMatch(/^Je pauzeerde 2 minuten tijdens je test, /);
    expect(view(paused(run(), [[590, 60], [700, 114]]))!.line).toMatch(/^Je pauzeerde 2 minuten tijdens je test, /);
  });

  it('a whole test after a long pause is late, not split', () => {
    expect(view(paused(run(), [[600, 630]]))!.line).toMatch(/^Je test begon pas in minuut 2[12]\. /);
    expect(view(paused(run(), [[590, 720]]))!.line).toMatch(/^Je test begon pas in minuut 2[23]\. /);
  });

  it('metres that drift in during a pause do not make an easy run a test', () => {
    const set = paused(run({ noTest: true, easy: 350 }), [[700, 40]]);
    const back = set.timeSec.findIndex((t) => t > 700);
    const v = view({ ...set, distanceM: set.distanceM!.map((d, i) => (i >= back ? d! + 14 : d)) })!;
    expect(v.line).toMatch(/^Je snelste 4 minuten liep je op 5:50 per km /);
  });

  it('a faster piece beside the test: the sentence does not deny the test', () => {
    const v = view(run({ fastFrom: 1020 }))!;
    expect(v.line).toBe('Je snelste 4 minuten liep je op 4:40 per km en je testtempo is 5:20, dus er is geen test te lezen.');
  });

  it('the fastest four minutes are those of the whole run', () => {
    expect(view(run({ noTest: true, fastFrom: 1560 }))!.line).not.toContain('6:30');
  });

  it('lost speed readings, or a stop in a sparse series, are not called a pause', () => {
    const set = run();
    const { distanceM: _d, ...rest } = set;
    void _d;
    const speedMs = set.distanceM!.map((d, i) => (i === 0 ? 0 : (set.timeSec[i] > 700 && set.timeSec[i] < 760 ? null : d! - set.distanceM![i - 1]!)));
    expect(view({ ...rest, speedMs } as StreamSet)!.line).not.toContain('pauzeer');
    for (const step of [12, 15, 20]) expect(view(run({ step, stopAt: 696, stopFor: 60 }))!.line).not.toContain('pauzeer');
  });

  it('readings lost while you ran on are no pause', () => {
    const set = run();
    const keep = set.timeSec.map((t) => t < 700 || t > 760);
    const cut = <T,>(v: readonly T[] | undefined) => v?.filter((_, i) => keep[i]);
    const v = view({ ...set, timeSec: cut(set.timeSec), distanceM: cut(set.distanceM), heartRate: cut(set.heartRate), stanceBalanceLeftPct: cut(set.stanceBalanceLeftPct) } as StreamSet)!;
    expect(v.line).not.toContain('pauzeer');
  });

  it('a test in minute 10: the facts, the count and the difference with your previous test', () => {
    const first = log('p', '2026-10-26', { plannedSessionId: 'pp' });
    const l = log('m', '2026-11-02', { plannedSessionId: 'pm' });
    const v = shortTestView({ logId: 'm', logs: [first, l], streams: new Map([['p', run({ hrEnd: 160 })], ['m', run({ hrEnd: 165 })]]), series })!;
    expect(v.count).toBe('Test 2 van 5');
    expect(v.headline).toBe('Test 2 van 5. Nog 3 tests tot een eerste oordeel.');
    expect(v.facts[0]).toBe('Je liep 5:20 per km en je testtempo is 5:20.');
    expect(v.facts).toContain('Je hartslag was 5 slagen hoger dan je vorige test.');
  });

  it('the first test has no previous one to compare with', () => {
    const v = view(run())!;
    expect(v.count).toBe('Test 1 van 5');
    expect(v.facts.some((f) => f.includes('vorige test'))).toBe(false);
  });

  it('a test that started too early does not count in the middle', () => {
    const dates = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02'];
    const logs = dates.map((d, i) => log(`r${i}`, d, { plannedSessionId: `p${i}` }));
    // Four runs with a test at minute 6 (found, not valid), the fifth is valid: no baseline, so no verdict.
    const streams = new Map(logs.map((l, i) => [l.id, run(i < 4 ? { start: 360 } : { hrEnd: 150 })]));
    const v = shortTestView({ logId: 'r4', logs, streams, series })!;
    expect(v.word).toBeUndefined();
    expect(v.count).toBe('Test 1 van 5');
  });

  it('a second easy run of the week without a test says nothing', () => {
    const first = log('f', '2026-11-02', { plannedSessionId: 'pf', completedAt: '2026-11-02T08:45:00' });
    const second = log('m', '2026-11-04', { plannedSessionId: 'pm' });
    const v = shortTestView({ logId: 'm', logs: [first, second], streams: new Map([['m', run({ noTest: true })]]), series });
    expect(v).toBeUndefined();
  });

  it('a run without a planned training, a short run or the setting off says nothing', () => {
    expect(view(run({ noTest: true }), { plannedSessionId: undefined })).toBeUndefined();
    expect(view(run({ noTest: true }), { durationMinutes: 20 })).toBeUndefined();
    expect(view(run({ noTest: true }), {}, [], false)).toBeUndefined();
  });

  it('without a saved series still nothing', () => {
    const l = log('m', '2026-11-02', { plannedSessionId: 'pm' });
    expect(shortTestView({ logId: 'm', logs: [l], streams: new Map(), series })).toBeUndefined();
  });
});
