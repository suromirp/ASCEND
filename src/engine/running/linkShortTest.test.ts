(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { describe, expect, it } from 'vitest';
import type { SessionLog, PlannedSession } from '../../models/training';
import type { StreamSet } from '../../models/activityDetail';
import { linkLog, unlinkLog } from '../week/missedTraining';
import { shortTestView } from './shortTestOutcome';
import { linkShortTestLine, linkShortTestLogIds, linkShortTestLostRun, linkShortTestLostRunLine, linkShortTestShift, linkShortTestState } from './linkShortTest';

// The link proposal says when linking changes which short test of the week counts. All made up.

function log(id: string, date: string, extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id, templateId: 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T08:45:00`, variant: 'full', durationMinutes: 40,
    cardioData: { distanceKm: 6, durationMinutes: 40 }, rpe: 4, source: 'garmin', externalId: `act_${id}`, ...extra,
  } as unknown as SessionLog;
}

// An easy run of 40 minutes with four minutes at 5:20 at minute 10 and one minute standing.
function run(): StreamSet {
  const timeSec: number[] = [];
  for (let t = 0; t <= 2400; t++) timeSec.push(t);
  const speed = (t: number) => (t >= 600 && t < 840 ? 1000 / 320 : t >= 840 && t < 900 ? 0 : 1000 / 390);
  let d = 0;
  const distanceM = timeSec.map((t, i) => {
    if (i > 0) d += speed(t - 1);
    return d;
  });
  const heartRate = timeSec.map((t) => (t < 600 ? 140 : t < 780 ? 150 + ((t - 600) / 180) * 15 : t < 840 ? 165 : t < 900 ? 165 - (30 * (t - 840)) / 60 : 140));
  return { timeSec, distanceM, heartRate, stanceBalanceLeftPct: timeSec.map(() => 50) };
}

// Without a test piece: 40 minutes even pace.
function plain(): StreamSet {
  const timeSec: number[] = [];
  for (let t = 0; t <= 2400; t++) timeSec.push(t);
  return { timeSec, distanceM: timeSec.map((t) => (t * 1000) / 390), heartRate: timeSec.map(() => 140), stanceBalanceLeftPct: timeSec.map(() => 50) };
}

const series = { answer: 'accepted' as const, date: '2026-10-01', paceSecKm: 320 };
// The planned easy run of Thursday in this week was run, with a valid test.
const thu = log('do', '2026-11-19', { plannedSessionId: 'p_do' });
// A loose watch run on Tuesday; the planned run of Tuesday (p_di) has no log.
const tue = log('los', '2026-11-17');
const both = () => new Map<string, StreamSet>([['do', run()], ['los', run()]]);
const shift = (loose: SessionLog, logs: SessionLog[], noTest: string[] = [], sessionId = 'p_di') =>
  linkShortTestShift({ log: loose, sessionId, logs, streams: new Map(logs.map((l) => [l.id, noTest.includes(l.id) ? plain() : run()])), series });

describe('does the link change which short test of the week counts', () => {
  it('a loose run with a test piece earlier in the week: the later test no longer counts', () => {
    expect(shift(tue, [thu, tue])).toEqual({ logId: 'do', date: '2026-11-19', sameDay: false });
    // The same rule as the log sheet after linking: Thursday is then second in the week.
    const linked = linkLog(tue, 'p_di', '2026-11-20T10:00:00.000Z')!;
    const after = [thu, linked];
    const streams = new Map(after.map((l) => [l.id, run()]));
    expect(shortTestView({ logId: 'do', logs: after, streams, series })?.line).toBe('Deze week telde al een korte test. Je ziet de feiten, zonder oordeel.');
    // Unlinking restores it, and the proposal says the same again.
    const back = unlinkLog(linked);
    expect(shift(back, [thu, back])).toEqual({ logId: 'do', date: '2026-11-19', sameDay: false });
  });

  it('the sentence', () => {
    const today = '2026-11-20';
    expect(linkShortTestLine({ logId: 'do', date: '2026-11-19', sameDay: false }, today)).toBe('Je korte test van donderdag telt dan niet meer, die uit deze loop wel.');
    expect(linkShortTestLine({ logId: 'do', date: '2026-11-17', sameDay: true }, today)).toBe('Je latere korte test van dinsdag telt dan niet meer, die uit deze loop wel.');
    // A week or more back: with the date.
    expect(linkShortTestLine({ logId: 'do', date: '2026-11-12', sameDay: false }, today)).toBe('Je korte test van donderdag 12 november telt dan niet meer, die uit deze loop wel.');
    // The test that counts now is from today.
    expect(linkShortTestLine({ logId: 'do', date: '2026-11-20', sameDay: false }, today)).toBe('Je korte test van vandaag telt dan niet meer, die uit deze loop wel.');
    expect(linkShortTestLine({ logId: 'do', date: '2026-11-20', sameDay: true }, today)).toBe('Je latere korte test van vandaag telt dan niet meer, die uit deze loop wel.');
    expect(linkShortTestLine(undefined, today)).toBeUndefined();
  });

  it('a link that changes nothing: the loose run is later than the test that counts', () => {
    const fri = log('los', '2026-11-20');
    expect(shift(fri, [thu, fri], [], 'p_vr')).toBeUndefined();
  });

  it('no other test that counts in the week: nothing shifts', () => {
    expect(shift(tue, [tue])).toBeUndefined();
    // The later run had no test piece.
    expect(shift(tue, [thu, tue], ['do'])).toBeUndefined();
    // The later run is loose itself: it did not count already.
    const looseThu = log('do', '2026-11-19');
    expect(shift(tue, [looseThu, tue])).toBeUndefined();
  });

  it('a loose run without a test piece pushes nothing aside', () => {
    expect(shift(tue, [thu, tue], ['los'])).toBeUndefined();
  });

  it('an invalid test piece in the loose run pushes nothing aside', () => {
    const logs = [thu, tue];
    const { stanceBalanceLeftPct: _band, ...noStrap } = run();
    void _band;
    const streams = new Map<string, StreamSet>([['do', run()], ['los', noStrap]]);
    expect(linkShortTestShift({ log: tue, sessionId: 'p_di', logs, streams, series })).toBeUndefined();
    // With the wrist choice it counts, as on the log sheet.
    expect(linkShortTestShift({ log: tue, sessionId: 'p_di', logs, streams, series, noStrap: 'margin' })).toBeDefined();
  });

  it('the test in another week: Sunday and Monday are two weeks', () => {
    const sun = log('los', '2026-11-15');
    const mon = log('ma', '2026-11-16', { plannedSessionId: 'p_ma' });
    expect(shift(sun, [mon, thu, sun], [], 'p_zo')).toBeUndefined();
    // Also with the Sunday run first: the next week's tests do not belong to its week.
    expect(shift(sun, [sun, mon, thu], [], 'p_zo')).toBeUndefined();
    expect(linkShortTestLogIds({ log: sun, sessionId: 'p_zo', logs: [sun, mon, thu], series })).toEqual([]);
    // With a test later in its own week only that one shifts, not the next week's.
    const sat = log('za', '2026-11-14', { plannedSessionId: 'p_za' });
    const wed = log('los', '2026-11-11');
    expect(shift(wed, [wed, sat, mon, thu], [], 'p_wo')).toEqual({ logId: 'za', date: '2026-11-14', sameDay: false });
    expect(linkShortTestLogIds({ log: wed, sessionId: 'p_wo', logs: [wed, sat, mon, thu], series })).toEqual(['los', 'za']);
    // The week counts on the day of the log, not of the plan: a loose Monday run linked to the Sunday run does
    // displace Thursday's test.
    const looseMon = log('los', '2026-11-16');
    expect(shift(looseMon, [thu, looseMon], [], 'p_zo')).toMatchObject({ logId: 'do' });
  });

  it('the day itself: the earliest on the clock counts', () => {
    const early = log('los', '2026-11-19', { completedAt: '2026-11-19T07:00:00' });
    expect(shift(early, [thu, early])).toEqual({ logId: 'do', date: '2026-11-19', sameDay: true });
    const late = log('los', '2026-11-19', { completedAt: '2026-11-19T18:00:00' });
    expect(shift(late, [thu, late])).toBeUndefined();
  });

  it('what cannot be linked, or without a series: nothing', () => {
    // Already linked.
    const linked = log('los', '2026-11-17', { plannedSessionId: 'p_x' });
    expect(shift(linked, [thu, linked])).toBeUndefined();
    // Filled in by hand.
    const hand = log('los', '2026-11-17', { source: 'manual', externalId: undefined });
    expect(shift(hand, [thu, hand])).toBeUndefined();
    // No Akkoord on the short test, or a loose run from before the first day of the series.
    expect(linkShortTestShift({ log: tue, sessionId: 'p_di', logs: [thu, tue], streams: both(), series: undefined })).toBeUndefined();
    expect(linkShortTestShift({ log: tue, sessionId: 'p_di', logs: [thu, tue], streams: both(), series: { ...series, date: '2026-11-18' } })).toBeUndefined();
    // A trimmed loose run has no test.
    const trimmed = log('los', '2026-11-17', { trim: { startSec: 60 } } as unknown as Partial<SessionLog>);
    expect(shift(trimmed, [thu, trimmed])).toBeUndefined();
    // The series are not read yet.
    expect(linkShortTestShift({ log: tue, sessionId: 'p_di', logs: [thu, tue], streams: new Map(), series })).toBeUndefined();
  });

  it('which series are read: the easy runs of that week, with the loose run added', () => {
    const before = log('vorige', '2026-11-12', { plannedSessionId: 'p_v' });
    const otherLoose = log('los2', '2026-11-18');
    const strength = log('kracht', '2026-11-18', { templateId: 'tpl_legs_a', plannedSessionId: 'p_k' });
    expect(linkShortTestLogIds({ log: tue, sessionId: 'p_di', logs: [before, thu, tue, otherLoose, strength], series })).toEqual(['los', 'do']);
    expect(linkShortTestLogIds({ log: tue, sessionId: 'p_di', logs: [thu, tue], series: undefined })).toEqual([]);
    // A loose run that is no easy run: nothing to read.
    const walk = log('los', '2026-11-17', { templateId: 'tpl_walk' });
    expect(linkShortTestLogIds({ log: walk, sessionId: 'p_di', logs: [thu, walk], series })).toEqual([]);
  });

  it('nothing to read if there is no linked easy run later in the week', () => {
    const ask = (loose: SessionLog, logs: SessionLog[]) => linkShortTestLogIds({ log: loose, sessionId: 'p_x', logs, series });
    expect(ask(tue, [tue])).toEqual([]);
    // The other run is earlier, or later but loose itself.
    const fri = log('los', '2026-11-20');
    expect(ask(fri, [thu, fri])).toEqual([]);
    expect(ask(tue, [tue, log('do', '2026-11-19')])).toEqual([]);
    // Same day: only a later one on the clock.
    const late = log('los', '2026-11-19', { completedAt: '2026-11-19T18:00:00' });
    expect(ask(late, [thu, late])).toEqual([]);
  });

  describe('the three states of the card', () => {
    const today = '2026-11-20';
    const input = { log: tue, sessionId: 'p_di', logs: [thu, tue], series };
    it('busy until the series are read, then the sentence', () => {
      expect(linkShortTestState(input, undefined, today)).toEqual({ state: 'busy' });
      expect(linkShortTestState(input, { streams: both(), complete: true }, today)).toEqual({ state: 'line', line: 'Je korte test van donderdag telt dan niet meer, die uit deze loop wel.' });
    });
    it('read and nothing shifts: nothing', () => {
      expect(linkShortTestState(input, { streams: new Map<string, StreamSet>([['do', run()], ['los', plain()]]), complete: true }, today)).toEqual({ state: 'none' });
    });
    it('an error or the time limit: nothing, never busy for good', () => {
      expect(linkShortTestState(input, { streams: new Map(), complete: false }, today)).toEqual({ state: 'none' });
      expect(linkShortTestState(input, { streams: both(), complete: false }, today)).toEqual({ state: 'none' });
    });
    it('no candidate: nothing at once, without waiting', () => {
      expect(linkShortTestState(undefined, undefined, today)).toEqual({ state: 'none' });
      expect(linkShortTestState({ ...input, logs: [tue] }, undefined, today)).toEqual({ state: 'none' });
      const fri = log('los', '2026-11-20');
      expect(linkShortTestState({ ...input, log: fri, logs: [thu, fri] }, undefined, today)).toEqual({ state: 'none' });
      expect(linkShortTestState({ ...input, series: undefined }, undefined, today)).toEqual({ state: 'none' });
    });
    it('the choice for the wrist counts, as on the log sheet', () => {
      const { stanceBalanceLeftPct: _band, ...noStrap } = run();
      void _band;
      const streams = new Map<string, StreamSet>([['do', run()], ['los', noStrap]]);
      expect(linkShortTestState(input, { streams, complete: true }, today).state).toBe('none');
      expect(linkShortTestState({ ...input, noStrap: 'margin' }, { streams, complete: true }, today).state).toBe('line');
    });
  });

  it('only reads: no log changes', () => {
    const logs = Object.freeze([Object.freeze(thu), Object.freeze(tue)]) as readonly SessionLog[];
    expect(linkShortTestShift({ log: logs[1], sessionId: 'p_di', logs, streams: both(), series })).toBeDefined();
    expect(logs[1].plannedSessionId).toBeUndefined();
  });
});

// A later planned run of the same week loses its short test when an earlier run is linked.
describe('a later run loses its short test', () => {
  const today = '2026-11-18';
  const plan = (id: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession =>
    ({ id, templateId: 'tpl_easy_run', scheduledDate: date, weekStartDate: '2026-11-16', status: 'planned', order: 0, ...extra }) as PlannedSession;
  // Tuesday (p_di) has no log; Thursday and Saturday are planned, Thursday not yet run.
  const sessions = [plan('p_di', '2026-11-17'), plan('p_do', '2026-11-19'), plan('p_za', '2026-11-21')];
  const loose = log('los', '2026-11-17');
  const base = { log: loose, sessionId: 'p_di', logs: [loose], sessions, today, on: true, series };
  const card = (b: typeof base) => ({ log: b.log, sessionId: b.sessionId, logs: b.logs, series: b.series, plan: { sessions: b.sessions, name: 'Rustige loop', on: b.on } });

  it('shift to a later run: the new sentence', () => {
    // Without linking p_di has no test (missed) and Thursday gets it; with linking Tuesday.
    const lost = linkShortTestLostRun(base);
    expect(lost).toEqual({ sessionId: 'p_do', date: '2026-11-19' });
    expect(linkShortTestLostRunLine(lost, 'Rustige loop', today)).toBe('Je rustige loop van donderdag krijgt dan geen korte test meer.');
  });

  it('an earlier missed run does not get the sentence', () => {
    // Friday: Thursday's run is past and not run, so it loses nothing; Saturday does.
    expect(linkShortTestLostRun({ ...base, today: '2026-11-20' })).toEqual({ sessionId: 'p_za', date: '2026-11-21' });
  });

  it('no shift: nothing', () => {
    // Tuesday's run is done and already in the week; linking changes nothing for Thursday.
    const done = log('al', '2026-11-17', { plannedSessionId: 'p_di' });
    expect(linkShortTestLostRun({ ...base, logs: [done, loose] })).toBeUndefined();
    expect(linkShortTestLostRunLine(undefined, 'Rustige loop', today)).toBeUndefined();
  });

  it('a run without a short test in that week: nothing', () => {
    expect(linkShortTestLostRun({ ...base, on: false })).toBeUndefined();
    expect(linkShortTestLostRun({ ...base, series: undefined })).toBeUndefined();
    // A loose run that is no easy run, or a session other than an easy run.
    expect(linkShortTestLostRun({ ...base, sessions: [plan('p_di', '2026-11-17', { templateId: 'tpl_walk' }), plan('p_do', '2026-11-19', { templateId: 'tpl_walk' })] })).toBeUndefined();
    // A run already run loses nothing this way (its test is in the other sentence).
    expect(linkShortTestLostRun({ ...base, logs: [loose, log('do', '2026-11-19', { plannedSessionId: 'p_do' })] })).toBeUndefined();
  });

  it('the card: a run that loses its test does not have to wait for series', () => {
    expect(linkShortTestState(card(base), undefined, today)).toEqual({ state: 'line', line: 'Je rustige loop van donderdag krijgt dan geen korte test meer.' });
  });

  it('the card: a later run already done keeps the sentence of the test, without a second sentence', () => {
    // Thursday was run with a test: the first sentence says that; a run not yet run cannot lose beside it.
    const withThu = { ...base, logs: [thu, loose] };
    expect(linkShortTestLostRun(withThu)).toBeUndefined();
    expect(linkShortTestState(card(withThu), undefined, today)).toEqual({ state: 'busy' });
    expect(linkShortTestState(card(withThu), { streams: both(), complete: true }, today)).toEqual({ state: 'line', line: 'Je korte test van donderdag telt dan niet meer, die uit deze loop wel.' });
  });
});
