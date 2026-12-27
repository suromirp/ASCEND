import { describe, expect, it } from 'vitest';
import { buildActivityDetail } from '../history/activityDetail';
import { ELEVATION_COUNTER, GAIN_DISAGREEMENT_FLOOR_M, climbLimitFor, counterMark, gainDisagreement, sameCounter } from '../route/elevation';
import { buildRunDetail } from './detail/buildRunDetail';
import { driftFromKms } from './runDetailRules';
import { similarRuns } from './runComparison';
import { VERDICT_MAX_CLIMB_PER_KM, climbsOf, descentsOf, formOf, isUnavailable } from './runMetrics';
import { trimLog, undoTrim } from '../history/trimLog';
import { kmPieces } from './zone2Pieces';
import { context, runLog } from '../../test/fixtures/runLogs';
import { makeStreams, type RunSpec } from '../../test/fixtures/runStreams';
import { segmentRun } from '../../test/fixtures/testRun';
import { migrateActivityDetail, migrateLogDetail, migrateLogRunDetail, migrateLogTrim } from '../../storage/core/migrations';
import type { ActivityDetail } from '../../models/activityDetail';
import type { RunDetail, RunKm } from '../../models/runDetail';
import type { SessionLog } from '../../models/training';

// Rules that read the counter mark (2026-11-14-climbing-metres-after-step-1.md). Made up series and logs only.

describe('reading the mark', () => {
  it('no mark, or something that is not a whole number from 2, is the old count', () => {
    for (const v of [undefined, null, 'x', '2', 0, 1, 2.5, -3, NaN, Infinity, {}]) expect(counterMark(v)).toBeUndefined();
  });

  it('the mark of the app and a higher mark stay what they are', () => {
    expect(counterMark(ELEVATION_COUNTER)).toBe(2);
    expect(counterMark(3)).toBe(3);
    expect(counterMark(7)).toBe(7);
  });

  it('a limit belongs to the count; a newer mark gets the strictest', () => {
    const limits = { old: 15, counted: 20 };
    expect(climbLimitFor(undefined, limits)).toBe(15);
    expect(climbLimitFor(2, limits)).toBe(20);
    expect(climbLimitFor(3, limits)).toBe(15);
    // Also when the old limit would be the wider one.
    expect(climbLimitFor(3, { old: 12, counted: 8 })).toBe(8);
    expect(climbLimitFor('x', limits)).toBe(15);
  });

  it('two counts are only equal with the same mark', () => {
    expect(sameCounter(undefined, undefined)).toBe(true);
    expect(sameCounter(2, 2)).toBe(true);
    expect(sameCounter(3, 3)).toBe(true);
    expect(sameCounter(undefined, 2)).toBe(false);
    expect(sameCounter(2, 3)).toBe(false);
    // An unreadable mark is no mark.
    expect(sameCounter('x', undefined)).toBe(true);
  });
});

// Too hilly for a verdict.

describe('run shape: the limit for hilly belongs to the count of the profile', () => {
  const base: RunSpec = { minutes: 60, pace: 360, hr: 145, cadence: 172, stanceTimeMs: 240, stepLengthM: 1.1, hrNoise: 0.3 };
  const flat = buildActivityDetail(makeStreams(base), { source: 'garmin' })!;
  // The same profile with a fixed own climb per km, with or without a mark.
  const withClimb = (perKm: number, counter?: number): ActivityDetail => {
    const { counter: _c, ...rest } = flat;
    void _c;
    return { ...rest, ...(counter !== undefined ? { counter } : {}), slices: flat.slices.map((s) => ({ ...s, gainM: (perKm * s.distanceM) / 1000, lossM: (perKm * s.distanceM) / 1000 })) };
  };
  const hilly = (d: ActivityDetail) => {
    const r = formOf(d);
    return isUnavailable(r) ? r.unavailable : 'ok';
  };

  it('has the two limits', () => {
    expect(VERDICT_MAX_CLIMB_PER_KM).toEqual({ old: 15, counted: 20 });
  });

  it('an old log keeps the limit of 15 m per km', () => {
    expect(hilly(withClimb(14))).toBe('ok');
    expect(hilly(withClimb(17))).toBe('hilly');
  });

  it('a new log counts with 20 m per km: 17 m is no longer a reason to stay silent', () => {
    expect(hilly(withClimb(17, 2))).toBe('ok');
    expect(hilly(withClimb(21, 2))).toBe('hilly');
  });

  it('a newer mark than the app knows gets the strictest limit', () => {
    expect(hilly(withClimb(14, 3))).toBe('ok');
    expect(hilly(withClimb(17, 3))).toBe('hilly');
  });

  it('a hill run that the app now counts itself keeps its verdict', () => {
    // Rolling: about 17 m of climb per km on the current count, between the old and the new limit.
    const d = buildActivityDetail(makeStreams({ ...base, grade: (m) => 0.054 * Math.sin((m * Math.PI) / 5) }), { source: 'garmin' })!;
    const perKm = d.slices.reduce((n, s) => n + s.gainM, 0) / (d.slices.reduce((n, s) => n + s.distanceM, 0) / 1000);
    expect(d.counter).toBe(2);
    expect(perKm).toBeGreaterThan(15);
    expect(perKm).toBeLessThan(20);
    expect(hilly(d)).toBe('ok');
    // The same profile without a mark would lapse under the old limit.
    const { counter: _c, ...unmarked } = d;
    void _c;
    expect(hilly(unmarked)).toBe('hilly');
  });
});

describe('heart rate course from the kilometres: the limit belongs to the count of the kilometres', () => {
  const OPTS = { logKm: 15, logMinutes: 90, builtAt: '2026-11-14T10:00:00.000Z', bestKm: null };
  const flat = buildRunDetail(segmentRun(Array.from({ length: 15 }, (_, i) => ({ m: 1000, pace: 360, hr: 140 + i }))), OPTS)!;
  const withClimb = (perKm: number, counter?: number): RunDetail => {
    const { counter: _c, ...rest } = flat;
    void _c;
    return { ...rest, ...(counter !== undefined ? { counter } : {}), kms: flat.kms.map((k) => ({ ...k, gainM: perKm, lossM: perKm })) };
  };
  const hilly = (rd: RunDetail) => {
    const r = driftFromKms(rd, { easyOrLong: true });
    return isUnavailable(r) ? r.unavailable : 'ok';
  };

  it('an old log keeps 15 m per km, a new log counts with 20', () => {
    expect(hilly(withClimb(14))).toBe('ok');
    expect(hilly(withClimb(17))).toBe('hilly');
    expect(hilly(withClimb(17, 2))).toBe('ok');
    expect(hilly(withClimb(21, 2))).toBe('hilly');
  });

  it('a newer mark than the app knows gets the strictest limit', () => {
    expect(hilly(withClimb(17, 3))).toBe('hilly');
    expect(hilly(withClimb(14, 3))).toBe('ok');
  });

  it('reads the mark of the kilometres, not that of the profile', () => {
    // The rule gets only `runDetail`: an old profile on the same log changes nothing.
    expect(hilly(withClimb(17, 2))).toBe('ok');
  });

  it('a run that the app now counts itself with 17 m per km keeps its verdict', () => {
    const rd = buildRunDetail(segmentRun(Array.from({ length: 15 }, (_, i) => ({ m: 1000, pace: 360, hr: 140 + i, climb: 17 }))), OPTS)!;
    expect(rd.counter).toBe(2);
    expect(hilly(rd)).toBe('ok');
  });
});

// Comparable runs.

describe('similar runs: distrusting the watch number and comparing only equal counts', () => {
  const date = (d: number) => `2026-10-${String(d).padStart(2, '0')}`;
  const spec = { minutes: 40, pace: 330, hr: 145, seed: 1 };
  const base = buildRunDetail(segmentRun(Array.from({ length: 6 }, () => ({ m: 1000, pace: 330, hr: 150 }))), { logKm: 6, logMinutes: 33, builtAt: '2026-10-27T10:00:00.000Z' }) as RunDetail;
  interface Mk {
    // Own climb per km in the stored kilometres, and its mark (undefined: old).
    own?: number;
    counter?: number;
    // The watch number on the log.
    watch?: number;
    // The profile's agreement with the watch, and the mark of the profile.
    agree?: number;
    detailCounter?: number;
    // Own climb of the profile in metres (sum of the pieces), which the agreement belongs to.
    detailOwn?: number;
  }
  const mk = (id: string, d: number, o: Mk): SessionLog => {
    const log = runLog({ id, date: date(d), spec, strap: true });
    const { counter: _c, ...rd } = base;
    void _c;
    const { counter: _d, ...detail } = log.detail!;
    void _d;
    return {
      ...log,
      templateId: 'tpl_easy_run',
      runDetail: {
        ...rd,
        ...(o.counter !== undefined ? { counter: o.counter } : {}),
        kms: base.kms.map((k): RunKm => {
          const { gainM: _g, lossM: _l, ...km } = k;
          void _g;
          void _l;
          return o.own !== undefined ? { ...km, gainM: o.own, lossM: o.own } : km;
        }),
      },
      detail: {
        ...detail,
        ...(o.detailOwn !== undefined ? { slices: detail.slices.map((s) => ({ ...s, gainM: o.detailOwn! / detail.slices.length })) } : {}),
        ...(o.detailCounter !== undefined ? { counter: o.detailCounter } : {}),
        quality: { ...detail.quality, ...(o.agree !== undefined ? { gainAgreementPct: o.agree } : {}) },
      },
      cardioData: { ...log.cardioData!, ...(o.watch !== undefined ? { elevationGainM: o.watch } : {}) },
    };
  };
  const ids = (subject: SessionLog, history: SessionLog[]) => similarRuns(subject, context([...history, subject])).logs.map((l) => l.id);
  const NEW = { counter: 2, detailCounter: 2 };

  it('a treadmill run today: the earlier runs outside are the ones that dropped out', () => {
    const subject = mk('s', 18, { ...NEW, own: 3 });
    const indoor = { ...subject, cardioData: { ...subject.cardioData!, environment: 'treadmill' as const } };
    const history = [mk('a', 15, { ...NEW, own: 3 }), mk('b', 12, { ...NEW, own: 3 })];
    expect(similarRuns(indoor, context([...history, indoor])).reasons[0]).toEqual({ code: 'outdoor', count: 2 });
  });

  it('a watch number of 0 is not a measurement: then the own count counts', () => {
    const subject = mk('s', 18, { ...NEW, own: 3, watch: 0 });
    const history = [mk('a', 15, { ...NEW, own: 3, watch: 0 }), mk('b', 12, { ...NEW, own: 4, watch: 0 }), mk('c', 9, { ...NEW, own: 2, watch: 0 }), mk('hill', 6, { ...NEW, own: 25, watch: 0 })];
    // With 0 on both, the hill run would pass as equal.
    expect(ids(subject, history)).toEqual(['a', 'b', 'c']);
  });

  it('a 0 on only the earlier log does not make it flat', () => {
    const subject = mk('s', 18, { ...NEW, own: 20, watch: 120 });
    const history = [mk('a', 15, { ...NEW, own: 20, watch: 120 }), mk('b', 12, { ...NEW, own: 21, watch: 0 }), mk('flat', 9, { ...NEW, own: 2, watch: 0 })];
    expect(ids(subject, history)).toEqual(['a', 'b']);
  });

  it('a new hill log whose own count lies far from the watch does not believe the watch', () => {
    // The watch says 150 m (25 m per km) on all. One log counted 750 m (500%), another 60 m (40%): both far
    // outside the margin and over 20 m off.
    const subject = mk('s', 18, { ...NEW, own: 25, watch: 150, agree: 100, detailOwn: 150 });
    const history = [
      mk('a', 15, { ...NEW, own: 25, watch: 150, agree: 100, detailOwn: 150 }),
      mk('b', 12, { ...NEW, own: 26, watch: 150, agree: 104, detailOwn: 156 }),
      mk('c', 9, { ...NEW, own: 24, watch: 150, agree: 96, detailOwn: 144 }),
    ];
    const high = mk('high', 6, { ...NEW, own: 125, watch: 150, agree: 500, detailOwn: 750 });
    const low = mk('low', 5, { ...NEW, own: 10, watch: 150, agree: 40, detailOwn: 60 });
    // On the watch number both would pass as equal; the own count says otherwise.
    expect(ids(subject, [...history, high, low])).toEqual(['a', 'b', 'c']);
  });

  it('the floor in metres: outside the margin but less than 20 m apart says nothing', () => {
    expect(GAIN_DISAGREEMENT_FLOOR_M).toBe(20);
    // 14 m own against 30 m watch: 47%, 16 m apart.
    expect(gainDisagreement(47, 14)).toBeUndefined();
    // 57 m own against 33 m watch: 173%, 24 m apart.
    expect(gainDisagreement(173, 57)).toBe('high');
    // 60 m against 150 m: 40%, 90 m apart.
    expect(gainDisagreement(40, 60)).toBe('low');
    // Inside the margin it is never far, however large the difference.
    expect(gainDisagreement(70, 700)).toBeUndefined();
    expect(gainDisagreement(undefined, 700)).toBeUndefined();
    // With the watch number of the log given, that number counts.
    expect(gainDisagreement(47, 14, 30)).toBeUndefined();
    expect(gainDisagreement(47, 14, 60)).toBe('low');
    // Own count zero: the watch number cannot be derived. Without a number it counts as far.
    expect(gainDisagreement(0, 0, 12)).toBeUndefined();
    expect(gainDisagreement(0, 0, 80)).toBe('low');
    expect(gainDisagreement(0, 0)).toBe('low');
    // An agreement without an own count: only the percentage decides.
    expect(gainDisagreement(200, 0)).toBe('high');
  });

  it('a flat new log with 14 m own against 30 m watch stays comparable with old logs', () => {
    const subject = mk('s', 18, { ...NEW, own: 2.3, watch: 30, agree: 47, detailOwn: 14 });
    const history = [
      mk('a', 15, { own: 1, watch: 30, agree: 20, detailOwn: 6 }),
      mk('b', 12, { own: 1, watch: 28, agree: 25, detailOwn: 7 }),
      mk('c', 9, { own: 1, watch: 33, agree: 15, detailOwn: 5 }),
    ];
    const c = similarRuns(subject, context([...history, subject]));
    expect(c.logs.map((l) => l.id)).toEqual(['a', 'b', 'c']);
    expect(c.enough).toBe(true);
    // An old log against a new one: its watch number counts then too.
    expect(ids(mk('n', 19, { ...NEW, own: 5, watch: 30, agree: 100, detailOwn: 30 }), [subject])).toEqual(['s']);
  });

  it('the lower edge of the margin reads the mark of the profile, not that of the kilometres', () => {
    // The watch says 150 m on all; the profile counted 60 m (40%, 90 m off).
    const subject = mk('s', 18, { own: 25, watch: 150, agree: 95, detailOwn: 142 });
    // Profile marked 2, kilometres unmarked: the watch is not believed, the kilometres (10 against 25 m per km) are.
    const newDetail = mk('x', 15, { detailCounter: 2, own: 10, watch: 150, agree: 40, detailOwn: 60 });
    expect(ids(subject, [newDetail])).toEqual([]);
    // The other way round: the old counter counted too low, so the watch number holds and the log stays.
    const oldDetail = mk('y', 15, { counter: 2, own: 10, watch: 150, agree: 40, detailOwn: 60 });
    expect(ids(subject, [oldDetail])).toEqual(['y']);
  });

  it('an old log with a low match keeps its watch number: the old counter always counted too low', () => {
    const subject = mk('s', 18, { ...NEW, own: 20, watch: 120, agree: 100, detailOwn: 120 });
    const history = [mk('a', 15, { own: 8, watch: 120, agree: 40, detailOwn: 48 }), mk('b', 12, { own: 8, watch: 118, agree: 42, detailOwn: 50 }), mk('c', 9, { own: 8, watch: 122, agree: 38, detailOwn: 46 })];
    expect(ids(subject, history)).toEqual(['a', 'b', 'c']);
  });

  it('an old log that counted much more than the watch (above 140 percent, 20 m or more) does not believe the watch', () => {
    const subject = mk('s', 18, { own: 3, watch: 20, agree: 90, detailOwn: 18 });
    const history = [mk('a', 15, { own: 3, watch: 20, agree: 90, detailOwn: 18 }), mk('odd', 12, { own: 20, watch: 20, agree: 600, detailOwn: 120 })];
    // Both unmarked: the own counts compare, and 20 against 3 m per km is different.
    expect(ids(subject, history)).toEqual(['a']);
  });

  it('compares own counts only with an equal mark', () => {
    // No watch number. The same route gives 1 m old and 4 m new per km: within 5 m and still no common measure.
    // The old log is no candidate, and no reason is made up.
    const subject = mk('s', 18, { ...NEW, own: 4 });
    const history = [mk('a', 15, { ...NEW, own: 4 }), mk('b', 12, { ...NEW, own: 5 }), mk('c', 9, { ...NEW, own: 3 }), mk('old', 6, { own: 1 })];
    expect(ids(subject, history)).toEqual(['a', 'b', 'c']);
    const onlyOld = similarRuns(subject, context([mk('old1', 15, { own: 1 }), mk('old2', 12, { own: 1 }), subject]));
    expect(onlyOld.logs).toEqual([]);
    expect(onlyOld.reasons).toEqual([{ code: 'tooFew', count: 0 }]);
  });

  it('two old logs without a watch number do compare with each other', () => {
    const subject = mk('s', 18, { own: 1 });
    expect(ids(subject, [mk('a', 15, { own: 2 }), mk('hill', 12, { own: 12 })])).toEqual(['a']);
  });

  it('a newer mark than the app knows compares only with the same mark', () => {
    const subject = mk('s', 18, { counter: 3, own: 4 });
    const history = [mk('same', 15, { counter: 3, own: 5 }), mk('ours', 12, { counter: 2, own: 4 }), mk('old', 9, { own: 4 })];
    expect(ids(subject, history)).toEqual(['same']);
  });

  it('with a reliable watch number on both the mark does not matter', () => {
    const subject = mk('s', 18, { counter: 3, own: 9, watch: 50 });
    const history = [mk('ours', 15, { ...NEW, own: 8, watch: 50, agree: 100 }), mk('old', 12, { own: 1, watch: 49, agree: 20 })];
    expect(ids(subject, history)).toEqual(['ours', 'old']);
  });

  it('without elevation on the earlier log there is nothing to test: it stays a candidate, as before', () => {
    const subject = mk('s', 18, { ...NEW, own: 4 });
    expect(ids(subject, [mk('none', 15, {})])).toEqual(['none']);
  });
});

describe('climbing and descending: distrusting the elevation has the same floor in metres', () => {
  const made = runLog({ id: 'k', date: '2026-11-12', spec: { minutes: 40, pace: 330, hr: 145, seed: 3 } }).detail!;
  const withOwn = (ownM: number, agree: number): ActivityDetail => ({ ...made, slices: made.slices.map((s) => ({ ...s, gainM: ownM / made.slices.length })), quality: { ...made.quality, gainAgreementPct: agree } });

  it('flat, 14 m own against 30 m watch: no reason not to trust the elevation', () => {
    expect(climbsOf(withOwn(14, 47))).toEqual([]);
    expect(descentsOf(withOwn(14, 47))).toEqual([]);
  });

  it('hill, 60 m own against 150 m watch: the elevation does not count', () => {
    expect(climbsOf(withOwn(60, 40))).toEqual({ unavailable: 'altitudeDisagrees' });
    expect(descentsOf(withOwn(750, 500))).toEqual({ unavailable: 'altitudeDisagrees' });
  });
});

// A newer mark than the app knows.

describe('a newer mark than the app knows is not old', () => {
  const spec = { minutes: 40, pace: 330, hr: 145, seed: 3 };
  const fresh = runLog({ id: 'new', date: '2026-11-12', spec });
  const rd = buildRunDetail(makeStreams(spec), { logKm: 7.3, logMinutes: 40, builtAt: '2026-11-12T10:00:00.000Z' })!;
  const read = (log: unknown): SessionLog => migrateLogRunDetail(migrateLogDetail(JSON.parse(JSON.stringify(log)) as SessionLog));

  it('stays on profile and kilometres when importing', () => {
    const back = read({ ...fresh, detail: { ...fresh.detail!, counter: 3 }, runDetail: { ...rd, counter: 3 } });
    expect(back.detail!.counter).toBe(3);
    expect(back.detail!.slices).toEqual(fresh.detail!.slices);
    expect(back.runDetail!.counter).toBe(3);
  });

  it('something that is not a whole number from 2 drops out of the profile; the rest stays', () => {
    for (const odd of [1, 0, 2.5, -2, '3', null]) {
      const back = migrateActivityDetail(JSON.parse(JSON.stringify({ ...fresh.detail!, counter: odd })));
      expect(back).toBeDefined();
      expect('counter' in back!).toBe(false);
      expect(back!.slices).toEqual(fresh.detail!.slices);
    }
  });

  it('an unreadable mark on the kilometres travels along and reads as no mark', () => {
    const back = read({ ...fresh, runDetail: { ...rd, counter: 'x' } });
    expect(back.runDetail).toBeDefined();
    expect(counterMark(back.runDetail!.counter)).toBeUndefined();
  });

  it('flat near zone 2 gets the strictest limit (5 m), not the widest', () => {
    const km = (i: number): RunKm => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: 330, paceSecKm: 330, gapSecKm: 320, hrAvg: 140, gainM: 7, lossM: 7 }) as RunKm;
    const kms = [0, 1, 2, 3, 4, 5].map(km);
    expect(kmPieces({ kms, counter: 3 })[0].flat).toBe(false);
    expect(kmPieces({ kms, counter: 2 })[0].flat).toBe(true);
  });
});

// Trim and undo on an old log.

describe('shortening and undoing on a log from before the counter', () => {
  const spec: RunSpec = { minutes: 40, pace: 330, hr: 145, seed: 3, grade: (m) => 0.02 * Math.sin((m * Math.PI) / 4) };
  const streams = makeStreams(spec);
  const made = runLog({ id: 'old', date: '2026-10-10', spec });
  const madeRd = buildRunDetail(streams, { logKm: made.cardioData!.distanceKm!, logMinutes: 40, builtAt: '2026-10-10T10:00:00.000Z' })!;
  // The log as it was before the counter: profile and kilometres unmarked, lower numbers, plus a watch number.
  const { counter: _a, ...detailRest } = made.detail!;
  const { counter: _b, ...rdRest } = madeRd;
  void _a;
  void _b;
  const oldDetail: ActivityDetail = { ...detailRest, slices: detailRest.slices.map((s) => ({ ...s, gainM: Math.round(s.gainM * 6) / 10, lossM: Math.round(s.lossM * 6) / 10 })) };
  const oldRd: RunDetail = { ...rdRest, kms: rdRest.kms.map((k) => ({ ...k, ...(k.gainM !== undefined ? { gainM: Math.round(k.gainM * 6) / 10 } : {}) })) };
  const old: SessionLog = { ...made, rpe: 4, notes: 'Rustig', detail: oldDetail, runDetail: oldRd, cardioData: { ...made.cardioData!, elevationGainM: 60, elevationLossM: 58 } };
  const frozen = JSON.parse(JSON.stringify(old)) as SessionLog;
  const cut = trimLog(old, streams, 120, 2000, new Date('2026-11-14T10:00:00.000Z'))!;

  it('the shortened profile is newly counted and carries the mark; the old one is unchanged in the exception', () => {
    expect(cut).toBeDefined();
    expect(cut.detail!.counter).toBe(2);
    expect(cut.trim!.original.detail).toEqual(oldDetail);
    expect('counter' in cut.trim!.original.detail!).toBe(false);
    expect(cut.trim!.original.elevationGainM).toBe(60);
    expect(cut.cardioData!.elevationGainM).toBeLessThan(60);
    // The limit of a verdict follows the profile of that moment.
    expect(climbLimitFor(cut.detail!.counter, VERDICT_MAX_CLIMB_PER_KM)).toBe(20);
    expect(climbLimitFor(cut.trim!.original.detail!.counter, VERDICT_MAX_CLIMB_PER_KM)).toBe(15);
  });

  it('shortening does not touch the kilometres and what you filled in yourself, and does not change the log it was given', () => {
    expect(cut.runDetail).toEqual(oldRd);
    expect('counter' in cut.runDetail!).toBe(false);
    expect(cut.rpe).toBe(4);
    expect(cut.notes).toBe('Rustig');
    expect(old).toEqual(frozen);
  });

  it('undoing gives back the old log exactly, without a mark', () => {
    const back = undoTrim(cut);
    expect(back).toEqual(frozen);
    expect('counter' in back.detail!).toBe(false);
    expect('trim' in back).toBe(false);
    expect(climbLimitFor(back.detail!.counter, VERDICT_MAX_CLIMB_PER_KM)).toBe(15);
  });

  it('also after a backup in between the old profile comes back without a mark', () => {
    const restored = migrateLogTrim(migrateLogRunDetail(migrateLogDetail(JSON.parse(JSON.stringify(cut)) as SessionLog)));
    expect(restored.detail!.counter).toBe(2);
    expect(undoTrim(restored)).toEqual(frozen);
  });

  it('kilometres that were rebuilt during shortening keep their mark after undoing', () => {
    // The trimmed log no longer fits its kilometres; the app rebuilds them with the current counter. Undo only
    // restores what trimming replaced: the profile is old again, the kilometres stay new. Each rule reads the
    // mark of its own field.
    const rebuilt = buildRunDetail(streams, { logKm: cut.cardioData!.distanceKm!, logMinutes: cut.durationMinutes, builtAt: '2026-11-14T10:05:00.000Z' })!;
    const back = undoTrim({ ...cut, runDetail: rebuilt });
    expect(back.detail).toEqual(oldDetail);
    expect(back.runDetail!.counter).toBe(2);
    expect(sameCounter(back.detail!.counter, back.runDetail!.counter)).toBe(false);
    expect(climbLimitFor(back.detail!.counter, VERDICT_MAX_CLIMB_PER_KM)).toBe(15);
    expect(climbLimitFor(back.runDetail!.counter, VERDICT_MAX_CLIMB_PER_KM)).toBe(20);
  });

  it('a shortened log is not shortened again; undo first', () => {
    expect(trimLog(cut, streams, 300, 1500, new Date('2026-11-14T11:00:00.000Z'))).toBeUndefined();
    const again = trimLog(undoTrim(cut), streams, 300, 1500, new Date('2026-11-14T11:00:00.000Z'))!;
    expect(again.trim!.original.detail).toEqual(oldDetail);
  });
});
