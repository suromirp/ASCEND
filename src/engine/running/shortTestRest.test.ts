(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { StreamSet } from '../../models/activityDetail';
import { linkLog, unlinkLog } from '../week/missedTraining';
import { countedShortTests, findShortTest, shortTestLogIds, shortTestView } from './shortTestOutcome';
import { shortTestBriefing, shortTestDone, shortTestRunMinutes, shortTestSessionIds, watchShortTest } from './shortTest';

// The short test around skipped, missed, loose and linked runs. All made up.

const s = (id: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession =>
  ({ id, templateId: 'tpl_easy_run', scheduledDate: date, weekStartDate: date, status: 'planned', order: 0, ...extra } as PlannedSession);

// A watch log: loose unless `plannedSessionId` comes with it.
function log(id: string, date: string, extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id, templateId: 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T08:45:00`, variant: 'full', durationMinutes: 40,
    cardioData: { distanceKm: 6, durationMinutes: 40 }, rpe: 4, source: 'garmin', externalId: `act_${id}`, ...extra,
  } as unknown as SessionLog;
}

const accepted = { answer: 'accepted' as const, date: '2026-11-02', paceSecKm: 320 };
const idsOf = (sessions: PlannedSession[], logs: SessionLog[], today: string) => [...shortTestSessionIds(sessions, accepted, true, shortTestDone(today, logs))].sort();

describe('a loose run, linking afterwards and unlinking (point 1)', () => {
  // Easy run Tuesday and Thursday; next week Wednesday.
  const sessions = [s('di', '2026-11-17'), s('do', '2026-11-19'), s('wo2', '2026-11-25')];
  const today = '2026-11-18';

  it('a loose watch log does not count as done: the missed run stays missed', () => {
    const loose = log('los', '2026-11-18');
    expect(idsOf(sessions, [], today)).toEqual(['do', 'wo2']);
    expect(idsOf(sessions, [loose], today)).toEqual(['do', 'wo2']);
    expect(shortTestDone(today, [loose]).logged.size).toBe(0);
  });

  it('linking afterwards: the run counts as done, unlinking sets it back', () => {
    const loose = log('los', '2026-11-18');
    const before = idsOf(sessions, [loose], today);
    const linked = linkLog(loose, 'di', '2026-11-18T20:00:00.000Z')!;
    expect(idsOf(sessions, [linked], today)).toEqual(['di', 'wo2']);
    expect(shortTestDone(today, [linked]).ranOn?.get('di')).toBe('2026-11-18');
    expect(idsOf(sessions, [unlinkLog(linked)], today)).toEqual(before);
  });

  it('history stays: linking makes a new log with only the reference added', () => {
    const loose = Object.freeze(log('los', '2026-11-18'));
    const linked = linkLog(loose, 'di', '2026-11-18T20:00:00.000Z')!;
    const { plannedSessionId, linkedLater, ...rest } = linked;
    expect(plannedSessionId).toBe('di');
    expect(linkedLater).toEqual({ at: '2026-11-18T20:00:00.000Z' });
    expect(rest).toEqual(loose);
    // Reading changes nothing on the logs.
    const logs = Object.freeze([Object.freeze(linked)]) as readonly SessionLog[];
    shortTestDone(today, logs);
    expect(unlinkLog(linked)).toEqual(loose);
  });

  it('the real day counts, not the day of the plan: a later link does not go before a run that was earlier', () => {
    // Tuesday was planned but run on Thursday; on Wednesday the planned run of Wednesday.
    const week = [s('di', '2026-11-17'), s('wo', '2026-11-18'), s('vr', '2026-11-20')];
    const wed = log('w', '2026-11-18', { plannedSessionId: 'wo' });
    const late = linkLog(log('los', '2026-11-19'), 'di', '2026-11-19T20:00:00.000Z')!;
    expect(idsOf(week, [wed], '2026-11-20')).toEqual(['wo']);
    expect(idsOf(week, [wed, late], '2026-11-20')).toEqual(['wo']);
    expect(idsOf(week, [late, wed], '2026-11-20')).toEqual(['wo']);
  });

  it('across the week border: the Sunday run you ran on Monday counts in the week of Monday', () => {
    const two = [s('zo', '2026-11-15'), s('wo', '2026-11-18'), s('wo2', '2026-11-25')];
    const loose = log('los', '2026-11-16');
    const now = '2026-11-17';
    // Loose: this week still gets the test on Wednesday.
    expect(idsOf(two, [loose], now)).toEqual(['wo', 'wo2']);
    // Linked to Sunday: run on Monday, so this week has its run already.
    const linked = linkLog(loose, 'zo', '2026-11-17T09:00:00.000Z')!;
    expect(idsOf(two, [linked], now)).toEqual(['wo2', 'zo']);
    expect(idsOf(two, [unlinkLog(linked)], now)).toEqual(['wo', 'wo2']);
  });

  it('an ordinary linked log keeps the day of the plan', () => {
    // Without linkedLater the old rule holds.
    const two = [s('zo', '2026-11-15'), s('wo', '2026-11-18')];
    const own = log('eigen', '2026-11-16', { plannedSessionId: 'zo' });
    expect(shortTestDone('2026-11-17', [own]).ranOn?.size).toBe(0);
    expect(idsOf(two, [own], '2026-11-17')).toEqual(['wo', 'zo']);
  });

  it('a run from before the series does not count, also not after linking', () => {
    const early = [s('ma', '2026-11-02'), s('do', '2026-11-05')];
    const linked = linkLog(log('los', '2026-11-01'), 'ma', '2026-11-03T09:00:00.000Z')!;
    expect(idsOf(early, [linked], '2026-11-04')).toEqual(['do']);
  });

  it('the day itself: today does not count as past yet', () => {
    // Tuesday is today and not yet run: it keeps the test, Thursday does not get it.
    expect(idsOf(sessions, [], '2026-11-17')).toEqual(['di', 'wo2']);
    // A day later without a log it is missed.
    expect(idsOf(sessions, [], '2026-11-18')).toEqual(['do', 'wo2']);
    // Run today and linked today: done today.
    const linked = linkLog(log('los', '2026-11-17'), 'di', '2026-11-17T19:00:00.000Z')!;
    expect(idsOf(sessions, [linked], '2026-11-17')).toEqual(['di', 'wo2']);
  });

  it('a row in a vacation or trek: lapsed is missed for the test, skipped does not count, run does', () => {
    // A holiday: Tuesday stayed and lapsed, Thursday was set to skipped by the proposal.
    const away = [s('di', '2026-11-17'), s('do', '2026-11-19', { status: 'skipped' }), s('za', '2026-11-21'), s('wo2', '2026-11-25')];
    // On Wednesday away: Tuesday passed without a log, Thursday skipped, Saturday gets the test.
    expect(idsOf(away, [], '2026-11-18')).toEqual(['wo2', 'za']);
    // Ran Tuesday after all (loose, linked later): that is the run of the week.
    const linked = linkLog(log('los', '2026-11-17'), 'di', '2026-11-22T09:00:00.000Z')!;
    expect(idsOf(away, [linked], '2026-11-22')).toEqual(['di', 'wo2']);
    expect(idsOf(away, [unlinkLog(linked)], '2026-11-22')).toEqual(['wo2']);
    // An easy run that stays in the holiday and still comes carries the test.
    expect(idsOf([s('vr', '2026-11-20'), s('wo2', '2026-11-25')], [], '2026-11-18')).toEqual(['vr', 'wo2']);
  });

  it('a skipped run that you ran anyway counts as done: the log wins', () => {
    const week = [s('di', '2026-11-17', { status: 'skipped' }), s('do', '2026-11-19'), s('wo2', '2026-11-25')];
    // Without a log Tuesday is skipped and Thursday gets the test.
    expect(idsOf(week, [], '2026-11-18')).toEqual(['do', 'wo2']);
    // With a log on Tuesday it is done, as elsewhere in the app.
    expect(idsOf(week, [log('d', '2026-11-17', { plannedSessionId: 'di' })], '2026-11-18')).toEqual(['di', 'wo2']);
    // A loose log does not make a skipped run done.
    expect(idsOf(week, [log('los', '2026-11-17')], '2026-11-18')).toEqual(['do', 'wo2']);
  });

  it('Briefing and watch read the same day', () => {
    const two = [s('zo', '2026-11-15'), s('wo', '2026-11-18'), s('wo2', '2026-11-25')];
    const linked = linkLog(log('los', '2026-11-16'), 'zo', '2026-11-17T09:00:00.000Z')!;
    const done = shortTestDone('2026-11-17', [linked]);
    const watch = watchShortTest({ shortTestSeries: accepted }, two, done)!;
    expect([...watch.ids].sort()).toEqual(['wo2', 'zo']);
    const base = { minutes: 40, sessions: two, on: true, series: accepted, paces: undefined, ...done };
    expect(shortTestBriefing({ ...base, session: two[1] })).toBeUndefined();
    expect(shortTestBriefing({ ...base, session: two[2] })?.kind).toBe('brief');
  });
});

// A made up easy run of 40 minutes with four minutes at 5:20 at minute 10 and one minute standing.
function run(hrEnd: number): StreamSet {
  const timeSec: number[] = [];
  for (let t = 0; t <= 2400; t++) timeSec.push(t);
  const speed = (t: number) => (t >= 600 && t < 840 ? 1000 / 320 : t >= 840 && t < 900 ? 0 : 1000 / 390);
  let d = 0;
  const distanceM = timeSec.map((t, i) => {
    if (i > 0) d += speed(t - 1);
    return d;
  });
  const heartRate = timeSec.map((t) => (t < 600 ? 140 : t < 780 ? 150 + ((t - 600) / 180) * (hrEnd - 150) : t < 840 ? hrEnd : t < 900 ? hrEnd - (30 * (t - 840)) / 60 : 140));
  return { timeSec, distanceM, heartRate, stanceBalanceLeftPct: timeSec.map(() => 50) };
}

// An easy run without a test piece: 40 minutes even pace.
function plain(): StreamSet {
  const timeSec: number[] = [];
  for (let t = 0; t <= 2400; t++) timeSec.push(t);
  return { timeSec, distanceM: timeSec.map((t) => (t * 1000) / 390), heartRate: timeSec.map(() => 140), stanceBalanceLeftPct: timeSec.map(() => 50) };
}

describe('what counts afterwards for your middle (point 3)', () => {
  const series = { answer: 'accepted' as const, date: '2026-10-01', paceSecKm: 320 };
  const dates = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02'];
  const planned = dates.map((d, i) => log(`r${i}`, d, { plannedSessionId: `p${i}` }));
  const LOOSE = 'Deze loop stond niet in je week, dus hij telt niet mee. Vraagt Vandaag of hij bij een geplande loop hoort, zeg dan Akkoord.';
  const SECOND = 'Deze week telde al een korte test. Je ziet de feiten, zonder oordeel.';
  // `hr` is the heart rate at the end of the test piece per log (default 165); `noTest` the runs without one.
  const view = (logId: string, logs: SessionLog[], hr: Record<string, number> = {}, noTest: string[] = []) =>
    shortTestView({ logId, logs, streams: new Map(logs.map((l) => [l.id, noTest.includes(l.id) ? plain() : run(hr[l.id] ?? 165)])), series });

  it('the made-up run without a test piece has none there either', () => {
    expect(findShortTest(plain(), 320)).toBeUndefined();
    expect(findShortTest(run(165), 320)).toBeDefined();
  });

  it('a loose run with a test in it: the facts, and what you do to make it count', () => {
    const loose = log('los', '2026-11-04');
    const v = view('los', [...planned, loose])!;
    expect(v.word).toBeUndefined();
    expect(v.line).toBe(LOOSE);
    expect(v.askStrap).toBe(false);
    expect(v.facts[0]).toBe('Je liep 5:20 per km en je testtempo is 5:20.');
  });

  it('loose runs do not shift your middle', () => {
    // Four planned tests at 165, four loose runs at 150, then the next planned test at 165.
    const loose = ['2026-10-27', '2026-10-28', '2026-10-30', '2026-10-31'].map((d, i) => log(`los${i}`, d));
    const hr = Object.fromEntries(loose.map((l) => [l.id, 150]));
    expect(view('r4', planned)).toMatchObject({ word: 'Normaal' });
    expect(view('r4', [...planned, ...loose], hr)).toMatchObject({ word: 'Normaal' });
    expect(shortTestLogIds([...planned, ...loose], series, 'r4')).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
    // The run you look at comes along, also when loose.
    expect(shortTestLogIds([...planned, ...loose], series, 'los1')).toContain('los1');
  });

  it('two runs with a test piece in one week: the earliest counts, the second gets the facts', () => {
    // r3 and a second planned run in the same week, both with a test piece.
    const second = log('tweede', '2026-10-29', { plannedSessionId: 'p3b' });
    expect(view('tweede', [...planned, second])?.line).toBe(SECOND);
    expect(view('tweede', [...planned, second])?.word).toBeUndefined();
    expect(view('r3', [...planned, second])?.line).not.toBe(SECOND);
    expect(view('r4', [...planned, second], { tweede: 150 })).toMatchObject({ word: 'Normaal' });
    // The order of the logs does not matter.
    expect(view('tweede', [second, ...planned])?.line).toBe(SECOND);
  });

  it('a loose run does not count, after linking it does, after unlinking not again', () => {
    // The planned run p5 was run a day later with the watch, loose.
    const loose = log('los', '2026-11-11');
    expect(view('los', [...planned, loose], { los: 150 })).toMatchObject({ line: LOOSE });
    const linked = linkLog(loose, 'p5', '2026-11-13T09:00:00.000Z')!;
    // Five planned tests at 165 before it, this one at 150 with the same effort: "Beter".
    expect(view('los', [...planned, linked], { los: 150 })).toMatchObject({ word: 'Beter' });
    const back = view('los', [...planned, unlinkLog(linked)], { los: 150 })!;
    expect(back.word).toBeUndefined();
    expect(back.line).toBe(LOOSE);
  });

  describe('an earlier run of the same week that only gets a log later', () => {
    // Easy runs Tuesday and Thursday. Tuesday had no log, so Thursday carried the test and it was run (150 against
    // a median of 165: "Beter").
    const thu = log('do', '2026-11-19', { plannedSessionId: 'do' });
    const base = [...planned, thu];

    it('Thursday counts', () => {
      expect(view('do', base, { do: 150 })).toMatchObject({ word: 'Beter' });
    });

    it('Tuesday ticked off later without a test piece: Thursday keeps counting', () => {
      const tue = log('di', '2026-11-17', { plannedSessionId: 'di', source: 'manual' });
      for (const logs of [[...base, tue], [tue, ...base]]) {
        expect(view('do', logs, { do: 150 }, ['di'])).toMatchObject({ word: 'Beter' });
      }
    });

    it('a loose Tuesday run linked later, without a test piece: Thursday keeps counting', () => {
      const tue = linkLog(log('di', '2026-11-17'), 'di', '2026-11-20T09:00:00.000Z')!;
      expect(view('do', [...base, tue], { do: 150 }, ['di'])).toMatchObject({ word: 'Beter' });
      expect(view('do', [...base, unlinkLog(tue)], { do: 150 }, ['di'])).toMatchObject({ word: 'Beter' });
    });

    it('if the Tuesday run had a test piece itself, it counts: the earliest of the week', () => {
      const tue = linkLog(log('di', '2026-11-17'), 'di', '2026-11-20T09:00:00.000Z')!;
      expect(view('di', [...base, tue], { do: 150, di: 150 })).toMatchObject({ word: 'Beter' });
      expect(view('do', [...base, tue], { do: 150, di: 150 })).toMatchObject({ line: SECOND });
      // Unlinked again, Thursday counts as before.
      expect(view('do', [...base, unlinkLog(tue)], { do: 150, di: 150 })).toMatchObject({ word: 'Beter' });
    });

    it('the week never has no test if one was run', () => {
      const tue = log('di', '2026-11-17', { plannedSessionId: 'di', source: 'manual' });
      // A test in the week after reads Thursday in its median: four at 165 and one at 150 is still 165, but it
      // rests on six tests, not five.
      const next = log('wo2', '2026-11-25', { plannedSessionId: 'wo2' });
      const logs = [...base, tue, next];
      const found = logs.filter((l) => l.id !== 'di').map((l) => ({ logId: l.id, date: l.completedDate, at: l.completedAt, valid: true }));
      const counted = countedShortTests(found as never, logs);
      expect(counted.filter((r) => r.valid).map((r) => r.logId)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4', 'do', 'wo2']);
    });
  });

  it('an invalid first test and a valid later one in a week: the later one counts', () => {
    // Tuesday without chest strap (invalid), Thursday valid at 150.
    const tue = log('di', '2026-11-17', { plannedSessionId: 'di' });
    const thu = log('do', '2026-11-19', { plannedSessionId: 'do' });
    const logs = [...planned, tue, thu];
    const { stanceBalanceLeftPct: _band, ...noStrap } = run(165);
    void _band;
    const streams = new Map<string, StreamSet>(logs.map((l) => [l.id, l.id === 'di' ? noStrap : run(l.id === 'do' ? 150 : 165)]));
    const of = (logId: string) => shortTestView({ logId, logs, streams, series })!;
    expect(of('do')).toMatchObject({ word: 'Beter' });
    // The invalid one keeps its own reason, not "Deze week telde al een korte test".
    expect(of('di').word).toBeUndefined();
    expect(of('di').line).not.toBe(SECOND);
    expect(of('di').line).not.toBe(LOOSE);
    expect(of('di').askStrap).toBe(true);
    // Also the other way round: an invalid later test gets its own reason.
    const streams2 = new Map<string, StreamSet>(logs.map((l) => [l.id, l.id === 'do' ? noStrap : run(l.id === 'di' ? 150 : 165)]));
    expect(shortTestView({ logId: 'di', logs, streams: streams2, series })).toMatchObject({ word: 'Beter' });
    expect(shortTestView({ logId: 'do', logs, streams: streams2, series })?.askStrap).toBe(true);
  });

  it('per week, on the day of the log: Sunday and Monday are two weeks', () => {
    const sun = log('zo', '2026-11-08', { plannedSessionId: 'a' });
    const mon = log('ma', '2026-11-09', { plannedSessionId: 'b' });
    expect(view('ma', [...planned, sun, mon])?.line).not.toBe(SECOND);
    // Two on one day: the earliest on the clock counts.
    const late = log('laat', '2026-11-09', { plannedSessionId: 'c', completedAt: '2026-11-09T18:00:00' });
    expect(view('laat', [...planned, mon, late])?.line).toBe(SECOND);
    expect(view('ma', [...planned, late, mon])?.line).not.toBe(SECOND);
  });

  it('without an accepted series there is nothing to read', () => {
    expect(shortTestLogIds(planned, { answer: 'declined', date: '2026-10-01' })).toEqual([]);
    expect(shortTestLogIds(planned, series)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
  });
});

describe('one rule for the 25 minutes (point 4)', () => {
  const plan = (minutes: number) => ({ timeline: [{ seconds: minutes * 60 }] });

  it('the shortest of the planning and the workout', () => {
    expect(shortTestRunMinutes(s('a', '2026-11-17'), plan(40))).toBe(40);
    expect(shortTestRunMinutes(s('a', '2026-11-17', { plannedMinutes: 20 }), plan(40))).toBe(20);
    expect(shortTestRunMinutes(s('a', '2026-11-17', { plannedMinutes: 45 }), plan(20))).toBe(20);
    expect(shortTestRunMinutes(s('a', '2026-11-17', { plannedMinutes: 30 }), undefined)).toBe(30);
    expect(shortTestRunMinutes(undefined, plan(40))).toBe(40);
    expect(shortTestRunMinutes(undefined, undefined)).toBeUndefined();
  });

  it('the timeline counts up in steps', () => {
    expect(shortTestRunMinutes(undefined, { timeline: [{ seconds: 600 }, { seconds: 900 }] })).toBe(25);
  });
});
