// A text about the plan must name the same numbers as Week. Made-up data.
import { describe, it, expect, afterEach } from 'vitest';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { withWeekRepeated } from '../week/repeatWeek';
import { PHASE_BASE, layoutPhasesForGoal } from './programLayout';
import { resolveEffectiveFullDuration, setRecentSessionMaxima, recentSessionMaxima } from './substitutions';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog } from '../../models/training';

const { templates } = buildDefaultProgramData();
const longRun = templates.find((t) => t.id === 'tpl_long_run')!;

// Four weeks of basis, and then the weeks 1 to 3 of the next phase from `W1` on.
const START = '2026-10-05';
const program: Program = { id: 'p', name: 'P', startDate: START, phases: layoutPhasesForGoal(START, '2027-08-01', { [PHASE_BASE]: 4 })! };
const W1 = '2026-11-02';
const W2 = '2026-11-09';
const W3 = '2026-11-16';
const DAYS: [string, number][] = [['tpl_herstel', 0], ['tpl_upper_a', 1], ['tpl_easy_run', 3], ['tpl_hill_intervals', 5], ['tpl_long_run', 6]];
const weekOf = (monday: string): PlannedSession[] => DAYS.map(([templateId, d], i) => ({
  id: `${monday}-${templateId}`, templateId, scheduledDate: addDays(monday, d), weekStartDate: monday, status: 'planned' as const, order: i,
}));
const planned = [W1, W2, W3].flatMap(weekOf);
const logOf = (monday: string, templateId: string, minutes = 50): SessionLog => {
  const s = planned.find((p) => p.id === `${monday}-${templateId}`)!;
  return { id: `log-${s.id}`, plannedSessionId: s.id, templateId, type: templateId === 'tpl_upper_a' ? 'strength' : 'cardio', completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual' };
};
const adviceInputs = (logs: SessionLog[], asOf: string, over: Partial<AdviceInputs> = {}): AdviceInputs => ({
  logs, plannedSessions: planned, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf, ...over,
});
// The sentence names two numbers, or one when the minutes stay the same.
const promised = (effect: string) => {
  const m = /wordt deze week (\d+) minuten in plaats van (\d+) minuten/.exec(effect);
  if (m) return { to: Number(m[1]), from: Number(m[2]) };
  const same = /blijft deze week (\d+) minuten/.exec(effect);
  return same ? { to: Number(same[1]), from: Number(same[1]) } : undefined;
};
// What Week shows for the long run of that week, now and after "Akkoord".
const weekShows = (monday: string) => {
  const date = addDays(monday, 6);
  return { from: resolveEffectiveFullDuration(longRun, date, program), to: resolveEffectiveFullDuration(longRun, date, withWeekRepeated(program, monday, true)) };
};

describe('symptom C: the minutes in "Deze week nog een keer?" against Week', () => {
  afterEach(() => setRecentSessionMaxima({ asOf: '', minutesByTemplate: {} }));

  it('without the 110% brake the proposal names the same minutes as Week', () => {
    // Last week only the upper body was done and there was no run in 30 days, so there is no cap.
    const logs = [logOf(W1, 'tpl_upper_a')];
    setRecentSessionMaxima(recentSessionMaxima(logs, W2));
    const a = computeAdvice(adviceInputs(logs, W2)).find((x) => x.ruleId === 'REPEAT-WEEK')!;
    expect(a.title).toBe('Deze week nog een keer?');
    expect(promised(a.effect)).toEqual(weekShows(W2));
  });

  it('symptom C: with the 110% brake the proposal names the minutes Week shows, now and after Akkoord', () => {
    // Week 1 was done with a long run of 45 minutes and week 2 only the upper body. The cap of 110% then holds the
    // long run of week 3 at 50 minutes, with or without repeating the week, so the proposal must say that number
    // and not the bare step of the plan.
    const logs = [logOf(W1, 'tpl_upper_a'), logOf(W1, 'tpl_easy_run'), logOf(W1, 'tpl_hill_intervals'), logOf(W1, 'tpl_long_run', 45), logOf(W2, 'tpl_upper_a')];
    setRecentSessionMaxima(recentSessionMaxima(logs, W3));
    const a = computeAdvice(adviceInputs(logs, W3)).find((x) => x.ruleId === 'REPEAT-WEEK')!;
    expect(a).toBeDefined();
    expect(weekShows(W3)).toEqual({ from: 50, to: 50 });
    expect(promised(a.effect)).toEqual(weekShows(W3));
    expect(a.effect).toContain('Je lange duurloop blijft deze week 50 minuten.');
    expect(a.effect).not.toContain('minuten in plaats van');
  });
});

// A 5 km test on Tuesday with RPE 9 and long stops; today is Wednesday.
const testLog: SessionLog = {
  id: 'log-test', templateId: 'tpl_test_run', type: 'cardio', completedDate: '2026-11-03', completedAt: '2026-11-03T10:00:00Z', variant: 'full', durationMinutes: 38, rpe: 9, source: 'manual',
  cardioData: { durationMinutes: 38, distanceKm: 6.1, source: 'manual' },
  bestEffort: { km: 5, minutes: 27.25, wholeKm: 6.1, wholeMinutes: 38, accepted: true, v: 2, stops: 5, stoppedSec: 124 },
} as SessionLog;
const row = (id: string, templateId: string, scheduledDate: string, weekStartDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate, status: 'planned', order: 0 });
const testWeek = (extra: PlannedSession[] = []): PlannedSession[] => [
  row('upper', 'tpl_upper_b', '2026-11-05', '2026-11-02'),
  row('hills', 'tpl_hill_intervals', '2026-11-07', '2026-11-02'),
  row('tempo', 'tpl_tempo_run', '2026-11-11', '2026-11-09'),
  ...extra,
];
// The same week without the hill intervals of Saturday, so the leg day can go to a later day.
const withRoom = (extra: PlannedSession[] = []) => testWeek(extra).filter((s) => s.id !== 'hills');
const afterTest = (extra: PlannedSession[] = []) => computeAdvice({
  logs: [testLog], plannedSessions: testWeek(extra), templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-04',
});

describe('symptom D: contradicting advice after a hard test', () => {
  it('the test run with a lot of standing still gets a new attempt (TEST-RETRY)', () => {
    const retry = afterTest().find((a) => a.ruleId === 'TEST-RETRY');
    expect(retry?.relatedLogId).toBe('log-test');
    expect(retry?.title).toBe('Nieuwe testpoging op za 7 november');
  });

  it('symptom D: no HARD-THEN-SPACE after a test run with effort 9', () => {
    // A test is meant to be hard and has its own rest, so the general advice after a hard session must stay away.
    expect(afterTest().map((a) => a.ruleId)).not.toContain('HARD-THEN-SPACE');
  });

  it('symptom D: one voice per log, without a heavy leg day tomorrow', () => {
    const ids = afterTest().map((a) => a.relatedLogId).filter(Boolean);
    expect(ids).toEqual([...new Set(ids)]);
  });

  it('symptom D: one voice per log, with a heavy leg day today ("rustig houden" beside a new test attempt)', () => {
    // Two pieces of advice about the same log would contradict each other.
    const advice = afterTest([row('legs', 'tpl_lower_a', '2026-11-04', '2026-11-02')]);
    expect(advice.filter((a) => a.relatedLogId === 'log-test').map((a) => a.ruleId)).toHaveLength(1);
  });

  it('no HARD-THEN-SPACE either after a race with effort 9; an ordinary hard run does get it', () => {
    const race: SessionLog = { ...testLog, id: 'log-race', templateId: 'tpl_race', bestEffort: undefined } as SessionLog;
    const run: SessionLog = { ...testLog, id: 'log-run', templateId: 'tpl_easy_run', bestEffort: undefined } as SessionLog;
    const legsToday = withRoom([row('legs', 'tpl_lower_a', '2026-11-04', '2026-11-02')]);
    const advise = (log: SessionLog) => computeAdvice({
      logs: [log], plannedSessions: legsToday, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-04',
    }).map((a) => a.ruleId);
    expect(advise(race)).not.toContain('HARD-THEN-SPACE');
    expect(advise(run)).toContain('HARD-THEN-SPACE');
  });

  it('a hard run earlier on the day of the test: the test is the newest hard log, so no HARD-THEN-SPACE', () => {
    const morningRun: SessionLog = { ...testLog, id: 'log-morning', templateId: 'tpl_easy_run', completedAt: '2026-11-03T07:00:00Z', bestEffort: undefined } as SessionLog;
    for (const asOf of ['2026-11-03', '2026-11-04']) {
      const advice = computeAdvice({
        logs: [morningRun, testLog], plannedSessions: testWeek([row('legs', 'tpl_lower_a', '2026-11-04', '2026-11-02')]), templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf,
      });
      expect(advice.map((a) => a.ruleId)).not.toContain('HARD-THEN-SPACE');
    }
    // The other way round, with the run after the test, the run is the latest hard log and the rule does apply.
    const eveningRun: SessionLog = { ...morningRun, id: 'log-evening', completedAt: '2026-11-03T18:00:00Z' } as SessionLog;
    const later = computeAdvice({
      logs: [testLog, eveningRun], plannedSessions: withRoom([row('legs', 'tpl_lower_a', '2026-11-04', '2026-11-02')]), templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-04',
    });
    expect(later.find((a) => a.ruleId === 'HARD-THEN-SPACE')?.relatedLogId).toBe('log-evening');
  });

  it('the boundary day: the day after the test itself (effort 9) and the day after that, never two voices for the test', () => {
    for (const asOf of ['2026-11-03', '2026-11-04', '2026-11-05']) {
      const advice = computeAdvice({
        logs: [testLog], plannedSessions: testWeek([row('legs', 'tpl_lower_a', asOf, '2026-11-02')]), templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf,
      });
      expect(advice.map((a) => a.ruleId)).not.toContain('HARD-THEN-SPACE');
      expect(advice.filter((a) => a.relatedLogId === 'log-test').length).toBeLessThanOrEqual(1);
    }
  });
});
