import { describe, it, expect } from 'vitest';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { applyPlanChangeItems } from './proposalEngine';
import { planPass } from './planPass';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog } from '../../models/training';
import { daysBetween } from '../../utils/dates';

const { templates } = buildDefaultProgramData();

// Made-up test: 5 km on a Tuesday with standing still.
const testLog = (over: Partial<NonNullable<SessionLog['bestEffort']>> = {}, date = '2026-11-03'): SessionLog => ({
  id: 'log-test', templateId: 'tpl_test_run', type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 38, rpe: 9, source: 'manual',
  cardioData: { durationMinutes: 38, distanceKm: 6.1, source: 'manual' },
  bestEffort: { km: 5, minutes: 27.25, wholeKm: 6.1, wholeMinutes: 38, accepted: true, v: 2, stops: 5, stoppedSec: 124, ...over },
} as SessionLog);

const planned = (id: string, templateId: string, scheduledDate: string, weekStartDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate, status: 'planned', order: 0 });
// Today is Wednesday, and the hill intervals stand on Saturday.
const plan = (): PlannedSession[] => [
  planned('hills', 'tpl_hill_intervals', '2026-11-07', '2026-11-02'),
  planned('upper', 'tpl_upper_b', '2026-11-06', '2026-11-02'),
  planned('tempo', 'tpl_tempo_run', '2026-11-11', '2026-11-09'),
];
const inputs = (over: Partial<AdviceInputs> = {}): AdviceInputs => ({
  logs: [testLog()], plannedSessions: plan(), templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-04', ...over,
});
const retry = (over: Partial<AdviceInputs> = {}) => computeAdvice(inputs(over)).find((a) => a.ruleId === 'TEST-RETRY');

describe('TEST-RETRY: a new attempt after a test with a lot of standing still', () => {
  it('turns the first hard run at least 3 days later into a 5 km test, with a dry sentence first', () => {
    const a = retry()!;
    expect(a.id).toBe('retest:2026-11-03');
    expect(a.title).toBe('Nieuwe testpoging op za 7 november');
    expect(a.effect).toContain('Je testloop van di 3 november had 2:04 stilstand, dus hij is iets te gunstig.');
    expect(a.effect).toContain('Met Akkoord wordt Heuvelintervallen op za 7 november een testloop van 5 km.');
    expect(a.effect).toContain('Kies een route zonder stoplichten en zet auto-pauze uit.');
    expect(a.effect).toContain('Liever niet');
    expect(a.lead).toBe('Je testloop van di 3 november had 2:04 stilstand, dus hij is iets te gunstig.');
    expect(a.tip).toBe('Kies een route zonder stoplichten en zet auto-pauze uit.');
    expect(a.brief).toBe('Di 3 nov: 2:04 stilgestaan');
    expect(`${a.title}${a.effect}${a.why}`).not.toMatch(/[\u2013\u2014]/);
    expect(a.proposal!.changes).toHaveLength(1);
    expect(a.proposal!.changes[0]).toMatchObject({ plannedSessionId: 'hills', action: 'move', fromDate: '2026-11-07', toDate: '2026-11-07', templateId: 'tpl_test_run' });
  });

  it('applies as a replacement on the same row and day, locked by the Akkoord', () => {
    const a = retry()!;
    const lock = { by: 'proposal' as const, at: 'x' };
    const { sessions } = applyPlanChangeItems(a.proposal!.changes, plan(), undefined, lock);
    expect(sessions.find((s) => s.id === 'hills')).toMatchObject({ templateId: 'tpl_test_run', scheduledDate: '2026-11-07' });
    expect(sessions).toHaveLength(plan().length);
  });

  it('says how many stops when the standing still is short but frequent', () => {
    const a = retry({ logs: [testLog({ stops: 4, stoppedSec: 40 })] })!;
    expect(a.effect).toContain('had 4 keer stilstand');
  });

  it('stays quiet without much standing still', () => {
    expect(retry({ logs: [testLog({ stops: 3, stoppedSec: 60 })] })).toBeUndefined();
    expect(retry({ logs: [testLog({ stops: undefined, stoppedSec: undefined })] })).toBeUndefined();
  });

  it('speaks for a doubtful test that waits for an answer', () => {
    const earlier = { ...testLog({ stops: undefined, stoppedSec: undefined }), id: 'log-old', completedDate: '2026-10-13', completedAt: '2026-10-13T10:00:00Z', cardioData: { durationMinutes: 27, distanceKm: 5, source: 'manual' as const }, bestEffort: undefined, durationMinutes: 27 } as SessionLog;
    const slow = { ...testLog(), bestEffort: undefined, durationMinutes: 33, cardioData: { durationMinutes: 33, distanceKm: 5, source: 'manual' as const } } as SessionLog;
    const a = retry({ logs: [earlier, slow] })!;
    expect(a.effect).toContain('wacht nog op je antwoord');
    expect(a.id).toBe('retest:2026-11-03');
    // After "Telt mee" nothing waits and this test has no stops, so there is no advice.
    expect(retry({ logs: [earlier, slow], testJudgments: [{ logId: 'log-test', verdict: 'counts', date: '2026-11-04' }] })).toBeUndefined();
  });

  it('names the right reason and tip for a test that was unlikely fast or not faster than your runs (I-298)', () => {
    const run = (id: string, date: string, minutes: number) => ({ ...testLog(), id, templateId: 'tpl_easy_run', completedDate: date, completedAt: `${date}T10:00:00Z`, bestEffort: undefined, durationMinutes: minutes, cardioData: { durationMinutes: minutes, distanceKm: 5, source: 'manual' as const } }) as SessionLog;
    const runs = [run('r1', '2026-12-11', 30), run('r2', '2026-12-15', 31), run('r3', '2026-12-20', 32)];
    const test = (minutes: number) => ({ ...testLog(undefined, '2026-12-24'), bestEffort: undefined, durationMinutes: minutes, cardioData: { durationMinutes: minutes, distanceKm: 5, source: 'manual' as const } }) as SessionLog;
    const at = { asOf: '2026-12-25', plannedSessions: [planned('hills', 'tpl_hill_intervals', '2026-12-31', '2026-12-28')] };
    const fast = retry({ ...at, logs: [...runs, test(9)] })!;
    expect(fast.effect).toContain('onwaarschijnlijk snel');
    expect(JSON.stringify(fast)).toContain('Controleer de afstand en de tijd in je log.');
    const slow = retry({ ...at, logs: [...runs, test(40)] })!;
    expect(slow.effect).toContain('niet sneller dan je gewone lopen');
    expect(JSON.stringify(slow)).not.toContain('Controleer de afstand');
  });

  it('stays quiet when the last test is older than 21 days', () => {
    expect(retry({ asOf: '2026-11-25' })).toBeUndefined();
  });

  it('stays quiet when another test is already planned in the next 14 days', () => {
    expect(retry({ plannedSessions: [...plan(), planned('again', 'tpl_test_run', '2026-11-15', '2026-11-09')] })).toBeUndefined();
  });

  it('has no advice without a suitable day within 10 days or less than 3 days after the test', () => {
    expect(retry({ plannedSessions: plan().filter((s) => s.id !== 'hills' && s.id !== 'tempo') })).toBeUndefined();
    expect(retry({ plannedSessions: [planned('far', 'tpl_tempo_run', '2026-11-16', '2026-11-16')] })).toBeUndefined();
    expect(retry({ plannedSessions: [planned('close', 'tpl_tempo_run', '2026-11-05', '2026-11-02')] })).toBeUndefined();
  });

  it('skips a day when a long run follows the next day (the day after a test stays easy) and takes the next hard run', () => {
    const a = retry({ plannedSessions: [...plan(), planned('long', 'tpl_long_run', '2026-11-08', '2026-11-02')] })!;
    expect(a.proposal!.changes[0].plannedSessionId).toBe('tempo');
  });

  it('skips a day right after a heavy leg day and takes the next hard run', () => {
    const legs = planned('legs', 'tpl_lower_a', '2026-11-06', '2026-11-02');
    const a = retry({ plannedSessions: [...plan().filter((s) => s.id !== 'upper'), legs] })!;
    expect(a.proposal!.changes[0].plannedSessionId).toBe('tempo');
    expect(a.title).toContain('wo 11 november');
  });

  it('is not asked again after Liever niet for the same test, but a newer test may ask', () => {
    expect(retry({ respondedIds: new Set(['retest:2026-11-03']) })).toBeUndefined();
  });

  it('stays quiet when the setting is off, when ill, or in the taper of a race', () => {
    expect(retry({ newTestOnStops: false })).toBeUndefined();
    expect(retry({ illnessEpisodes: [{ id: 'i', kind: 'above_neck', startDate: '2026-11-03' }] })).toBeUndefined();
    expect(retry({ plannedSessions: [...plan(), planned('race', 'tpl_race', '2026-11-14', '2026-11-09')] })).toBeUndefined();
  });

  it('does not touch a session that is logged or skipped', () => {
    const skipped = plan().map((s) => (s.id === 'hills' ? { ...s, status: 'skipped' as const } : s));
    expect(retry({ plannedSessions: skipped })!.proposal!.changes[0].plannedSessionId).toBe('tempo');
  });
});

describe('TEST-RETRY: making room in an ordinary week', () => {
  const lockUser = { by: 'user' as const, at: '2026-10-27T08:00:00Z' };
  // Made-up standard week: a hard run on Saturday, the long run on Sunday and a heavy leg day on Thursday that you
  // locked.
  const normalWeek = (legsLock?: typeof lockUser): PlannedSession[] => [
    planned('upA', 'tpl_upper_a', '2026-11-04', '2026-11-02'),
    { ...planned('legs', 'tpl_lower_a', '2026-11-05', '2026-11-02'), lock: legsLock },
    planned('upB', 'tpl_upper_b', '2026-11-06', '2026-11-02'),
    planned('hills', 'tpl_hill_intervals', '2026-11-07', '2026-11-02'),
    planned('long', 'tpl_long_run', '2026-11-08', '2026-11-02'),
    planned('walk', 'tpl_herstel', '2026-11-09', '2026-11-09'),
    planned('upA2', 'tpl_upper_a', '2026-11-10', '2026-11-09'),
    planned('legs2', 'tpl_lower_a', '2026-11-11', '2026-11-09'),
    planned('easy', 'tpl_easy_run', '2026-11-12', '2026-11-09'),
    planned('upB2', 'tpl_upper_b', '2026-11-13', '2026-11-09'),
    planned('sprints', 'tpl_hills_descent', '2026-11-14', '2026-11-09'),
    planned('long2', 'tpl_long_run', '2026-11-15', '2026-11-09'),
  ];
  const week = (legsLock?: typeof lockUser, drop: string[] = []) => normalWeek(legsLock).filter((s) => !drop.includes(s.id));

  // The week after has a long run of its own, so the one of this Sunday drops instead of moving. That frees Sunday
  // for leg day A, after the test.
  it('gives a proposal for Saturday in an ordinary week: the long endurance run is dropped and Benen A of Thursday is named', () => {
    const a = retry({ plannedSessions: week(lockUser) })!;
    expect(a).toBeDefined();
    expect(a.title).toBe('Nieuwe testpoging op za 7 november');
    const ids = a.proposal!.changes.map((c) => c.plannedSessionId);
    expect(ids).toContain('hills');
    expect(a.proposal!.changes.find((c) => c.plannedSessionId === 'hills')).toMatchObject({ templateId: 'tpl_test_run' });
    const long = a.proposal!.changes.find((c) => c.plannedSessionId === 'long')!;
    expect(long).toMatchObject({ action: 'remove' });
    expect(long.plannedMinutes).toBeUndefined();
    expect(a.effect).toContain('Lange duurloop van zo 8 november vervalt. Je houdt de lange duurloop van zo 15 november in die week.');
    expect(a.proposal!.changes.find((c) => c.plannedSessionId === 'walk')).toBeUndefined();
    expect(a.proposal!.changes.find((c) => c.plannedSessionId === 'long2')).toBeUndefined();
    expect(a.effect).toContain('Benen A (zwaar) van do 5 november, die je zelf vastzette, gaat naar zo 8 november, na de test.');
    expect(a.effect).toContain('Kies een route zonder stoplichten en zet auto-pauze uit.');
    expect(`${a.title}${a.effect}${a.why}`).not.toMatch(/[\u2013\u2014]/);
    // The leg day that you locked moves only with "Akkoord" and is named; letting it go is the second choice.
    expect(a.proposal!.changes.find((c) => c.plannedSessionId === 'legs')).toMatchObject({ action: 'move', toDate: '2026-11-08' });
    expect(a.options?.some((o) => o.proposal.changes.some((c) => c.plannedSessionId === 'legs' && c.action === 'remove'))).toBe(true);
  });

  it('applies: the long endurance run is skipped, the one of the week after stays, Benen A is after the test', () => {
    const a = retry({ plannedSessions: week(lockUser) })!;
    const { sessions } = applyPlanChangeItems(a.proposal!.changes, week(lockUser), undefined, { by: 'proposal' as const, at: 'x' });
    expect(sessions.find((s) => s.id === 'long')!.status).toBe('skipped');
    expect(sessions.find((s) => s.id === 'long2')).toMatchObject({ scheduledDate: '2026-11-15', status: 'planned' });
    expect(sessions.find((s) => s.id === 'hills')).toMatchObject({ templateId: 'tpl_test_run', scheduledDate: '2026-11-07' });
    expect(sessions.find((s) => s.id === 'legs')!.scheduledDate).toBe('2026-11-08');
  });

  it('moves a leg day that is not fixed only to a day that gives no new advice', () => {
    const a = retry({ plannedSessions: week(undefined, ['upA2', 'legs2']) })!;
    const legs = a.proposal!.changes.find((c) => c.plannedSessionId === 'legs')!;
    const long = a.proposal!.changes.find((c) => c.plannedSessionId === 'long');
    // Leg day A goes to a day after the test and keeps 48 hours from the long run of the week after.
    expect(long).toMatchObject({ action: 'remove' });
    expect(['move', 'remove']).toContain(legs.action);
    if (legs.action === 'move') {
      expect(legs.toDate! >= '2026-11-07').toBe(true);
      expect(Math.abs(daysBetween(legs.toDate!, '2026-11-15'))).toBeGreaterThanOrEqual(2);
    }
  });

  it('without an own long endurance run in the week after, the long endurance run still moves to Monday 9 November', () => {
    const a = retry({ plannedSessions: week(undefined, ['upA2', 'legs2', 'long2']) })!;
    expect(a.proposal!.changes.find((c) => c.plannedSessionId === 'long')).toMatchObject({ action: 'move', toDate: '2026-11-09' });
  });

  it('moves a leg day to after the test when there is a day for it, in the same proposal', () => {
    const a = retry({ plannedSessions: week(undefined, ['upA2', 'legs2', 'walk', 'long']) })!;
    const legs = a.proposal!.changes.find((c) => c.plannedSessionId === 'legs')!;
    expect(legs).toMatchObject({ action: 'move', fromDate: '2026-11-05' });
    expect(legs.toDate! >= '2026-11-07').toBe(true);
    expect(a.effect).toContain('na de test');
  });

  it('stays at one item when it fits without extra changes', () => {
    const a = retry({ plannedSessions: week(undefined, ['legs', 'long']) })!;
    expect(a.proposal!.changes).toHaveLength(1);
  });

  it('never moves a logged session', () => {
    const doneLegs: SessionLog = { ...testLog(), id: 'log-legs', templateId: 'tpl_lower_a', plannedSessionId: 'legs', type: 'strength', completedDate: '2026-11-05', completedAt: '2026-11-05T10:00:00Z', bestEffort: undefined } as SessionLog;
    const a = retry({ plannedSessions: week(undefined), logs: [testLog(), doneLegs] });
    const ids = a?.proposal!.changes.map((c) => c.plannedSessionId) ?? [];
    expect(ids).not.toContain('legs');
  });

  it('never silently puts a long endurance run you fixed yourself on another day', () => {
    const locked = week(undefined, ['legs']).map((s) => (s.id === 'long' ? { ...s, lock: lockUser } : s));
    const a = retry({ plannedSessions: locked });
    expect(a?.proposal!.changes.map((c) => c.plannedSessionId) ?? []).not.toContain('long');
    expect(a?.proposal!.changes.find((c) => c.plannedSessionId === 'hills')).toBeUndefined();
  });
});

describe('TEST-RETRY: fixes after the review', () => {
  const lockUser = { by: 'user' as const, at: '2026-10-27T08:00:00Z' };
  const lockProposal = { by: 'proposal' as const, at: '2026-11-04T08:00:00Z' };
  const standard = (): PlannedSession[] => [
    planned('upA', 'tpl_upper_a', '2026-11-04', '2026-11-02'),
    { ...planned('legs', 'tpl_lower_a', '2026-11-05', '2026-11-02'), lock: lockUser },
    planned('upB', 'tpl_upper_b', '2026-11-06', '2026-11-02'),
    planned('hills', 'tpl_hill_intervals', '2026-11-07', '2026-11-02'),
    planned('long', 'tpl_long_run', '2026-11-08', '2026-11-02'),
    planned('walk', 'tpl_herstel', '2026-11-09', '2026-11-09'),
    planned('upA2', 'tpl_upper_a', '2026-11-10', '2026-11-09'),
  ];
  const ask = (over: Partial<AdviceInputs> = {}) => computeAdvice(inputs({ plannedSessions: standard(), ...over }));
  const retryOf = (over: Partial<AdviceInputs> = {}) => ask(over).find((a) => a.ruleId === 'TEST-RETRY');
  const period = (kind: LeavePeriod['kind'], startDate: string, endDate: string): LeavePeriod => ({ id: `p-${kind}`, kind, startDate, endDate });
  const touchesTest = (a: ReturnType<typeof retryOf>) => a?.proposal?.changes.find((c) => c.plannedSessionId === 'hills');

  it('simulation: after Akkoord no contradiction from TEST-MAKE-ROOM and no silent extra shift', () => {
    const a = retryOf()!;
    expect(a).toBeDefined();
    const applied = applyPlanChangeItems(a.proposal!.changes, standard(), undefined, lockProposal).sessions;
    const pass = planPass(applied, { today: '2026-11-04', logs: [testLog()], templates, program: null, blocks: [], restDay: 1, newId: () => 'new' });
    const strip = (list: PlannedSession[]) => list.map((x) => ({ id: x.id, t: x.templateId, d: x.scheduledDate, st: x.status })).sort((x, y) => x.id.localeCompare(y.id));
    expect(strip(pass.sessions)).toEqual(strip(applied));
    expect(pass.repairs).toEqual([]);
    const after = computeAdvice(inputs({ plannedSessions: pass.sessions }));
    expect(after.filter((x) => x.ruleId === 'TEST-MAKE-ROOM' || x.ruleId === 'TEST-INFLUENCE')).toEqual([]);
    expect(after.filter((x) => x.ruleId === 'TEST-RETRY')).toEqual([]);
  });

  it('names the leg day in the standard week that is dropped with Akkoord', () => {
    const a = retryOf()!;
    expect(a.effect).toContain('Benen A (zwaar) van do 5 november, die je zelf vastzette, laat je deze week gaan, zodat je benen zaterdag fris zijn.');
    expect(a.effect).toContain('De herstelwandeling van die dag vervalt.');
  });

  it('is no candidate when the legs do not get fresh even without the leg day', () => {
    const heavyLog = (date: string, id: string): SessionLog => ({ ...testLog(), id, templateId: 'tpl_lower_a', type: 'strength', completedDate: date, completedAt: `${date}T10:00:00Z`, durationMinutes: 60, bestEffort: undefined } as SessionLog);
    const a = retryOf({ logs: [testLog(), heavyLog('2026-11-04', 'g1'), heavyLog('2026-11-03', 'g2'), heavyLog('2026-11-02', 'g3')] });
    expect(touchesTest(a)).toBeUndefined();
  });

  it('skips days off, treks and light days, for the test day and for a shift', () => {
    const noTrain = retryOf({ leave: [period('no_training', '2026-11-09', '2026-11-09')] });
    expect(noTrain?.proposal?.changes.some((c) => c.action === 'move' && c.toDate === '2026-11-09' && c.plannedSessionId !== 'hills')).toBeFalsy();
    expect(touchesTest(retryOf({ leave: [period('no_training', '2026-11-07', '2026-11-07')] }))).toBeUndefined();
    const trek = retryOf({ leave: [period('trek', '2026-11-10', '2026-11-11')] });
    expect(trek?.proposal?.changes.some((c) => c.plannedSessionId === 'long' && ['2026-11-09', '2026-11-10', '2026-11-11'].includes(c.toDate ?? ''))).toBeFalsy();
    // Saturday is the light day before a trek that begins on Sunday.
    expect(touchesTest(retryOf({ leave: [period('trek', '2026-11-08', '2026-11-09')] }))).toBeUndefined();
  });

  it('does not take a hard run you fixed or moved as the test day', () => {
    expect(touchesTest(retryOf({ plannedSessions: standard().map((x) => (x.id === 'hills' ? { ...x, lock: lockUser } : x)) }))).toBeUndefined();
    expect(touchesTest(retryOf({ plannedSessions: standard().map((x) => (x.id === 'hills' ? { ...x, status: 'moved' as const } : x)) }))).toBeUndefined();
  });

  it('stays quiet when TEST-MAKE-ROOM already speaks about a test', () => {
    const list = ask({ plannedSessions: [...standard(), planned('missed', 'tpl_test_run', '2026-10-31', '2026-10-26')] });
    expect(list.some((x) => x.ruleId === 'TEST-MAKE-ROOM')).toBe(true);
    expect(list.some((x) => x.ruleId === 'TEST-RETRY')).toBe(false);
  });

  it('does not touch a leg day of today that the Benen voor card speaks about', () => {
    const today = [...standard().filter((x) => x.id !== 'upA' && x.id !== 'legs'), planned('todayLegs', 'tpl_lower_a', '2026-11-04', '2026-11-02')];
    const checkIns = [{ date: '2026-11-04', legs: 'spierpijn' as const, energy: 'gewoon' as const, sleep: 'goed' as const }];
    // The day after a hard test has a proposal of its own, which is already answered here.
    const own = new Set(['hard:log-test']);
    expect(retryOf({ plannedSessions: today, respondedIds: own })?.proposal?.changes.some((c) => c.plannedSessionId === 'todayLegs')).toBe(true);
    expect(retryOf({ plannedSessions: today, checkIns, legEase: 'voorstel' })?.proposal?.changes.some((c) => c.plannedSessionId === 'todayLegs')).toBeFalsy();
  });

  it('checks the day budget for the test run on the test day', () => {
    const budget = { saturday: { preferredMinutes: 30, softFlexMinutes: 0, hardMaximumMinutes: 30 } } as AdviceInputs['dailyTimeBudget'];
    const crowded = [...standard(), planned('extraUpper', 'tpl_upper_b', '2026-11-07', '2026-11-02')];
    expect(touchesTest(retryOf({ plannedSessions: crowded, dailyTimeBudget: budget }))).toBeUndefined();
  });

  it('calculates the day budget of the moved long endurance run with its short length', () => {
    const full = templates.find((t) => t.id === 'tpl_long_run')!.durationVariants.full;
    const generous = { monday: { preferredMinutes: 60, softFlexMinutes: 0, hardMaximumMinutes: 60 } } as AdviceInputs['dailyTimeBudget'];
    expect(full).toBeGreaterThan(60);
    const a = retryOf({ plannedSessions: standard().filter((x) => x.id !== 'walk'), dailyTimeBudget: generous });
    expect(a?.proposal?.changes.find((c) => c.plannedSessionId === 'long')).toMatchObject({ toDate: '2026-11-09' });
  });

  it('recognises a test or race by the role, not by fixed ids', () => {
    const renamed = templates.map((t) => (t.id === 'tpl_race' ? { ...t, id: 'tpl_eigen_wedstrijd' } : t));
    const withRace = [...standard(), planned('race', 'tpl_eigen_wedstrijd', '2026-11-14', '2026-11-09')];
    expect(retryOf({ plannedSessions: withRace, templates: renamed })).toBeUndefined();
  });
});

describe('TEST-RETRY next to the morning check', () => {
  it('does not turn a hard run into a test when the morning check already moves it', () => {
    // The test was on the 25th, the hills are tomorrow and the legs are sore this morning, so the morning check
    // moves the hills.
    const hillsTomorrow = [planned('hills', 'tpl_hill_intervals', '2026-11-05', '2026-11-02'), planned('upper', 'tpl_upper_b', '2026-11-06', '2026-11-02')];
    const sore = [{ date: '2026-11-04', legs: 'spierpijn' as const, energy: 'gewoon' as const, sleep: 'goed' as const }];
    const all = computeAdvice(inputs({ logs: [testLog({}, '2026-11-01')], plannedSessions: hillsTomorrow, checkIns: sore }));
    const touches = (rule: string) => all.filter((a) => a.ruleId === rule).flatMap((a) => [a.proposal, ...(a.options ?? []).map((o) => o.proposal)]).flatMap((p) => p?.changes ?? []).map((c) => c.plannedSessionId);
    expect(touches('MORNING-CHECK')).toContain('hills');
    expect(touches('TEST-RETRY')).not.toContain('hills');
  });
});
