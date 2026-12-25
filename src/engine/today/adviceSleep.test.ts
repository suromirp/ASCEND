import { describe, expect, it } from 'vitest';
import { computeAdvice, type AdviceInputs } from './adviceEngine';
import { sleepAdvice, sleepAdviceQuiet } from './adviceSleep';
import { sleepPattern } from '../body/sleepPattern';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { layoutPhasesForGoal, PHASE_BASE } from '../planning/programLayout';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { RecoveryMetric } from '../../models/metrics';
import type { Advice } from './adviceShared';

// All numbers are made up.
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const START = '2026-09-28';
const program: Program = { id: 'p', name: 'P', startDate: START, phases: layoutPhasesForGoal(START, '2027-08-01', { [PHASE_BASE]: 4 })! };
const MON = '2026-11-02';
const day = (n: number) => addDays(MON, n);
const row = (templateId: string, d: number, over: Partial<PlannedSession> = {}): PlannedSession =>
  ({ id: `${templateId}@${d}`, templateId, scheduledDate: day(d), weekStartDate: MON, status: 'planned', order: d, ...over });
const week = () => [row('tpl_herstel', 0), row('tpl_easy_run', 1), row('tpl_tempo_run', 3), row('tpl_long_run', 6)];
const pattern = (minutes: (i: number) => number, today = MON) =>
  sleepPattern({ today, metrics: Array.from({ length: 14 }, (_, i) => ({ id: `n${i}`, date: addDays(today, -i), sleepMinutes: minutes(i), source: 'garmin' } as RecoveryMetric)) });
const short = { pattern: pattern(() => 370), quiet: false };
const inputs = (over: Partial<AdviceInputs> = {}): AdviceInputs => ({
  logs: [], plannedSessions: week(), templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: MON, restDay: 1, sleep: short, ...over,
});
const only = (over: Partial<AdviceInputs> = {}, others: Advice[] = []) => sleepAdvice(inputs(over), byId, others)[0];

describe('SLEEP-PATTERN: the proposal', () => {
  it('makes the hard run of the week easy, on the same day and as long', () => {
    const a = only()!;
    expect(a.effect).toMatch(/^Je sliep de laatste twee weken gemiddeld 6 u 10\. Met Akkoord wordt je tempo.* van do 5 november een .* van \d+ minuten\. De rest van je week blijft staan\.$/);
    expect(a.proposal!.changes).toHaveLength(1);
    const { sessions } = applyPlanChangeItems(a.proposal!.changes, week(), undefined, { by: 'proposal', at: 'x' });
    const changed = sessions.find((s) => s.id === 'tpl_tempo_run@3')!;
    expect(changed).toMatchObject({ templateId: 'tpl_easy_run', scheduledDate: day(3), plannedMinutes: a.proposal!.changes[0].plannedMinutes });
    expect(sessions.filter((s) => s.id !== changed.id)).toEqual(week().filter((s) => s.id !== changed.id));
    expect(`${a.title}${a.effect}${a.why}`).not.toMatch(/[\u2013\u2014]/);
  });

  it('names the short nights when the average is enough', () => {
    expect(only({ sleep: { pattern: pattern((i) => (i < 4 ? 340 : 480)), quiet: false } })!.effect).toContain('Je sliep de laatste week 4 nachten korter dan 6 uur.');
  });

  const base = inputs;
  it('is in the list of today, and without sleep data that list is what it was', () => {
    // Four ordinary weeks behind you, so there is no return after a break.
    const logs = Array.from({ length: 28 }, (_, i) => i + 1).filter((i) => i % 2 === 1).map((i) => ({ id: `l${i}`, templateId: i % 14 === 1 ? 'tpl_long_run' : 'tpl_easy_run', type: 'cardio', completedDate: addDays(MON, -i), completedAt: `${addDays(MON, -i)}T10:00:00Z`, variant: 'full', durationMinutes: 50, rpe: 4, source: 'manual' } as SessionLog));
    const inputs = (over: Partial<AdviceInputs> = {}) => base({ logs, ...over });
    expect(computeAdvice(inputs()).map((a) => a.ruleId)).toContain('SLEEP-PATTERN');
    const without = computeAdvice(inputs({ sleep: undefined })).map((a) => a.id);
    expect(computeAdvice(inputs({ sleep: { pattern: pattern(() => 460), quiet: false } })).map((a) => a.id)).toEqual(without);
    expect(computeAdvice(inputs()).map((a) => a.id).filter((id) => !id.startsWith('sleep:'))).toEqual(without);
  });
});

describe('SLEEP-PATTERN: when it is silent', () => {
  it('a return after a break goes first, and nothing extra is asked during short sleep', () => {
    const list = computeAdvice(inputs()).map((a) => a.ruleId);
    expect(list).toContain('REENTRY');
    expect(list).not.toContain('SLEEP-PATTERN');
  });

  it('one or a few short nights, or an answer that still holds', () => {
    expect(only({ sleep: { pattern: pattern((i) => (i < 2 ? 300 : 460)), quiet: false } })).toBeUndefined();
    expect(only({ sleep: { ...short, quiet: true } })).toBeUndefined();
  });

  it('a test this week, a race within two weeks, ill, a holiday, a return after a break', () => {
    expect(only({ plannedSessions: [...week(), row('tpl_test_run', 5)] })).toBeUndefined();
    expect(only({ raceGoals: [{ raceDate: day(16) }] as AdviceInputs['raceGoals'] })).toBeUndefined();
    expect(only({ raceGoals: [{ raceDate: day(25) }] as AdviceInputs['raceGoals'] })).toBeDefined();
    expect(only({ illnessEpisodes: [{ id: 'i', startDate: MON, kind: 'fever' } as never] })).toBeUndefined();
    expect(only({ leave: [{ id: 'l', kind: 'no_training', startDate: day(2), endDate: day(4) } as never] })).toBeUndefined();
  });

  it('a kind you chose or a fixed appointment', () => {
    const own = (over: Partial<PlannedSession>) => week().map((s) => (s.templateId === 'tpl_tempo_run' ? { ...s, ...over } : s));
    expect(only({ plannedSessions: own({ fixed: true } as unknown as Partial<PlannedSession>) })).toBeUndefined();
    expect(only({ plannedSessions: own({ kindFrom: 'tpl_easy_run' } as unknown as Partial<PlannedSession>) })).toBeUndefined();
  });

  it('another open proposal for these days goes first', () => {
    const other = { ruleId: 'X', proposal: { changes: [{ action: 'move', plannedSessionId: 'tpl_long_run@6' }] } } as unknown as Advice;
    expect(only({}, [other])).toBeUndefined();
    const later = { ruleId: 'X', proposal: { changes: [{ action: 'move', fromDate: day(20), toDate: day(21) }] } } as unknown as Advice;
    expect(only({}, [later])).toBeDefined();
  });

  it('in the evening the run of today stays', () => {
    const at = { asOf: day(3), sleep: { pattern: pattern(() => 370, day(3)), quiet: false } };
    expect(only(at)).toBeDefined();
    expect(only({ ...at, placeFrom: day(4) })).toBeUndefined();
  });
});

it('quiet for two weeks after Akkoord and four after Liever niet', () => {
  const answered = (response: string, daysAgo: number) => sleepAdviceQuiet({ 'sleep:x': { response, at: `${addDays(MON, -daysAgo)}T10:00:00Z` }, 'other:x': { response: 'declined', at: `${MON}T10:00:00Z` } }, MON);
  expect([answered('accepted', 13), answered('accepted', 14), answered('declined', 27), answered('declined', 28)]).toEqual([true, false, true, false]);
  expect(sleepAdviceQuiet({}, MON)).toBe(false);
});
