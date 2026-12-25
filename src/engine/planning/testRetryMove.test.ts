import { describe, it, expect, afterEach } from 'vitest';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { applyPlanChangeItems } from './proposalEngine';
import { planPass } from './planPass';
import { setFreshnessContext } from './scheduler';
import { moveLegNote } from '../body/legDayEase';
import type { PlannedSession, SessionLog } from '../../models/training';

const { templates } = buildDefaultProgramData();
const lockUser = { by: 'user' as const, at: '2026-10-27T08:00:00Z' };
const lockProposal = { by: 'proposal' as const, at: '2026-11-04T08:00:00Z' };

// Made-up test of a Tuesday with 124 seconds of standing still in 4 stops.
const testLog = (): SessionLog => ({
  id: 'log-test', templateId: 'tpl_test_run', type: 'cardio', completedDate: '2026-11-03', completedAt: '2026-11-03T10:00:00Z', variant: 'full', durationMinutes: 38, rpe: 9, source: 'manual',
  cardioData: { durationMinutes: 38, distanceKm: 6.1, source: 'manual' },
  bestEffort: { km: 5, minutes: 27.25, wholeKm: 6.1, wholeMinutes: 38, accepted: true, v: 2, stops: 4, stoppedSec: 124 },
} as SessionLog);
const planned = (id: string, templateId: string, scheduledDate: string, weekStartDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate, status: 'planned', order: 0 });
const inputs = (plannedSessions: PlannedSession[], over: Partial<AdviceInputs> = {}): AdviceInputs => ({
  logs: [testLog()], plannedSessions, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-04', ...over,
});
const retryOf = (sessions: PlannedSession[], over: Partial<AdviceInputs> = {}) => computeAdvice(inputs(sessions, over)).find((a) => a.ruleId === 'TEST-RETRY');

// A standard week that begins on a Wednesday, with the rest day on Monday.
const standard = (legsLock?: typeof lockUser): PlannedSession[] => [
  planned('upA', 'tpl_upper_a', '2026-11-04', '2026-11-02'),
  { ...planned('legs', 'tpl_lower_a', '2026-11-05', '2026-11-02'), lock: legsLock },
  planned('upB', 'tpl_upper_b', '2026-11-06', '2026-11-02'),
  planned('hills', 'tpl_hill_intervals', '2026-11-07', '2026-11-02'),
  planned('long', 'tpl_long_run', '2026-11-08', '2026-11-02'),
  planned('walk', 'tpl_herstel', '2026-11-09', '2026-11-09'),
  planned('upA2', 'tpl_upper_a', '2026-11-10', '2026-11-09'),
  planned('legs2', 'tpl_lower_a', '2026-11-11', '2026-11-09'),
];

afterEach(() => setFreshnessContext(undefined));

// Sunday is empty, so leg day A can go there.
const sundayFree = (legsLock?: typeof lockUser) => standard(legsLock).filter((x) => !['long', 'walk', 'upA2', 'legs2'].includes(x.id));
const strip = (list: PlannedSession[]) => list.map((x) => ({ id: x.id, t: x.templateId, d: x.scheduledDate, st: x.status })).sort((x, y) => x.id.localeCompare(y.id));

const contexts = [
  ['zonder frisheidscontext', () => setFreshnessContext(undefined)],
  ['met frisheidscontext zoals de app', () => setFreshnessContext({ today: '2026-11-04', bodyKg: 75, minutesOf: (_s, t) => t.durationVariants.full })],
] as const;

describe('TEST-RETRY: move first, only then drop', () => {
  it('moves a leg day of the system to after the test instead of dropping it', () => {
    const a = retryOf(sundayFree())!;
    const legs = a.proposal!.changes.find((c) => c.plannedSessionId === 'legs')!;
    expect(legs).toMatchObject({ action: 'move', fromDate: '2026-11-05', toDate: '2026-11-08' });
    expect(a.proposal!.changes.some((c) => c.action === 'remove')).toBe(false);
    expect(a.effect).toContain('Benen A (zwaar) van do 5 november gaat naar zo 8 november, na de test.');
    expect(a.effect).not.toContain('laat je');
    expect(a.options).toBeUndefined();
  });

  it('first offers a move for a leg day you fixed, by name, and dropping it as the second option', () => {
    const a = retryOf(sundayFree(lockUser))!;
    expect(a.proposal!.changes.find((c) => c.plannedSessionId === 'legs')).toMatchObject({ action: 'move', toDate: '2026-11-08' });
    expect(a.effect).toContain('Benen A (zwaar) van do 5 november, die je zelf vastzette, gaat naar zo 8 november, na de test.');
    expect(a.options).toHaveLength(2);
    expect(a.options![0].proposal.changes.find((c) => c.plannedSessionId === 'legs')!.action).toBe('move');
    expect(a.options![1].proposal.changes.find((c) => c.plannedSessionId === 'legs')!.action).toBe('remove');
    expect(a.options![1].effect).toContain('Benen A (zwaar) van do 5 november, die je zelf vastzette, laat je deze week gaan, zodat je benen zaterdag fris zijn.');
    expect(`${a.effect}${a.options![1].effect}`).not.toMatch(/[\u2013\u2014]/);
  });

  it('drops a fixed leg day only when it can go nowhere, and weighs it heavier than a system day', () => {
    const stuck = retryOf(standard(lockUser))!;
    expect(stuck.proposal!.changes.find((c) => c.plannedSessionId === 'legs')!.action).toBe('remove');
    expect(stuck.options).toBeUndefined();
  });

  for (const [name, setContext] of contexts) {
    for (const [lockName, legsLock, sessions] of [['zonder lock', undefined, standard], ['met lock op Benen A', lockUser, standard], ['met een lege zondag', undefined, sundayFree], ['met een lege zondag en lock', lockUser, sundayFree]] as const) {
      it(`simulation ${name}, ${lockName}: after Akkoord no TEST-MAKE-ROOM and no extra fix`, () => {
        setContext();
        const a = retryOf(sessions(legsLock))!;
        expect(a).toBeDefined();
        const applied = applyPlanChangeItems(a.proposal!.changes, sessions(legsLock), undefined, lockProposal).sessions;
        const pass = planPass(applied, { today: '2026-11-04', logs: [testLog()], templates, program: null, blocks: [], restDay: 1, newId: () => 'new' });
        expect(strip(pass.sessions)).toEqual(strip(applied));
        expect(pass.repairs).toEqual([]);
        const after = computeAdvice(inputs(pass.sessions));
        expect(after.filter((x) => x.ruleId === 'TEST-MAKE-ROOM' || x.ruleId === 'TEST-INFLUENCE' || x.ruleId === 'TEST-RETRY')).toEqual([]);
      });
    }
  }

  it('does not touch a session that is already in another proposal', () => {
    const sessions = [...standard().filter((x) => x.id !== 'upA' && x.id !== 'legs'), planned('todayLegs', 'tpl_lower_a', '2026-11-04', '2026-11-02')];
    // A test has its own rest and gives no advice after a hard session, so the other proposal comes from a hard run
    // this morning.
    const hardRun: SessionLog = { id: 'log-hard', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2026-11-04', completedAt: '2026-11-04T07:00:00Z', variant: 'full', durationMinutes: 40, rpe: 8, source: 'manual' };
    const all = computeAdvice(inputs(sessions, { logs: [testLog(), hardRun] }));
    const other = all.find((x) => x.ruleId === 'HARD-THEN-SPACE')!;
    expect(other.proposal!.changes.some((c) => c.plannedSessionId === 'todayLegs')).toBe(true);
    const retry = all.find((x) => x.ruleId === 'TEST-RETRY');
    expect(other.relatedLogId).toBe('log-hard');
    expect(retry?.proposal?.changes.some((c) => c.plannedSessionId === 'todayLegs')).toBeFalsy();
  });
});

describe('the quiet leg line in the proposal sheet works from the final state', () => {
  it('says nothing about the test day when the proposal itself makes the legs fresh', () => {
    const a = retryOf(standard())!;
    const applied = planPass(applyPlanChangeItems(a.proposal!.changes, standard(), undefined, lockProposal).sessions, { today: '2026-11-04', logs: [testLog()], templates, program: null, blocks: [], restDay: 1, newId: () => 'new' }).sessions;
    const deps = (plannedSessions: PlannedSession[]) => ({ logs: [testLog()], plannedSessions, templates, program: null, bodyKg: 75, today: '2026-11-04', minutesOf: (_s: PlannedSession, t: { durationVariants: { full: number } }) => t.durationVariants.full, injuries: [], checkIns: [] });
    // On the plan of now leg day A is still there with a heavy day after it. In the end state the day holds the
    // test itself.
    expect(moveLegNote({ sessionId: 'hills', toDate: '2026-11-07', deps: deps(applied) as never, mode: 'voorstel' })).toBeUndefined();
  });
});
