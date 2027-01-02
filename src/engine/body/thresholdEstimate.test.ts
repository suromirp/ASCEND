import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import type { RunDetail, RunKm } from '../../models/runDetail';
import type { StreamSet } from '../../models/activityDetail';
import type { TestResult } from '../running/racePrediction';
import { evenStreams } from '../../test/fixtures/thresholdRuns';
import { TEST_TEMPLATE_ID } from '../running/raceBlock';
import {
  combinedLthr, lthrFromEffort, monthsBefore, notForThresholdLine, strapDuring, strapExpected, strapThroughout,
  type EffortEstimate, type EffortRejected,
} from './thresholdEstimate';

// Made-up test runs. A stream of one point per second: 10 minutes of warm-up, the test part (the fastest 5 km), then
// 5 minutes of cool-down.
const WARM = 600;

function km(index: number, hr: number | undefined, sec = 300): RunKm {
  return { index, startM: (index - 1) * 1000, endM: index * 1000, distanceM: 1000, sec, paceSecKm: sec, ...(hr ? { hrAvg: hr } : {}) };
}

function runDetail(totalMin: number, effortSec: number, hrs: (number | undefined)[]): RunDetail {
  const kms = hrs.map((hr, i) => km(i + 1, hr, effortSec / 5));
  return {
    version: 1, wholeKm: 7, wholeMinutes: totalMin, builtAt: '2026-10-20T10:00:00.000Z', totalM: 7000, movingSec: totalMin * 60, pauseSec: 0, kms,
    line: { n: 2, distM: [0, 7000], timeSec: [0, totalMin * 60], paceSecKm: [300, 300], hr: [150, 170], altitudeM: [0, 0] },
    bestFive: { startM: 1000, endM: 6000, startSec: WARM, sec: effortSec, kms },
  };
}

function testLog(id: string, date: string, effortSec: number, opts: { hrs?: (number | undefined)[]; strap?: boolean } = {}): SessionLog {
  const totalMin = (WARM + effortSec + 300) / 60;
  return {
    id, templateId: TEST_TEMPLATE_ID, type: 'cardio', completedDate: date, completedAt: `${date}T09:00:00.000Z`, variant: 'full', durationMinutes: totalMin,
    cardioData: { distanceKm: 7, durationMinutes: totalMin },
    runDetail: runDetail(totalMin, effortSec, opts.hrs ?? [165, 172, 174, 176, 178]),
    ...(opts.strap === false ? {} : { detail: { quality: { chestStrapSeen: true } } }),
  } as unknown as SessionLog;
}

const result = (log: SessionLog, effortSec: number): TestResult => ({ date: log.completedDate, km: 5, minutes: effortSec / 60, logId: log.id, basis: 'effort' });

// Heart rate `hr(t)` and balance `bal(t)` per second over the whole run. The distance: 1 km of warm-up, the 5 km of
// the test part in `effortSec` of moving, then the cool-down. During a stop the clock runs and the distance does not.
function streams(effortSec: number, hr: (t: number) => number | null, bal: (t: number) => number | null = () => 50, stop?: { at: number; sec: number }): StreamSet {
  const n = WARM + effortSec + 300 + (stop?.sec ?? 0);
  const timeSec = Array.from({ length: n }, (_, i) => i);
  const distanceM = timeSec.map((t) => {
    let moving = t;
    if (stop && t > stop.at) moving = t - Math.min(stop.sec, t - stop.at);
    if (moving <= WARM) return (moving / WARM) * 1000;
    if (moving <= WARM + effortSec) return 1000 + ((moving - WARM) / effortSec) * 5000;
    return 6000 + (moving - WARM - effortSec) * 3;
  });
  return { timeSec, distanceM, heartRate: timeSec.map(hr), stanceBalanceLeftPct: timeSec.map(bal) };
}

// The last 20 minutes at 180 and the start of the test part lower: the window only counts the end.
const rising = (effortSec: number) => (t: number) => (t >= WARM + effortSec - 1200 ? 180 : 160);

describe('lthrFromEffort: the estimate from one test', () => {
  it('takes the last 20 minutes of the test part from the series, times 98 percent', () => {
    const log = testLog('t1', '2026-10-20', 1500);
    const e = lthrFromEffort(log, result(log, 1500), { streams: streams(1500, rising(1500)) }) as EffortEstimate;
    expect(e.ok).toBe(true);
    expect(e.lthr).toBe(Math.round(180 * 0.98));
    expect([e.low, e.high]).toEqual([e.lthr - 5, e.lthr + 5]);
    expect(e.window).toBe('stream');
    expect(e.strap).toBe('seen');
  });

  it('the end comes from the series by distance: a stop of 60 s in the window rejects the test', () => {
    const log = testLog('t1', '2026-10-20', 1500);
    // A stop 20 minutes into the test part: the clock runs on for 60 s, and bestFive.sec stays 1500.
    const stopped = streams(1500, () => 175, () => 50, { at: WARM + 1200, sec: 60 });
    const r = lthrFromEffort(log, result(log, 1500), { streams: stopped }) as EffortRejected;
    expect(r.reason).toBe('stopped');
    expect(notForThresholdLine(r, 176)).toBe("Je stond tijdens je test langer dan 30 seconden stil. Je tempo's tellen. Je drempel blijft 176.");
  });

  it('a stop before the window shifts the end: the last 20 minutes really are at the end', () => {
    const log = testLog('t1', '2026-10-20', 1500);
    // A stop of 60 s in minute 2 of the test part; the real end is at WARM + 1560 on the clock.
    const end = WARM + 1560;
    const set = streams(1500, (t) => (t >= end - 1200 && t < end ? 180 : 150), () => 50, { at: WARM + 100, sec: 60 });
    const e = lthrFromEffort(log, result(log, 1500), { streams: set }) as EffortEstimate;
    expect(e.ok).toBe(true);
    expect(e.lthr).toBe(Math.round(180 * 0.98));
  });

  it('a recording that stops at the end: endM is rounded up, the last point within 1 m counts as the end', () => {
    const log = testLog('t1', '2026-10-20', 1500);
    const full = streams(1500, () => 175);
    const n = WARM + 1500;
    // The stream stops at 5999.6 m, while bestFive.endM is 6000.
    const cut: StreamSet = {
      timeSec: full.timeSec.slice(0, n),
      distanceM: full.distanceM!.slice(0, n).map((d, i) => (i === n - 1 ? 5999.6 : Math.min(d!, 5999.5))),
      heartRate: full.heartRate!.slice(0, n),
      stanceBalanceLeftPct: full.stanceBalanceLeftPct!.slice(0, n),
    };
    const e = lthrFromEffort(log, result(log, 1500), { streams: cut }) as EffortEstimate;
    expect(e.ok).toBe(true);
    expect(e.window).toBe('stream');
  });

  it('a series that is there but does not fit the fastest 5 km rejects and does not fall back to the kilometres', () => {
    const log = testLog('t1', '2026-10-20', 1500);
    const full = streams(1500, () => 175);
    // Only the first 4 km: endM is never reached.
    const short: StreamSet = { ...full, distanceM: full.distanceM!.map((d) => Math.min(d!, 4000)) };
    const r = lthrFromEffort(log, result(log, 1500), { streams: short }) as EffortRejected;
    expect(r).toMatchObject({ ok: false, reason: 'noData' });
    expect(notForThresholdLine(r, 176)).toBeUndefined();
  });

  it('Like Friel: 100 percent', () => {
    const log = testLog('t1', '2026-10-20', 1500);
    const e = lthrFromEffort(log, result(log, 1500), { streams: streams(1500, rising(1500)), factor: 'friel' }) as EffortEstimate;
    expect(e.lthr).toBe(180);
  });

  it('without a series: kilometre 2 to 5, and that is stated', () => {
    const log = testLog('t1', '2026-10-20', 1500);
    const e = lthrFromEffort(log, result(log, 1500)) as EffortEstimate;
    expect(e.lthr).toBe(Math.round(175 * 0.98));
    expect(e.window).toBe('km');
  });

  it('23:59 does not count, 24:00 does; 40:00 counts, 40:01 does not', () => {
    const at = (sec: number) => {
      const log = testLog('t', '2026-10-20', sec);
      return lthrFromEffort(log, result(log, sec), { streams: streams(sec, () => 175) });
    };
    expect(at(1439)).toMatchObject({ ok: false, reason: 'short' });
    expect(at(1440).ok).toBe(true);
    expect(at(2400).ok).toBe(true);
    expect(at(2401)).toMatchObject({ ok: false, reason: 'long' });
    expect(notForThresholdLine(at(1439) as EffortRejected, 176)).toBe("Je test duurde 23 minuten. Goed voor je tempo's, te kort voor je drempel.");
    expect(notForThresholdLine(at(2401) as EffortRejected, 176)).toBe("Je test duurde ruim 40 minuten. Goed voor je tempo's, te lang voor je drempel.");
  });

  it('strap not seen: does not count, with one sentence; with Telt met ruime marge it does, with 10 beats margin', () => {
    const log = testLog('t1', '2026-10-20', 1500, { strap: false });
    const set = streams(1500, () => 175, () => null);
    const r = lthrFromEffort(log, result(log, 1500), { streams: set }) as EffortRejected;
    expect(r).toMatchObject({ ok: false, reason: 'noStrap' });
    expect(notForThresholdLine(r, 176)).toBe("Bij deze test zag ASCEND geen borstband. Je tempo's tellen. Je drempel blijft 176.");
    const wide = lthrFromEffort(log, result(log, 1500), { streams: set, noStrap: 'margin' }) as EffortEstimate;
    expect(wide.strap).toBe('wrist');
    expect(wide.high - wide.lthr).toBe(10);
  });

  it('"Ik had hem wel om" lets the test count', () => {
    const log = testLog('t1', '2026-10-20', 1500, { strap: false });
    const e = lthrFromEffort(log, result(log, 1500), { streams: streams(1500, () => 175, () => null), strapSaid: true }) as EffortEstimate;
    expect(e.strap).toBe('said');
  });

  it('strap seen in the run but not during the test part: does not count', () => {
    const log = testLog('t1', '2026-10-20', 1500);
    // Balance only in the warm-up and the first 9 minutes of the test part: it covers 36 percent.
    const set = streams(1500, () => 175, (t) => (t < WARM + 540 ? 50 : null));
    expect(strapDuring(set, WARM, WARM + 1500)).toBe(false);
    const r = lthrFromEffort(log, result(log, 1500), { streams: set }) as EffortRejected;
    expect(r.reason).toBe('strapLost');
    expect(notForThresholdLine(r, undefined)).toBe("Je borstband viel weg tijdens je test. Je tempo's tellen. Je drempel verandert niet.");
  });

  it('a gap in the heart rate in the window: does not count', () => {
    const log = testLog('t1', '2026-10-20', 1500);
    const gap = (t: number) => (t >= WARM + 1000 && t < WARM + 1120 ? null : 175);
    expect(lthrFromEffort(log, result(log, 1500), { streams: streams(1500, gap) })).toMatchObject({ ok: false, reason: 'hrGap' });
    // A gap of 20 seconds is no gap.
    const small = (t: number) => (t >= WARM + 1000 && t < WARM + 1020 ? null : 175);
    expect(lthrFromEffort(log, result(log, 1500), { streams: streams(1500, small) }).ok).toBe(true);
  });

  it('a shortened log and an outdated kilometre table silently give nothing', () => {
    const log = testLog('t1', '2026-10-20', 1500);
    const trimmed = { ...log, trim: { startSec: 0, endSec: 1000 } } as unknown as SessionLog;
    expect(lthrFromEffort(trimmed, result(log, 1500))).toMatchObject({ ok: false, reason: 'noData' });
    const stale = { ...log, cardioData: { distanceKm: 7.4, durationMinutes: 40 } } as SessionLog;
    const r = lthrFromEffort(stale, result(log, 1500), { streams: streams(1500, () => 175) }) as EffortRejected;
    expect(r.reason).toBe('stale');
    expect(notForThresholdLine(r, 176)).toBeUndefined();
  });

  it('without heart rate in the kilometres: silently nothing', () => {
    const log = testLog('t1', '2026-10-20', 1500, { hrs: [160, 172, undefined, undefined, undefined] });
    expect(lthrFromEffort(log, result(log, 1500))).toMatchObject({ ok: false, reason: 'noHr' });
  });
});

const est = (logId: string, date: string, lthr: number, strap: EffortEstimate['strap'] = 'seen'): EffortEstimate => ({
  ok: true, logId, date, lthr, low: lthr - 5, high: lthr + 5, minutes: 25, window: 'stream', strap,
});

describe('combinedLthr: the middle of your last three', () => {
  it('one outlier between two equal tests does not carry through', () => {
    const c = combinedLthr([est('a', '2026-06-01', 174), est('b', '2026-08-01', 188), est('c', '2026-10-01', 175)], '2026-11-17')!;
    expect(c.lthr).toBe(175);
  });

  it('only the last three, and the order of arrival does not count', () => {
    const list = [est('a', '2026-03-01', 160), est('b', '2026-06-01', 174), est('c', '2026-08-01', 177), est('d', '2026-10-01', 176)];
    const one = combinedLthr(list, '2026-11-17')!;
    const two = combinedLthr([...list].reverse(), '2026-11-17')!;
    expect(one.lthr).toBe(176);
    expect(two.used.map((e) => e.logId)).toEqual(['b', 'c', 'd']);
  });

  it('a test older than 12 months drops out', () => {
    const c = combinedLthr([est('a', '2025-11-16', 160), est('b', '2026-06-01', 174), est('c', '2026-10-01', 178)], '2026-11-17')!;
    expect(c.used.map((e) => e.logId)).toEqual(['b', 'c']);
    expect(c.lthr).toBe(176);
    // Exactly 12 months still counts.
    expect(combinedLthr([est('a', '2025-11-17', 160)], '2026-11-17')?.lthr).toBe(160);
  });

  it('with one test that one, without a line about tests', () => {
    const c = combinedLthr([est('a', '2026-10-01', 176)], '2026-11-17')!;
    expect(c.lthr).toBe(176);
  });

  it('a test at the wrist only counts with an own partner within 5 beats', () => {
    expect(combinedLthr([est('a', '2026-10-01', 176, 'wrist')], '2026-11-17')).toBeUndefined();
    // The wrist test lies 12 beats from the strap test: it drops out and the strap test counts alone.
    const alone = combinedLthr([est('a', '2026-09-01', 168, 'wrist'), est('b', '2026-10-01', 180)], '2026-11-17')!;
    expect(alone.used.map((e) => e.logId)).toEqual(['b']);
    expect(alone.high - alone.lthr).toBe(5);
    // The partner must be among the last three: an old test outside those is no partner.
    const outside = combinedLthr([est('o', '2026-05-01', 190), est('a', '2026-08-01', 175), est('b', '2026-09-01', 176), est('w', '2026-10-01', 189, 'wrist')], '2026-11-17')!;
    expect(outside.used.map((e) => e.logId)).toEqual(['a', 'b']);
    // Two strap tests that agree do not make a distant wrist test valid.
    const far = combinedLthr([est('a', '2026-08-01', 175), est('b', '2026-09-01', 176), est('w', '2026-10-01', 190, 'wrist')], '2026-11-17')!;
    expect(far.used.map((e) => e.logId)).toEqual(['a', 'b']);
    const c = combinedLthr([est('a', '2026-09-01', 174, 'wrist'), est('b', '2026-10-01', 178)], '2026-11-17')!;
    expect(c.lthr).toBe(176);
    expect(c.high - c.lthr).toBe(10);
  });
});

describe('strapExpected: was the strap there for most runs', () => {
  const run = (id: string, day: number, seen: boolean) => ({
    id, type: 'cardio', completedDate: `2026-10-${String(day).padStart(2, '0')}`, cardioData: { distanceKm: 8, durationMinutes: 45 },
    detail: { quality: seen ? { chestStrapSeen: true } : {} },
  }) as unknown as SessionLog;

  it('six of the last ten: yes; five: no', () => {
    const six = Array.from({ length: 10 }, (_, i) => run(`r${i}`, i + 1, i < 6));
    expect(strapExpected(six)).toBe(true);
    const five = Array.from({ length: 10 }, (_, i) => run(`r${i}`, i + 1, i < 5));
    expect(strapExpected(five)).toBe(false);
  });

  it('the test itself does not count, and two runs are too few', () => {
    expect(strapExpected([run('a', 1, true), run('b', 2, true)])).toBe(false);
    const runs = [run('a', 1, true), run('b', 2, true), run('c', 3, true), run('t', 4, false)];
    expect(strapExpected(runs, 't')).toBe(true);
  });
});

describe('12 months back', () => {
  it('29 February becomes 28 February, 31 March minus a month end of February', () => {
    expect(monthsBefore('2028-02-29', 12)).toBe('2027-02-28');
    expect(monthsBefore('2028-03-31', 1)).toBe('2028-02-29');
    expect(monthsBefore('2026-11-17', 12)).toBe('2025-11-17');
  });
});

describe('the list of sensors in a stretch', () => {
  const even = (o: Parameters<typeof evenStreams>[3], sensor: 'strap' | 'wrist') => ({ ...evenStreams(1800, 5, () => 165, o), heartSensor: sensor });
  it('a strap of the list counts, unless its balance falls away there; the wrist never does', () => {
    expect(strapDuring(even({ strap: false }, 'strap'), 600, 1800)).toBe(true);
    const lost = even({}, 'strap');
    lost.stanceBalanceLeftPct = lost.timeSec.map((t) => (t < 600 ? 50 : null)) as number[];
    expect([strapDuring(lost, 0, 600), strapDuring(lost, 600, 1800), strapThroughout(lost)]).toEqual([true, false, false]);
    expect(strapDuring(even({}, 'wrist'), 0, 1800)).toBe(false);
  });
});
