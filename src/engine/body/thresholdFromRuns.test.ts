import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import type { AnchorEntry } from '../../models/heartAnchor';
import { evenStreams, raceRun, steadyRun, testRun } from '../../test/fixtures/thresholdRuns';
import { addDays } from '../../utils/dates';
import { countedTests } from '../running/racePrediction';
import { racePaces } from '../running/racePaces';
import { backAnchor, typeAnchor } from './heartAnchors';
import { thresholdFinding, thresholdPatch, thresholdRunIds, unprovenLower, type ThresholdSettings } from './thresholdFromRuns';

// Everything is made up. A test at 180 gives 176, one at 170 gives 167.
const TODAY = '2026-11-17';
const ago = (n: number) => addDays(TODAY, -n);
const opts = { ask: false };
const NONE: ThresholdSettings = { heartRate: { lthr: 170, maxHr: 195 } };
const change = (settings: ThresholdSettings, logs: SessionLog[], over: Partial<Parameters<typeof thresholdPatch>[0]> = {}) => thresholdPatch({ settings, logs, options: opts, today: TODAY, ...over });
const to = (...args: Parameters<typeof change>) => change(...args)?.heartRate.lthr;
/** The settings after the change. */
const after = (settings: ThresholdSettings, logs: SessionLog[]): ThresholdSettings => ({ ...settings, ...change(settings, logs)! });

describe('a test run sets the threshold', () => {
  it('up and down, with a line that says where it came from', () => {
    const up = change(NONE, [testRun('t', ago(3), 180)])!;
    expect(up.heartRate).toEqual({ lthr: 176, maxHr: 195 });
    expect(up.heartRateHistory.at(-1)).toEqual({ field: 'lthr', value: 176, source: 'testloop', measuredOn: ago(3), changedOn: TODAY, auto: true });
    const seen = (share: number) => {
      const set = evenStreams(1500, 5, () => 170);
      return { streams: new Map([['t', { ...set, stanceBalanceLeftPct: set.timeSec.map((t) => (t <= share * 1500 ? 50 : null)) }]]) };
    };
    expect(to(NONE, [testRun('t', ago(3), 170)], seen(1))).toBe(167);
    // A strap that fell away, or no series to see it in: nothing goes down on the mark of the log alone.
    expect(to(NONE, [testRun('t', ago(3), 170)], seen(0.15))).toBeUndefined();
    expect(to(NONE, [testRun('t', ago(3), 170)])).toBeUndefined();
    expect(to({ ...NONE, strapWorn: ['t'] }, [testRun('t', ago(3), 170, { strap: false })])).toBe(167);
  });

  it('an old test without its series does not pull it down when a newer test does have one', () => {
    const at = (hr: number) => ({ streams: new Map([['new', evenStreams(1500, 5, () => hr)]]) });
    const settings: ThresholdSettings = { heartRate: { lthr: 175, maxHr: 195 } };
    const old = [testRun('a', ago(150), 168), testRun('b', ago(90), 169)];
    // 165 and 166 on the mark alone, 176 with the strap proven.
    expect(to(settings, [...old, testRun('new', ago(3), 180)], at(180))).toBeUndefined();
    expect(to(settings, [old[0], testRun('new', ago(3), 180)], at(180))).toBeUndefined();
    // The proven one is lower itself: down to that one, not to the middle of all.
    expect(to(settings, [...old, testRun('new', ago(3), 174)], at(174))).toBe(171);
    expect(unprovenLower({ settings, logs: old, options: opts, today: TODAY }, 'b')).toBe(true);
    expect(unprovenLower({ settings: { ...settings, strapWorn: ['b'] }, logs: old, options: opts, today: TODAY }, 'b')).toBe(false);
    expect(to({ ...settings, strapWorn: ['a', 'b'] }, old)).toBe(166);
  });

  it('nor at the next opening, nor beside a proven test from before your own number', () => {
    const streams = (id: string, hr: number) => ({ streams: new Map([[id, evenStreams(1500, 5, () => hr)]]) });
    // 157 without its series, 163 with: down to 163, and it stays there.
    const logs = [testRun('a', ago(60), 160), testRun('b', ago(3), 166)];
    const start: ThresholdSettings = { heartRate: { lthr: 171, maxHr: 195 } };
    const first = { ...start, ...change(start, logs, streams('b', 166))! };
    expect(first.heartRate!.lthr).toBe(163);
    for (const wait of [0, 1, 9, 40]) expect(change(first, logs, { ...streams('b', 166), today: addDays(TODAY, wait) })).toBeUndefined();

    const typed: ThresholdSettings = { heartRate: { lthr: 176, maxHr: 195 }, heartRateHistory: [{ field: 'lthr', value: 176, source: 'zelf', changedOn: ago(30) }] };
    expect(change(typed, [testRun('p', ago(240), 165), testRun('n', ago(3), 168)], streams('p', 165))).toBeUndefined();
    const unknown: ThresholdSettings = { heartRate: { lthr: 176, maxHr: 195 } };
    expect(change(unknown, [testRun('p', ago(430), 160), testRun('n', ago(3), 170)], streams('p', 160))).toBeUndefined();
  });

  it('fills an empty threshold, and leaves a difference below 3 beats alone', () => {
    expect(to({}, [testRun('t', ago(3), 170)])).toBe(167);
    // 172 and 173.
    expect(to(NONE, [testRun('t', ago(3), 175.5)])).toBeUndefined();
    expect(to(NONE, [testRun('t', ago(3), 176.5)])).toBe(173);
  });

  it('with more tests it is the middle of the last three', () => {
    const three = [testRun('a', ago(150), 178), testRun('b', ago(90), 181), testRun('c', ago(3), 180)];
    expect(to(NONE, three)).toBe(176);
    expect(to(NONE, [three[0], three[2]])).toBe(175);
  });

  it('does not change again on the same test, however long you wait', () => {
    const logs = [testRun('a', ago(360), 176), testRun('b', ago(3), 190)];
    const settings = after(NONE, logs);
    expect(settings.heartRate!.lthr).toBe(179);
    // The older test is over a year old now; that alone is no news.
    expect(change(settings, logs, { today: addDays(TODAY, 60) })).toBeUndefined();
  });

  it('never above your maximum, never next to a lab value, and not from a test at the wrist', () => {
    expect(to({ heartRate: { lthr: 170, maxHr: 175 } }, [testRun('t', ago(3), 180)])).toBeUndefined();
    const lab = { ...NONE, ...typeAnchor(NONE, 'lthr', 168, ago(100), 'labtest', ago(100))! };
    expect(to(lab, [testRun('t', ago(3), 180)])).toBeUndefined();
    expect(to(NONE, [testRun('t', ago(3), 180, { strap: false })])).toBeUndefined();
    expect(to({ ...NONE, strapWorn: ['t'] }, [testRun('t', ago(3), 180, { strap: false })])).toBe(176);
  });

  it('a test you said does not count is left out', () => {
    expect(to(NONE, [testRun('t', ago(3), 180)], { options: { ask: false, judgments: [{ logId: 't', verdict: 'ignore', date: ago(2) }] } })).toBeUndefined();
  });

  it('the same test read again after you said you wore the strap, or chose another factor', () => {
    const settings = after(NONE, [testRun('t', ago(3), 180)]);
    const friel: ThresholdSettings = { ...settings, lthrFactor: 'friel' };
    expect(to(friel, [testRun('t', ago(3), 180)])).toBe(180);
    const series = { streams: new Map([['t', evenStreams(1500, 5, () => 180)]]) };
    const raised = after(friel, [testRun('t', ago(3), 180)]);
    expect(to({ ...raised, lthrFactor: 'careful' }, [testRun('t', ago(3), 180)], series)).toBe(176);
    // Also when you changed the day of that test.
    const moved = testRun('t', ago(4), 180, { extra: { dayCorrection: { wasDate: ago(3), wasAt: `${ago(3)}T10:00:00.000Z` } } as unknown as Partial<SessionLog> });
    expect(to({ ...raised, lthrFactor: 'careful' }, [moved], series)).toBe(176);
  });
});

describe('what you chose yourself', () => {
  const logs = [testRun('t', ago(3), 180)];

  it('with Zelf ingesteld nothing changes, but the app still knows what your runs say', () => {
    expect(change({ ...NONE, zonesAfterTest: false }, logs)).toBeUndefined();
    expect(thresholdFinding({ settings: { ...NONE, zonesAfterTest: false }, logs, options: opts, today: TODAY })?.value).toBe(176);
  });

  it('a number typed after the test stays, one typed before it follows the test', () => {
    expect(to({ ...NONE, ...typeAnchor(NONE, 'lthr', 165, ago(2))! }, logs)).toBeUndefined();
    expect(to({ ...NONE, ...typeAnchor(NONE, 'lthr', 165, ago(3))! }, logs)).toBeUndefined();
    expect(to({ ...NONE, ...typeAnchor(NONE, 'lthr', 165, ago(4))! }, logs)).toBe(176);
  });

  it('put back it stays until a newer test, also when the same runs are read again', () => {
    const changed = after(NONE, logs);
    const back = { ...changed, ...backAnchor(changed, 'lthr', TODAY)! };
    expect(back.heartRate!.lthr).toBe(170);
    expect(change(back, logs)).toBeUndefined();
    // Moving that test to a later day is no news.
    const moved = testRun('t', addDays(TODAY, 1), 180, { extra: { dayCorrection: { wasDate: ago(3), wasAt: `${ago(3)}T10:00:00.000Z` } } as unknown as Partial<SessionLog> });
    expect(change(back, [moved], { today: addDays(TODAY, 2) })).toBeUndefined();
    const later = addDays(TODAY, 40);
    expect(to(back, [...logs, testRun('u', later, 181)], { today: later })).toBe(177);
  });

  it('a proposal you once refused stays refused; choosing Automatisch lets go of all of it', () => {
    const refused: ThresholdSettings = { ...NONE, zoneAnswers: [{ logId: 't', answer: 'declined', date: ago(2), lthrFrom: 170, lthrTo: 176 }] };
    expect(change(refused, logs)).toBeUndefined();
    expect(to(refused, logs, { anew: true })).toBe(176);
    const typed = { ...NONE, ...typeAnchor(NONE, 'lthr', 165, TODAY)! };
    expect(to(typed, logs, { anew: true })).toBe(176);
  });
});

describe('a race flat out', () => {
  const race = raceRun('r', ago(3));
  const base = testRun('t', ago(60), 173);
  const at = (hr: number) => ({ streams: new Map([['r', evenStreams(3120, 10, () => hr)]]) });
  // The number the test gave.
  const settled: ThresholdSettings = { heartRate: { lthr: 170, maxHr: 195 }, heartRateHistory: [{ field: 'lthr', value: 170, source: 'testloop', measuredOn: ago(60), changedOn: ago(60), auto: true }] };

  it('counts like a test, together with the tests, up and down', () => {
    // 170 from the test and 180 or 160 from the race.
    expect(to(settled, [base, race], at(184))).toBe(175);
    expect(change(settled, [base, race], at(163))!.heartRateHistory.at(-1)).toMatchObject({ value: 165, source: 'wedstrijd', measuredOn: ago(3), auto: true });
  });

  it('that is not proven flat out only raises', () => {
    const easy = raceRun('r', ago(3), { rpe: 6 });
    expect(to(settled, [base, easy], at(163))).toBeUndefined();
    expect(to(settled, [base, easy], at(184))).toBe(180);
  });

  it('a first number needs a hard race', () => {
    expect(to({}, [raceRun('r', ago(3), { rpe: 6 })], at(174))).toBeUndefined();
    expect(to({}, [race], at(174))).toBe(171);
  });

  it('never changes your paces', () => {
    const paces = (logs: SessionLog[]) => racePaces(countedTests(logs, opts).tests);
    expect(paces([base, race])).toEqual(paces([base]));
  });
});

describe('ordinary runs', () => {
  /** The series of these runs, with the balance of the feet on the first `share` of each. */
  const strapFor = (share: number, ...ids: string[]) => {
    const set = evenStreams(2700, 9, () => 180);
    return { streams: new Map(ids.map((id) => [id, { ...set, stanceBalanceLeftPct: set.timeSec.map((t) => (t <= share * 2700 ? 50 : null)) }])) };
  };

  it('and a test of over a year ago no longer sets anything', () => {
    expect(change(NONE, [testRun('t', ago(370), 180)])).toBeUndefined();
  });

  it('two hard ones on different days raise it, to the lower of the two', () => {
    const logs = [steadyRun('a', ago(20), 182), steadyRun('b', ago(6), 180)];
    const patch = change(NONE, logs, strapFor(1, 'a', 'b'))!;
    expect(patch.heartRate.lthr).toBe(176);
    expect(patch.heartRateHistory.at(-1)).toMatchObject({ source: 'eigen logs', measuredOn: ago(6), auto: true });
    // Nothing more to say after that.
    expect(change({ ...NONE, ...patch }, logs, strapFor(1, 'a', 'b'))).toBeUndefined();
  });

  it('only with the strap on for nine tenths of both runs, read from the series', () => {
    const logs = [steadyRun('a', ago(20), 182), steadyRun('b', ago(6), 180)];
    expect(to(NONE, logs, strapFor(0.91, 'a', 'b'))).toBe(176);
    expect(to(NONE, logs, strapFor(0.15, 'a', 'b'))).toBeUndefined();
    expect(to(NONE, logs, strapFor(1, 'a'))).toBeUndefined();
    expect(to(NONE, logs)).toBeUndefined();
  });

  it('one is not enough, two on the same day neither, nor two at the wrist', () => {
    expect(change(NONE, [steadyRun('a', ago(6), 182)], strapFor(1, 'a'))).toBeUndefined();
    expect(change(NONE, [steadyRun('a', ago(6), 182), steadyRun('b', ago(6), 182)], strapFor(1, 'a', 'b'))).toBeUndefined();
    expect(change(NONE, [steadyRun('a', ago(20), 182, { strap: false }), steadyRun('b', ago(6), 180, { strap: false })], strapFor(1, 'a', 'b'))).toBeUndefined();
  });

  it('easy runs never lower it, and never give a first number', () => {
    const easy = [1, 5, 9, 13, 17].map((d) => steadyRun(`e${d}`, ago(d), 140));
    expect(change(NONE, easy)).toBeUndefined();
    expect(change({}, [...easy, steadyRun('a', ago(20), 182), steadyRun('b', ago(6), 180)], strapFor(1, 'a', 'b'))).toBeUndefined();
  });

  it('runs from before the last test say nothing against that test', () => {
    const settings: ThresholdSettings = { ...NONE, heartRateHistory: [{ field: 'lthr', value: 170, source: 'testloop', measuredOn: ago(5), changedOn: ago(5), auto: true } as AnchorEntry] };
    expect(change(settings, [steadyRun('a', ago(20), 182), steadyRun('b', ago(6), 180), testRun('t', ago(5), 173)], strapFor(1, 'a', 'b'))).toBeUndefined();
  });
});

describe('the runs whose series is read', () => {
  it('the tests and races up to 24 months before the newest, also on 29 February, and hard runs of the last weeks', () => {
    const logs = [testRun('old', '2026-02-27', 175), testRun('edge', '2026-02-28', 175), testRun('new', '2028-02-20', 175), raceRun('race', '2028-02-29'), steadyRun('plain', '2028-03-02', 175)];
    expect(thresholdRunIds(logs, opts, '2028-04-10')).toEqual(['edge', 'new', 'race']);
    expect(thresholdRunIds(logs, opts, '2028-03-20')).toEqual(['edge', 'new', 'race', 'plain']);
  });
});
