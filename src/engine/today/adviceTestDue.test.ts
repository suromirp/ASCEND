import { afterEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { applyRaceBlocks } from '../running/raceBlock';
import { computeAdvice, type AdviceInputs } from './adviceEngine';
import { setCalmStart } from './calmStart';
import { sleepPattern } from '../body/sleepPattern';
import type { PlanChangeProposal } from '../../models/planChange';
import type { RecoveryMetric } from '../../models/metrics';

const { templates } = buildDefaultProgramData();
// Everything here is made up: a Monday, and a 10 km eleven weeks later.
const TODAY = '2026-11-02';
const RACE = '2027-01-17';

const testRace = { goalId: 'g10', name: 'Stadsloop', raceDate: RACE };
const run = (id: string, date: string, km: number, minutes: number, templateId = 'tpl_easy_run'): SessionLog => ({
  id, templateId, type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, rpe: 4, source: 'manual',
  cardioData: { durationMinutes: minutes, distanceKm: km, source: 'manual' },
} as SessionLog);
const easyLogs = [run('l1', '2026-10-20', 6, 42), run('l2', '2026-10-27', 5, 35)];
const test = (date: string) => run('t1', date, 5, 27, 'tpl_test_run');
const planned = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over });
const plan = () => [
  planned('easy', 'tpl_easy_run', '2026-11-04'),
  planned('tempo', 'tpl_tempo_run', '2026-11-07'),
  planned('upper', 'tpl_upper_b', '2026-11-05'),
];
// The same run with a strap and its kilometres, 22 to 28 minutes at a heart rate that puts the threshold at about 176.
const strapped = (log: SessionLog, hrAvg = 180): SessionLog => {
  const { distanceKm: km = 0, durationMinutes: minutes } = log.cardioData!;
  const sec = (minutes * 60) / km;
  const kms = Array.from({ length: km }, (_, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec, paceSecKm: sec, hrAvg }));
  return {
    ...log, detail: { version: 1, quality: { chestStrapSeen: true }, conditions: { feelsC: 10 } },
    runDetail: {
      version: 1, wholeKm: km, wholeMinutes: minutes, builtAt: 'x', totalM: km * 1000, movingSec: minutes * 60, pauseSec: 0, kms,
      line: { n: 2, distM: [0, 1], timeSec: [0, 1], paceSecKm: [null, null], hr: [null, null], altitudeM: [null, null] },
      ...(km === 5 ? { bestFive: { startM: 0, endM: 5000, startSec: 0, sec: minutes * 60, kms } } : {}),
    },
  } as unknown as SessionLog;
};
const hard = (id: string, date: string) => strapped(run(id, date, 4, 22));
const due = (over: Partial<AdviceInputs> = {}) => computeAdvice({
  logs: easyLogs, plannedSessions: plan(), templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: TODAY, testRace, ...over,
}).find((a) => a.ruleId === 'TEST-DUE');

afterEach(() => setCalmStart(undefined));

describe('TEST-DUE: a test run as a proposal when the paces rest on nothing recent', () => {
  it('turns the hard run into a test on its own day, and moves nothing else', () => {
    const a = due()!;
    expect(a.id).toBe('testdue:g10:geen');
    expect(a.title).toBe('Testloop op za 7 november');
    expect(a.effect).toContain('Je loopt naar Stadsloop toe, maar er is nog geen test waar je tempo op rust.');
    expect(a.proposal!.changes).toHaveLength(1);
    expect(a.proposal!.changes[0]).toMatchObject({ plannedSessionId: 'tempo', action: 'move', fromDate: '2026-11-07', toDate: '2026-11-07', templateId: 'tpl_test_run' });
    expect(`${a.title}${a.effect}${a.why}${a.brief}`).not.toMatch(/[\u2013\u2014]/);
  });

  it('names the age of a test of eight weeks, and stays quiet a day earlier', () => {
    const eight = addDays(TODAY, -56);
    const between = run('b', '2026-10-01', 5, 35);
    expect(due({ logs: [test(eight), between, ...easyLogs] })!.effect).toContain('rust op een test van 8 weken geleden');
    expect(due({ logs: [test(addDays(eight, 1)), between, ...easyLogs] })).toBeUndefined();
  });

  it('takes an easy run when no hard run stands in the coming ten days', () => {
    expect(due({ plannedSessions: plan().filter((s) => s.id !== 'tempo') })!.proposal!.changes[0].plannedSessionId).toBe('easy');
  });

  it('makes the long run of the day after an easy one, and says so', () => {
    const a = due({ plannedSessions: [...plan().filter((s) => s.id !== 'easy'), planned('long', 'tpl_long_run', '2026-11-08')] })!;
    expect(a.proposal!.changes.map((c) => [c.plannedSessionId, c.templateId, c.toDate])).toEqual([['tempo', 'tpl_test_run', '2026-11-07'], ['long', 'tpl_easy_run', '2026-11-08']]);
    expect(a.effect).toContain('van zo 8 november wordt een rustige loop');
  });

  it('takes the long run itself only when nothing else fits, and never one you fixed', () => {
    const long = planned('long', 'tpl_long_run', '2026-11-08');
    expect(due({ plannedSessions: [long] })!.proposal!.changes).toMatchObject([{ plannedSessionId: 'long', templateId: 'tpl_test_run' }]);
    expect(due({ plannedSessions: [plan()[1], { ...long, lock: { by: 'user', at: 'x' } }] })).toBeUndefined();
  });

  it('stays quiet while a test or race stands nearby, and after one you skipped', () => {
    expect(due({ plannedSessions: [...plan(), planned('t', 'tpl_test_run', '2026-11-26')] })).toBeUndefined();
    expect(due({ plannedSessions: [...plan(), planned('r', 'tpl_race', '2026-11-22')] })).toBeUndefined();
    expect(due({ plannedSessions: [...plan(), planned('t', 'tpl_test_run', '2026-10-20', { status: 'skipped' })] })).toBeUndefined();
    expect(due({ plannedSessions: [...plan(), planned('t', 'tpl_test_run', '2026-11-27')] })).toBeDefined();
  });

  it('leaves a week alone in which you kept only what matters most', () => {
    const floor = { id: 'floor', trigger: 'week_floor', issue: 'x', changes: [{ plannedSessionId: 'upper', action: 'remove', fromDate: '2026-11-05', toDate: '2026-11-05' }], alternatives: [], consequences: '', explanation: '', createdAt: 'x', resolution: 'accepted', resolvedAt: 'x' } as unknown as PlanChangeProposal;
    const extraSession = { planChangeLog: [floor] } as unknown as AdviceInputs['extraSession'];
    const lapsed = plan().map((s) => (s.id === 'upper' ? { ...s, status: 'skipped' as const, lock: { by: 'proposal', at: 'x', proposalId: 'floor' } as unknown as PlannedSession['lock'] } : s));
    expect(due({ plannedSessions: lapsed, extraSession })).toBeUndefined();
    const next = planned('tempo2', 'tpl_tempo_run', '2026-11-11');
    expect(due({ plannedSessions: [...lapsed, next], extraSession })!.proposal!.changes[0].plannedSessionId).toBe('tempo2');
    // Nor may the test of Monday change the hard run of Sunday in that week.
    const monday = planned('tempo3', 'tpl_tempo_run', '2026-11-09');
    const sunday = planned('long', 'tpl_long_run', '2026-11-08');
    expect(due({ plannedSessions: [sunday, monday] })).toBeDefined();
    expect(due({ plannedSessions: [...lapsed.filter((s) => s.id === 'upper'), sunday, monday], extraSession })).toBeUndefined();
  });

  it('waits after two weeks of short sleep', () => {
    const slept = (minutes: number) => ({ quiet: false, pattern: sleepPattern({ today: TODAY, metrics: Array.from({ length: 14 }, (_, i) => ({ id: `n${i}`, date: addDays(TODAY, -i), sleepMinutes: minutes, source: 'garmin' } as RecoveryMetric)) }) });
    expect(due({ sleep: slept(370) })).toBeUndefined();
    expect(due({ sleep: slept(460) })).toBeDefined();
  });

  it('asks nothing without a race, and not in the last weeks before it', () => {
    expect(due({ testRace: undefined })).toBeUndefined();
    expect(due({ testRace: { ...testRace, raceDate: '2026-11-24' } })).toBeUndefined();
  });

  it('gives no hard test to who has not run 5 km lately, starts calmly, is ill or has a complaint', () => {
    expect(due({ logs: [run('l1', '2026-10-27', 4, 30)] })).toBeUndefined();
    expect(due({ logs: [run('l1', '2026-09-10', 6, 42)] })).toBeUndefined();
    expect(due({ injuries: [{ id: 'i', date: '2026-11-01', bodyPart: 'Knie', severity: 'mild', kind: 'pijn' } as never] })).toBeUndefined();
    expect(due({ illnessEpisodes: [{ id: 'z', startDate: '2026-11-01', kind: 'cold' } as never] })).toBeUndefined();
    setCalmStart(TODAY);
    expect(due()).toBeUndefined();
  });

  it('waits after a test without a usable time, after a race, and the day after a hard run of your own', () => {
    expect(due({ logs: [...easyLogs, { ...run('t0', '2026-10-30', 0, 30, 'tpl_test_run') }] })).toBeUndefined();
    expect(due({ logs: [...easyLogs, run('r0', '2026-10-18', 10, 58, 'tpl_race')] })).toBeUndefined();
    const tomorrow = [planned('soon', 'tpl_easy_run', '2026-11-03')];
    expect(due({ plannedSessions: tomorrow })).toBeDefined();
    expect(due({ plannedSessions: tomorrow, logs: [...easyLogs, { ...run('own', TODAY, 6, 35, 'own-run'), rpe: 9 } as SessionLog] })).toBeUndefined();
  });

  it('avoids the days of a holiday', () => {
    expect(due({ leave: [{ id: 'p', kind: 'trek', startDate: '2026-11-06', endDate: '2026-11-08' }] })?.proposal!.changes[0].plannedSessionId).not.toBe('tempo');
    expect(due({ leave: [{ id: 'p', kind: 'trek', startDate: '2026-11-03', endDate: '2026-11-08' }] })).toBeUndefined();
  });

  it('leaves what you fixed yourself, and legs that are not fresh', () => {
    const fixed = plan().map((s) => ({ ...s, lock: { by: 'user' as const, at: 'x' } }));
    expect(due({ plannedSessions: fixed })).toBeUndefined();
    const legs = [...plan().filter((s) => s.id !== 'easy'), planned('legs', 'tpl_lower_a', '2026-11-06')];
    expect(due({ plannedSessions: legs })).toBeUndefined();
  });

  it('asks once', () => {
    expect(due({ respondedIds: new Set(['testdue:g10:geen']) })).toBeUndefined();
  });

  it('asks again two weeks after a long stop, with a race or a threshold, and only once', () => {
    const back = '2026-10-19';
    const logs = [test('2026-09-14'), run('b1', back, 4, 30), run('b2', '2026-10-27', 5, 35)];
    const a = due({ logs })!;
    expect(a.effect).toContain('Je liep 5 weken niet en loopt nu weer.');
    // There may be no threshold at all, so it says nothing about zones.
    expect(a.why).not.toContain('hartslagzones');
    expect(a.id).toBe('testdue:pauze-2026-09-14+g10:2026-09-14');
    expect(due({ logs, testRace: undefined })).toBeUndefined();
    const useful = [strapped(test('2026-09-14')), ...logs.slice(1)];
    const own = (measuredOn: string) => ({ heartRate: { lthr: 176 }, heartRateHistory: [{ field: 'lthr' as const, value: 176, source: 'labtest' as const, measuredOn, changedOn: measuredOn }] });
    expect(due({ logs: useful, testRace: undefined, testThreshold: own('2026-09-01') })!.id).toBe('testdue:pauze-2026-09-14:2026-09-14');
    // The threshold is from after the stop, or the last test gave nothing for it: without a race there is nothing to ask.
    expect(due({ logs: useful, testRace: undefined, testThreshold: own('2026-10-25') })).toBeUndefined();
    expect(due({ logs, testRace: undefined, testThreshold: own('2026-09-01') })).toBeUndefined();
    expect(due({ logs, respondedIds: new Set([a.id]) })).toBeUndefined();
    // Not in the first two weeks back, and not on a run of before the stop.
    expect(due({ logs: [test('2026-09-14'), run('b1', '2026-10-20', 6, 42), run('b2', '2026-10-27', 5, 35)] })).toBeUndefined();
    expect(due({ logs: [test('2026-09-14'), run('b1', back, 4, 30), run('b2', '2026-10-27', 4, 30)] })).toBeUndefined();
  });

  it('asks after an illness of more than a week', () => {
    const steady = ['2026-09-21', '2026-10-05', '2026-10-20', '2026-10-27'].map((d, i) => run(`s${i}`, d, 5, 35));
    const ill = (endDate: string) => [{ id: 'z', kind: 'above_neck', startDate: '2026-10-08', endDate, createdAt: 'x' } as never];
    expect(due({ logs: [test('2026-09-21'), ...steady], illnessEpisodes: ill('2026-10-17') })!.effect).toContain('langer dan een week ziek');
    expect(due({ logs: [test('2026-09-21'), ...steady], illnessEpisodes: ill('2026-10-15') })).toBeUndefined();
  });

  it('without a race it asks when the margin is wide, never within twelve weeks of a test, and once', () => {
    const typed = { heartRate: { lthr: 170 } };
    const a = due({ testRace: undefined, testThreshold: typed })!;
    expect(a.effect).toContain('Je drempel ligt waarschijnlijk tussen 162 en 178.');
    expect(a.id).toBe('testdue:drempel:geen');
    expect(due({ testRace: undefined, testThreshold: typed, respondedIds: new Set([a.id]) })).toBeUndefined();
    expect(due({ testRace: undefined, testThreshold: {} })).toBeUndefined();
    // No to the race question is also no to this one. A race that comes later asks by itself.
    expect(due({ testRace: undefined, testThreshold: typed, respondedIds: new Set(['testdue:g10:geen']) })).toBeUndefined();
    expect(due({ testThreshold: typed, respondedIds: new Set([a.id]) })).toBeDefined();
    const steady = Array.from({ length: 8 }, (_, i) => run(`s${i}`, addDays(TODAY, -6 - 14 * i), 5, 35));
    expect(due({ testRace: undefined, testThreshold: typed, logs: [strapped(test(addDays(TODAY, -83)), 173), ...steady] })).toBeUndefined();
    expect(due({ testRace: undefined, testThreshold: typed, logs: [strapped(test(addDays(TODAY, -84)), 173), ...steady] })).toBeUndefined();
    const lab = (days: number) => ({ heartRate: { lthr: 170 }, heartRateHistory: [{ field: 'lthr' as const, value: 170, source: 'labtest' as const, measuredOn: addDays(TODAY, -days), changedOn: addDays(TODAY, -days) }] });
    const far = Array.from({ length: 24 }, (_, i) => run(`f${i}`, addDays(TODAY, -6 - 14 * i), 5, 35));
    expect(due({ testRace: undefined, testThreshold: lab(200), logs: [strapped(test(addDays(TODAY, -130)), 173), ...far] })!.id).toContain('testdue:drempel:');
    // It pointed elsewhere and the lab value stays: another one changes nothing.
    expect(due({ testRace: undefined, testThreshold: lab(200), logs: [strapped(test(addDays(TODAY, -130)), 185), ...far] })).toBeUndefined();
    // The last test gave nothing for the threshold, so the next one would not either.
    expect(due({ testRace: undefined, testThreshold: typed, logs: [test(addDays(TODAY, -84)), ...steady] })).toBeUndefined();
  });

  it('gives no hard test in the first two weeks back, whatever the reason, also to who never tested', () => {
    const typed = { heartRate: { lthr: 170 } };
    const just = [run('old', addDays(TODAY, -33), 6, 42), run('new', addDays(TODAY, -1), 5, 35)];
    expect(due({ logs: just })).toBeUndefined();
    expect(due({ logs: just, testRace: undefined, testThreshold: typed })).toBeUndefined();
    expect(due({ logs: [run('old', addDays(TODAY, -35), 6, 42)] })).toBeUndefined();
    // Back for two weeks, but the 5 km was from before the stop.
    const short = [run('old', addDays(TODAY, -45), 6, 42), run('b', addDays(TODAY, -14), 3, 22), run('c', addDays(TODAY, -4), 4, 30)];
    expect(due({ logs: short, testThreshold: typed })).toBeUndefined();
    expect(due({ logs: [...short, run('d', addDays(TODAY, -6), 5, 35)], testThreshold: typed })).toBeDefined();
  });

  it('asks after two ordinary runs above the threshold, not after one, and one no holds for every reason', () => {
    const testThreshold = { heartRate: { lthr: 170 }, heartRateHistory: [{ field: 'lthr' as const, value: 170, source: 'testloop' as const, measuredOn: addDays(TODAY, -90), changedOn: addDays(TODAY, -90) }] };
    const at = (days: number) => [strapped(test(addDays(TODAY, -days)), 173), run('a1', addDays(TODAY, -62), 5, 35), run('a0', addDays(TODAY, -40), 5, 35), run('a', addDays(TODAY, -20), 5, 35), run('b', addDays(TODAY, -6), 5, 35)];
    const above = [hard('h1', addDays(TODAY, -15)), hard('h2', addDays(TODAY, -8))];
    const ask = (over: Partial<AdviceInputs>) => due({ testRace: undefined, testThreshold, logs: [...at(90), ...above], ...over });
    const a = ask({})!;
    expect(a.effect).toContain('twee keer 20 minuten boven je drempel van 170');
    expect(ask({ logs: [...at(90), above[0]] })).toBeUndefined();
    expect(ask({ logs: [...at(90), above[0], { ...above[0], id: 'h2' }] })).toBeUndefined();
    // Not within twelve weeks of a test, not next to a lab value, and not when the last test gave nothing.
    expect(ask({ logs: [...at(83), ...above] })).toBeUndefined();
    expect(ask({ testThreshold: { ...testThreshold, heartRateHistory: [{ ...testThreshold.heartRateHistory[0], source: 'labtest' }] } })).toBeUndefined();
    expect(ask({ logs: [test(addDays(TODAY, -90)), ...at(90).slice(1), ...above] })).toBeUndefined();
    const key = addDays(TODAY, -90);
    for (const id of [a.id, `testdue:pauze-2026-09-01:${key}`, `testdue:g10:${key}`]) expect(ask({ respondedIds: new Set([id]) }), id).toBeUndefined();
  });

  it('a test you left out was run all the same', () => {
    const steady = Array.from({ length: 8 }, (_, i) => run(`s${i}`, addDays(TODAY, -6 - 7 * i), 5, 35));
    const logs = [test(addDays(TODAY, -40)), ...steady];
    expect(due({ logs, testJudgments: [{ logId: 't1', verdict: 'ignore', date: TODAY }] as never })).toBeUndefined();
  });

  it('a no after a break also holds for the race question that comes later', () => {
    const steady = Array.from({ length: 8 }, (_, i) => run(`s${i}`, addDays(TODAY, -6 - 7 * i), 5, 35));
    const last = addDays(TODAY, -57);
    const logs = [test(last), ...steady];
    expect(due({ logs })).toBeDefined();
    expect(due({ logs, respondedIds: new Set([`testdue:pauze-2026-09-10+g10:${last}`]) })).toBeUndefined();
    expect(due({ logs, respondedIds: new Set([`testdue:other:${last}`]) })).toBeDefined();
  });

  it('stays a test in the next planning round, and then asks nothing more', () => {
    const { sessions } = applyPlanChangeItems(due()!.proposal!.changes, plan(), undefined, { by: 'proposal', at: 'x' });
    const after = applyRaceBlocks(sessions, [{ ...testRace, raceWeek: mondayOfWeek(RACE), blockStart: '2026-11-02', distanceKm: 10 }], templates, () => 'new', null, sessions, undefined, TODAY);
    expect([...after.update, ...after.remove].some((s) => s.id === 'tempo')).toBe(false);
    expect(due({ plannedSessions: sessions })).toBeUndefined();
  });
});
