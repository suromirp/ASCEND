import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { DailyTimeBudget, Weekday } from '../../models/goalEngineConfig';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { respectsHeavySpacing, setTestRestHours, testRestHours, withTestRestHours } from '../planning/scheduler';
import { resolveTestRest } from '../running/testRest';
import { weekConcerns } from './weekConcerns';
import { weekNotice } from './weekFixProposal';
import { validateWeeks, type CheckInput } from './weekValidator';
import { repairWeeks } from './weekRepair';
import { dayVerdicts, type DragContext } from './weekDrag';
import { checkSwap } from './weekSwap';

// Rest before a test, 72 hours or 48 with the setting, and a long run that goes at a new attempt when the next week
// already has a long run of its own.
const { templates, program } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const row = (id: string, templateId: string, scheduledDate: string, weekStartDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate, status: 'planned', order: 0, ...over });
const userLock = { by: 'user' as const, at: '2027-02-24T08:00:00Z' };

describe('TEST-RETRY: the long run lapses or moves', () => {
  // A test run on Tuesday the 9th with a lot of standing still, seen on Wednesday.
  const testLog: SessionLog = {
    id: 'log-test-mrt', templateId: 'tpl_test_run', type: 'cardio', completedDate: '2027-02-23', completedAt: '2027-02-23T07:30:00Z', variant: 'full', durationMinutes: 35, rpe: 9, source: 'manual',
    cardioData: { durationMinutes: 35, distanceKm: 6, source: 'manual' },
    bestEffort: { km: 5, minutes: 26.5, wholeKm: 6, wholeMinutes: 35, accepted: true, v: 2, stops: 6, stoppedSec: 150 },
  } as SessionLog;
  // The hills on Saturday the 13th become the test, and the long run is on the day after.
  const base = (): PlannedSession[] => [
    row('heuvels', 'tpl_hill_intervals', '2027-02-27', '2027-02-22'),
    row('lang', 'tpl_long_run', '2027-02-28', '2027-02-22'),
    row('boven', 'tpl_upper_a', '2027-03-02', '2027-03-01'),
    row('rustig', 'tpl_easy_run', '2027-03-04', '2027-03-01'),
  ];
  const inputs = (plannedSessions: PlannedSession[]): AdviceInputs => ({
    logs: [testLog], plannedSessions, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2027-02-24',
  });
  const retry = (plannedSessions: PlannedSession[]) => computeAdvice(inputs(plannedSessions)).find((a) => a.ruleId === 'TEST-RETRY');

  it('lets the long run lapse when the week after already has its own long run, not shortened either', () => {
    const a = retry([...base(), row('lang2', 'tpl_long_run', '2027-03-07', '2027-03-01')])!;
    expect(a).toBeDefined();
    const all = [a.proposal!, ...(a.options ?? []).map((o) => o.proposal)];
    for (const p of all) {
      const long = p.changes.find((c) => c.plannedSessionId === 'lang')!;
      expect(long).toMatchObject({ action: 'remove' });
      expect(long.plannedMinutes).toBeUndefined();
      expect(p.changes.find((c) => c.plannedSessionId === 'lang2')).toBeUndefined();
    }
    expect(a.proposal!.changes.find((c) => c.plannedSessionId === 'heuvels')).toMatchObject({ action: 'move', templateId: 'tpl_test_run', toDate: '2027-02-27' });
    expect(a.effect).toContain('Lange duurloop van zo 28 februari 2027 vervalt. Je houdt de lange duurloop van zo 7 maart 2027 in die week.');
    expect(a.effect).not.toMatch(/[\u2013\u2014]/);
    // After Akkoord the long run of the next week is still there and the moved one is not.
    const lock = { by: 'proposal' as const, at: 'x' };
    const { sessions } = applyPlanChangeItems(a.proposal!.changes, [...base(), row('lang2', 'tpl_long_run', '2027-03-07', '2027-03-01')], undefined, lock);
    expect(sessions.find((s) => s.id === 'lang')!.status).toBe('skipped');
    expect(sessions.find((s) => s.id === 'lang2')).toMatchObject({ scheduledDate: '2027-03-07', status: 'planned' });
  });

  it('does still move the long run when that week has none', () => {
    const a = retry(base())!;
    expect(a).toBeDefined();
    const long = a.proposal!.changes.find((c) => c.plannedSessionId === 'lang')!;
    expect(long).toMatchObject({ action: 'move', fromDate: '2027-02-28' });
    expect(long.toDate! >= '2027-03-01').toBe(true);
    expect(a.effect).not.toContain('vervalt. Je houdt');
  });

  it('a long run that you pinned yourself never lapses: then no test attempt on that day', () => {
    const own = [...base().map((s) => (s.id === 'lang' ? { ...s, lock: userLock } : s)), row('lang2', 'tpl_long_run', '2027-03-07', '2027-03-01')];
    const a = retry(own);
    const touched = [a?.proposal, ...(a?.options ?? []).map((o) => o.proposal)].flatMap((p) => p?.changes ?? []);
    expect(touched.find((c) => c.plannedSessionId === 'lang')).toBeUndefined();
    expect(touched.find((c) => c.plannedSessionId === 'heuvels')).toBeUndefined();
  });
});

describe('rest before a test: 72 hours, or 48 with the setting', () => {
  const MON = '2027-03-01';
  // The test run is on Thursday the 18th. You placed the heavy day yourself, because the concern is about what is
  // yours.
  const mine = { status: 'moved' as const, lock: userLock, movedFromDate: '2027-03-07' };
  const week = (longDay: string, over: Partial<PlannedSession> = mine): PlannedSession[] => [
    row('lang', 'tpl_long_run', longDay, MON, over),
    row('test', 'tpl_test_run', '2027-03-04', MON),
    row('boven', 'tpl_upper_b', '2027-03-06', MON),
  ];
  const input = (sessions: PlannedSession[], over: Partial<CheckInput> = {}): CheckInput => ({ sessions, logs: [], templates, today: MON, restDay: 7, goalDay: '2027-08-18', ...over });
  const rest = (sessions: PlannedSession[], over: Partial<CheckInput> = {}) => weekConcerns(input(sessions, over), MON).filter((c) => c.rule === 'TEST-REST');

  it('the advice is 72 hours; only 48 counts as 48', () => {
    expect(resolveTestRest(undefined)).toBe(72);
    expect(resolveTestRest(48)).toBe(72 - 24);
    expect(resolveTestRest(24)).toBe(72);
    expect(resolveTestRest('48')).toBe(72);
    expect(testRestHours()).toBe(72);
  });

  it('a test 48 hours after a long run gives a report at 72 hours', () => {
    const list = rest(week('2027-03-02'));
    expect(list).toHaveLength(1);
    const c = list[0];
    expect(c.headline).toBe('Je testloop staat 48 uur na een zware dag.');
    expect(c.fact).toBe('Lange duurloop op dinsdag 2 en je testloop op donderdag 4. Liefst 72 uur ertussen.');
    expect(c.notes).toEqual({ lang: '48 uur voor je testloop', test: '48 uur na Lange duurloop' });
    expect(c.finding.subjectId).toBe('lang');
    expect(`${c.headline}${c.fact}${c.why}${c.title}`).not.toMatch(/[\u2013\u2014]/);
  });

  it('and not with the setting at 48 hours', () => {
    expect(withTestRestHours(48, () => rest(week('2027-03-02')))).toEqual([]);
    // The setting holds only within the call.
    expect(testRestHours()).toBe(72);
  });

  it('a test at 72 hours gives nothing', () => {
    expect(rest(week('2027-03-01'))).toEqual([]);
  });

  it('counts a heavy leg day and hills that are heavy on the legs, via the profile, and a logged day', () => {
    const legs = [row('benen', 'tpl_lower_a', '2027-03-02', MON, mine), row('test', 'tpl_test_run', '2027-03-04', MON)];
    expect(rest(legs)).toHaveLength(1);
    const hills = [row('heuvels', 'tpl_hill_intervals', '2027-03-03', MON, mine), row('test', 'tpl_test_run', '2027-03-04', MON)];
    expect(rest(hills).map((c) => c.finding.rest?.hours)).toEqual([24]);
    // An easy run and upper body do not count.
    const easy = [row('rustig', 'tpl_easy_run', '2027-03-02', MON, mine), row('boven', 'tpl_upper_a', '2027-03-03', MON, mine), row('test', 'tpl_test_run', '2027-03-04', MON)];
    expect(rest(easy)).toEqual([]);
    // A long run that is already done: then the test moves and history does not.
    const done = week('2027-03-02', {});
    const log = { id: 'log-lang', templateId: 'tpl_long_run', plannedSessionId: 'lang', type: 'cardio', completedDate: '2027-03-02', completedAt: '2027-03-02T08:00:00Z', variant: 'full', durationMinutes: 80, source: 'manual' } as SessionLog;
    const list = rest(done, { logs: [log], today: '2027-03-03' });
    expect(list).toHaveLength(1);
    expect(list[0].finding.subjectId).toBe('test');
    // A missed long run in the past was not done, so it needs no rest.
    expect(rest(done, { today: '2027-03-03' })).toEqual([]);
  });

  it('what is only of the system, Week does not report: the race block keeps that apart itself', () => {
    expect(rest(week('2027-03-02', {}))).toEqual([]);
    // A test that you locked, next to a heavy day of the system, does count.
    const ownTest = week('2027-03-02', {}).map((x) => (x.id === 'test' ? { ...x, lock: userLock } : x));
    const list = rest(ownTest);
    expect(list).toHaveLength(1);
    expect(list[0].why).toContain('Jij of een voorstel zette dit zo neer');
  });

  it('a race does not fall under it, it has its own taper', () => {
    const race = [row('lang', 'tpl_long_run', '2027-03-02', MON), row('race', 'tpl_race', '2027-03-04', MON)];
    expect(rest(race)).toEqual([]);
  });

  it('the planning itself moves nothing: without reportYours no finding and no repair', () => {
    const own = week('2027-03-02', { status: 'moved', lock: userLock, movedFromDate: '2027-03-07' });
    expect(validateWeeks(input(own)).filter((f) => f.rule === 'TEST-REST')).toEqual([]);
    expect(repairWeeks(input(own)).repairs.filter((r) => r.sessionId === 'lang' || r.sessionId === 'test')).toEqual([]);
    expect(repairWeeks(input(week('2027-03-02'))).repairs.filter((r) => r.rule === 'TEST-REST')).toEqual([]);
  });

  it('Week gives a proposal with Akkoord: the heavy day or the test moves, nothing lapses', () => {
    const own = week('2027-03-02', { status: 'moved', lock: userLock, movedFromDate: '2027-03-07' });
    const notice = weekNotice(input(own), MON, true);
    const concern = notice.concerns.find((c) => c.rule === 'TEST-REST')!;
    expect(concern).toBeDefined();
    const fix = notice.fixes[concern.key]!;
    expect(fix).toBeDefined();
    expect(fix.ruleId).toBe('WEEK-CHECK');
    const changes = [fix.proposal!, ...(fix.options ?? []).map((o) => o.proposal)].flatMap((p) => p.changes);
    expect(changes.every((c) => c.action === 'move')).toBe(true);
    expect(changes.every((c) => c.plannedSessionId === 'lang' || c.plannedSessionId === 'test')).toBe(true);
    // After Akkoord the test is at least 72 hours after the long run.
    const { sessions } = applyPlanChangeItems(fix.proposal!.changes, own, undefined, { by: 'proposal', at: 'x' });
    expect(weekConcerns(input(sessions), MON).filter((c) => c.rule === 'TEST-REST')).toEqual([]);
  });
});

describe('rest before a test on moving, swapping and searching for a test day', () => {
  const MON = '2027-03-01';
  const day = (m: number): DailyTimeBudget => ({ preferredMinutes: m, softFlexMinutes: 15 });
  const roomy: Partial<Record<Weekday, DailyTimeBudget>> = { mon: day(300), tue: day(300), wed: day(300), thu: day(300), fri: day(300), sat: day(300), sun: day(300) };
  const ctx = (sessions: PlannedSession[]): DragContext => ({ sessions, templates, logs: [], program, dailyTimeBudget: roomy, sameDayPairingPreference: 'automatic', asOf: MON, move: {} });
  const sessions = () => [row('lang', 'tpl_long_run', '2027-03-01', MON), row('test', 'tpl_test_run', '2027-03-06', MON), row('rustig', 'tpl_easy_run', '2027-03-03', MON)];

  it('dragging a test to 48 hours after the long run asks first, with the hours added', () => {
    const verdicts = dayVerdicts(ctx(sessions()), 'test', MON);
    const wed = verdicts.find((v) => v.date === '2027-03-03')!;
    expect(wed.kind).toBe('clash');
    expect(wed.line).toContain('Liefst 72 uur tussen een zware dag en je test.');
    // At 72 hours it simply fits.
    expect(verdicts.find((v) => v.date === '2027-03-04')!.kind).not.toBe('clash');
    // With the setting on 48 hours, Wednesday no longer clashes over the rest.
    const at48 = withTestRestHours(48, () => dayVerdicts(ctx(sessions()), 'test', MON)).find((v) => v.date === '2027-03-03')!;
    expect(at48.line).not.toContain('uur tussen een zware dag en je test');
  });

  it('dragging a heavy day to just before a test asks first too', () => {
    const list = [row('lang', 'tpl_long_run', '2027-03-07', MON), row('test', 'tpl_test_run', '2027-03-04', MON)];
    const tue = dayVerdicts(ctx(list), 'lang', MON).find((v) => v.date === '2027-03-02')!;
    expect(tue.kind).toBe('clash');
    expect(tue.line).toContain('Liefst 72 uur tussen een zware dag en je test.');
  });

  it('swapping that puts the test 48 hours after the long run says so drily', () => {
    const list = [row('lang', 'tpl_long_run', '2027-03-01', MON), row('test', 'tpl_test_run', '2027-03-06', MON), row('rustig', 'tpl_easy_run', '2027-03-03', MON)];
    const check = checkSwap(ctx(list), 'test', 'rustig');
    expect(check.ok).toBe(true);
    if (check.ok) expect(check.asks.join(' ')).toContain('Liefst 72 uur tussen een zware dag en je test.');
  });

  it('the search for a test day keeps to the rest', () => {
    const long = [row('lang', 'tpl_long_run', '2027-03-01', MON)];
    const test = byId.get('tpl_test_run')!;
    expect(respectsHeavySpacing('2027-03-03', test, long, byId)).toBe(false);
    expect(respectsHeavySpacing('2027-03-04', test, long, byId)).toBe(true);
    setTestRestHours(48);
    try {
      expect(testRestHours()).toBe(48);
    } finally {
      setTestRestHours(undefined);
    }
    expect(testRestHours()).toBe(72);
  });
});

describe('TEST-MAKE-ROOM without a day with 72 hours of rest', () => {
  // A missed test run on Thursday the 11th, seen on Saturday. Every day within nine days is within 72 hours after the
  // long run or a heavy leg day, or the day after it is heavy.
  const plan = (): PlannedSession[] => [
    row('benen', 'tpl_lower_a', '2027-02-24', '2027-02-22'),
    row('test', 'tpl_test_run', '2027-02-25', '2027-02-22'),
    row('lang', 'tpl_long_run', '2027-02-28', '2027-02-22'),
    row('herstel', 'tpl_herstel', '2027-03-01', '2027-03-01'),
    row('boven', 'tpl_upper_a', '2027-03-02', '2027-03-01'),
    row('benen2', 'tpl_lower_a', '2027-03-03', '2027-03-01'),
    row('rustig', 'tpl_easy_run', '2027-03-04', '2027-03-01'),
    row('lang2', 'tpl_long_run', '2027-03-07', '2027-03-01'),
    row('herstel2', 'tpl_herstel', '2027-03-08', '2027-03-08'),
    row('boven2', 'tpl_upper_a', '2027-03-09', '2027-03-08'),
  ];
  const room = () => computeAdvice({ logs: [], plannedSessions: plan(), templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2027-02-27' }).find((a) => a.ruleId === 'TEST-MAKE-ROOM');

  it('says it drily and proposes the best day at 48 hours, with the hours added', () => {
    const a = room()!;
    expect(a.effect.startsWith('Binnen 9 dagen is er geen dag met 72 uur rust na een zware dag. Op 48 uur kan het wel: doe hem di 2 maart')).toBe(true);
    expect(a.effect).toContain('Dan staat de test 48 uur na Lange duurloop, niet de 72 uur van het advies.');
    expect(a.proposal!.changes.find((c) => c.plannedSessionId === 'test')).toMatchObject({ action: 'move', toDate: '2027-03-02' });
    expect(a.proposal!.consequences.startsWith('Binnen 9 dagen is er geen dag met 72 uur rust na een zware dag.')).toBe(true);
    expect(a.effect).not.toMatch(/[\u2013\u2014]/);
  });

  it('with the setting at 48 hours that is simply the proposal, without that sentence', () => {
    const a = withTestRestHours(48, room)!;
    expect(a.proposal!.changes.find((c) => c.plannedSessionId === 'test')).toMatchObject({ toDate: '2027-03-02' });
    expect(a.effect).not.toContain('72 uur');
  });
});
