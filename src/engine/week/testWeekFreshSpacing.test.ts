// "Fresh legs for the test" and "enough room between heavy days" can work against each other: the week check shortens
// Benen A before the test, and the race block could take that for an old swap and put it back full a day later, in
// turns on every run. The planner picks one solution that meets both rules and keeps it, and what cannot be solved
// stays a concern in Week.
import { describe, it, expect, afterEach } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { planPass, type PlanPassContext } from '../planning/planPass';
import { applyRaceBlocks } from '../running/raceBlock';
import { setFreshnessContext } from '../planning/scheduler';
import { validateWeeks, type CheckInput } from './weekValidator';
import { repairWeeks } from './weekRepair';
import { weekConcerns } from './weekConcerns';
import { planWeekFix } from './weekFixProposal';
import { applyPlanChangeItems } from '../planning/proposalEngine';

const { templates, program } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const MONDAY = '2026-10-26';
const TODAY = MONDAY;
// Rest day on Monday, then Benen A, Bovenlichaam A, Bovenlichaam B, hills, an easy run and the long run.
const DAYS = ['tpl_herstel', 'tpl_lower_a', 'tpl_upper_a', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_easy_run', 'tpl_long_run'];
// The test run on Tuesday the 3rd, placed by you.
const TEST_ID = '7-1';

function plan(withLogs: boolean) {
  const sessions: PlannedSession[] = [];
  const logs: SessionLog[] = [];
  for (const w of [-14, -7, 0, 7, 14]) DAYS.forEach((templateId, i) => {
    const date = addDays(MONDAY, w + i);
    const id = `${w}-${i}`;
    sessions.push({ id, templateId, scheduledDate: date, weekStartDate: addDays(MONDAY, w), status: 'planned', order: i });
    if (withLogs && date < TODAY) logs.push({ id: `log-${id}`, plannedSessionId: id, templateId, type: byId.get(templateId)!.type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 60, rpe: 7, source: 'manual' } as SessionLog);
  });
  const list = sessions.map((s) => (s.id === TEST_ID ? { ...s, templateId: 'tpl_test_run', lock: { by: 'user' as const, at: '2026-10-20T08:00:00Z' } } : s));
  return { list, logs };
}
const ctxOf = (logs: SessionLog[]): PlanPassContext => ({ today: TODAY, logs, templates, program, blocks: [], restDay: 1, goalDay: '2027-08-01', newId: () => 'nieuw' });
const checkOf = (sessions: PlannedSession[], logs: SessionLog[]): CheckInput => ({ sessions, logs, templates, today: TODAY, restDay: 1, goalDay: '2027-08-01' });
// Rows that the run touched and that ended exactly as they were, so moved back and forth.
const backAndForth = (before: PlannedSession[], after: PlannedSession[], repaired: string[]) => {
  const now = new Map(after.map((s) => [s.id, s]));
  return [...new Set(repaired)].filter((id) => { const was = before.find((s) => s.id === id); return !!was && JSON.stringify(was) === JSON.stringify(now.get(id)); });
};

afterEach(() => setFreshnessContext(undefined));

const contexts = [
  ['zonder frisheidscontext', () => setFreshnessContext(undefined)],
  ['met frisheidscontext zoals de app', () => setFreshnessContext({ today: TODAY, bodyKg: 75, minutesOf: (_s, t) => t.durationVariants.full })],
] as const;

describe.each(contexts)('test week with fresh legs and space between heavy days (%s)', (_name, setup) => {
  it('chooses one solution that meets both rules: Benen A short on its own Tuesday', () => {
    setup();
    const { list, logs } = plan(true);
    const pass = planPass(list, ctxOf(logs));
    const legs = pass.sessions.find((s) => s.id === '0-1')!;
    expect(legs).toMatchObject({ scheduledDate: '2026-10-27', plannedMinutes: byId.get('tpl_lower_a')!.durationVariants.short });
    const left = validateWeeks(checkOf(pass.sessions, logs)).map((f) => f.rule);
    expect(left).not.toContain('TEST-FRESH');
    expect(left).not.toContain('LEG-SPACING');
  });

  it('moves nothing back and forth within one round', () => {
    setup();
    const { list, logs } = plan(true);
    const pass = planPass(list, ctxOf(logs));
    expect(backAndForth(list, pass.sessions, pass.repairs.map((r) => r.sessionId))).toEqual([]);
    // Every training is moved or shortened at most once.
    const perSession = new Map<string, number>();
    for (const r of pass.repairs) perSession.set(r.sessionId, (perSession.get(r.sessionId) ?? 0) + 1);
    expect([...perSession.values()].every((n) => n === 1)).toBe(true);
  });

  it('a second round changes nothing', () => {
    setup();
    const { list, logs } = plan(true);
    const first = planPass(list, ctxOf(logs));
    const second = planPass(first.sessions, ctxOf(logs));
    expect(second.repairs).toEqual([]);
    expect(second.sessions).toEqual(first.sessions);
  });
});

describe('the race block leaves a short leg day before a test', () => {
  it('the leg day that the week check made short for the test does not go back to Wednesday', () => {
    const { list, logs } = plan(true);
    const repaired = repairWeeks(checkOf(list, logs)).sessions;
    const logged = new Set(logs.map((l) => l.plannedSessionId));
    const open = repaired.filter((s) => s.scheduledDate >= TODAY && !logged.has(s.id));
    const race = applyRaceBlocks(open, [], templates, () => 'nieuw', program, repaired);
    expect(race.update.find((u) => u.id === '0-1')).toBeUndefined();
    expect(race.update.find((u) => u.id === '0-2')).toBeUndefined();
  });

  it('an old swap without a test in the week after does still go back', () => {
    // Benen A short on Tuesday and Bovenlichaam A on Wednesday, with the test only 9 days after that Wednesday.
    const week = DAYS.map((templateId, i): PlannedSession => ({ id: `w-${i}`, templateId, scheduledDate: addDays(MONDAY, i), weekStartDate: MONDAY, status: 'planned', order: i }));
    const swapped = week.map((s) => (s.templateId === 'tpl_lower_a' ? { ...s, plannedMinutes: 45 } : s));
    const test: PlannedSession = { id: 'test', templateId: 'tpl_test_run', scheduledDate: '2026-11-06', weekStartDate: mondayOfWeek('2026-11-06'), status: 'planned', order: 0 };
    const race = applyRaceBlocks([...swapped, test], [], templates, () => 'nieuw', program);
    expect(race.update).toContainEqual(expect.objectContaining({ id: 'w-1', scheduledDate: '2026-10-28' }));
    expect(race.update.find((u) => u.id === 'w-1')?.plannedMinutes).toBeUndefined();
  });

  it('a test that you skipped does not hold back the old swap', () => {
    const week = DAYS.map((templateId, i): PlannedSession => ({ id: `w-${i}`, templateId, scheduledDate: addDays(MONDAY, i), weekStartDate: MONDAY, status: 'planned', order: i }));
    const swapped = week.map((s) => (s.templateId === 'tpl_lower_a' ? { ...s, plannedMinutes: 45 } : s));
    const test: PlannedSession = { id: 'test', templateId: 'tpl_test_run', scheduledDate: '2026-11-03', weekStartDate: mondayOfWeek('2026-11-03'), status: 'skipped', order: 0 };
    const race = applyRaceBlocks([...swapped, test], [], templates, () => 'nieuw', program);
    expect(race.update).toContainEqual(expect.objectContaining({ id: 'w-1', scheduledDate: '2026-10-28' }));
  });
});

describe('what the planner cannot solve itself stays a concern in Week with a proposal', () => {
  // Without logs and with the freshness context of the app, a short leg day does not help enough, because the long run
  // of Sunday and the hills of Friday weigh too. The planner does not touch the test that you placed.
  const setup = () => {
    setFreshnessContext({ today: TODAY, bodyKg: 75, minutesOf: (_s, t) => t.durationVariants.full });
    const { list, logs } = plan(false);
    return { pass: planPass(list, ctxOf(logs)), logs };
  };

  it('the round leaves it and a second round stays silent', () => {
    const { pass, logs } = setup();
    expect(pass.remaining.map((f) => f.rule)).toContain('TEST-FRESH');
    expect(pass.sessions.find((s) => s.id === TEST_ID)!.scheduledDate).toBe('2026-11-03');
    expect(planPass(pass.sessions, ctxOf(logs)).repairs).toEqual([]);
  });

  it('Week reports the test and proposes to do it a day later, with Akkoord', () => {
    const { pass, logs } = setup();
    const input = checkOf(pass.sessions, logs);
    const fresh = weekConcerns(input, '2026-11-02').find((c) => c.rule === 'TEST-FRESH')!;
    expect(fresh).toBeDefined();
    const advice = planWeekFix(input, fresh, '2026-11-02')!;
    expect(advice.proposal!.changes).toEqual([
      expect.objectContaining({ plannedSessionId: TEST_ID, action: 'move', fromDate: '2026-11-03', toDate: '2026-11-04' }),
      expect.objectContaining({ plannedSessionId: '7-2', action: 'move', fromDate: '2026-11-04', toDate: '2026-11-03' }),
    ]);
    expect(advice.effect).toBe('Testloop 5 km gaat van dinsdag 3 naar woensdag 4. Bovenlichaam A gaat van woensdag 4 naar dinsdag 3.');
  });

  it('after Akkoord the legs are fresh, and the round puts nothing back', () => {
    const { pass, logs } = setup();
    const input = checkOf(pass.sessions, logs);
    const fresh = weekConcerns(input, '2026-11-02').find((c) => c.rule === 'TEST-FRESH')!;
    const advice = planWeekFix(input, fresh, '2026-11-02')!;
    const accepted = applyPlanChangeItems(advice.proposal!.changes, pass.sessions, () => 'nieuw', { by: 'proposal', at: '2026-11-01T08:00:00Z' }).sessions;
    const after = planPass(accepted, ctxOf(logs));
    expect(after.repairs).toEqual([]);
    expect(after.sessions.find((s) => s.id === TEST_ID)!.scheduledDate).toBe('2026-11-04');
    expect(validateWeeks({ ...checkOf(after.sessions, logs), reportYours: true }, new Set(['2026-11-02'])).map((f) => f.rule)).not.toContain('TEST-FRESH');
  });

  it('a race never moves, not via a proposal either', () => {
    const { pass, logs } = setup();
    const withRace = pass.sessions.map((s) => (s.id === TEST_ID ? { ...s, templateId: 'tpl_race' } : s));
    const input = checkOf(withRace, logs);
    const fresh = weekConcerns(input, '2026-11-02').find((c) => c.rule === 'TEST-FRESH');
    expect(fresh).toBeDefined();
    const advice = planWeekFix(input, fresh!, '2026-11-02');
    expect(advice?.proposal?.changes.some((c) => c.plannedSessionId === TEST_ID) ?? false).toBe(false);
  });
});
