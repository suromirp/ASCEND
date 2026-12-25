import { describe, it, expect } from 'vitest';
import { carryTargetTimeAnswers, computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { withTargetMinutes } from './goals';
import type { RaceBlock } from '../running/raceBlock';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { TrainingGoal } from '../../models/goals';

const templates: SessionTemplate[] = [
  { id: 'tpl_test_run', name: 'Testloop', type: 'cardio', sport: 'running', durationVariants: { full: 45 } },
];
// A made-up test of 5 km, 20 weeks before the race.
const test = (id: string, date: string, minutes: number): SessionLog => ({
  id, templateId: 'tpl_test_run', type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, rpe: 9, source: 'manual',
  cardioData: { durationMinutes: minutes, distanceKm: 5, source: 'manual' },
});
const race = (targetMinutes?: number): RaceBlock => ({ goalId: 'race', name: 'Hardloopwedstrijd', raceDate: '2027-03-06', blockStart: '2027-01-04', raceWeek: '2027-03-01', distanceKm: 10, targetMinutes });
const inputs = (overrides: Partial<AdviceInputs>): AdviceInputs => ({
  proposeTargetTime: true,
  logs: [], plannedSessions: [], templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-10-16', raceGoals: [race(47)], ...overrides,
});
const targetTime = (i: AdviceInputs) => computeAdvice(i).filter((a) => a.ruleId === 'TARGET-TIME');

describe('TARGET-TIME', () => {
  const logs = [test('t1', '2026-10-15', 29 + 5 / 60)];

  it('proposes a goal time inside the band when 47 minutes is out of reach, tied to the test log', () => {
    const [a] = targetTime(inputs({ logs }));
    expect(a.id).toBe('goaltime:race:47');
    expect(a.goalTargetTime?.goalId).toBe('race');
    expect(a.goalTargetTime!.minutes).toBeGreaterThanOrEqual(53);
    expect(a.goalTargetTime!.minutes).toBeLessThanOrEqual(55);
    expect(a.relatedLogId).toBe('t1');
    // No session changes, only the goal.
    expect(a.proposal).toBeUndefined();
    expect(a.title).toContain('47:00');
    expect(a.effect).toContain('Liever niet');
    expect(a.effect).toContain('past nu bij ongeveer 61 minuten');
    expect(a.effect).toMatch(/Rond .* haal je ongeveer \d+:\d{2}, bij gemiddelde groei\. Voor 47:00 heb je ongeveer \d+ (?:weken|week) nodig, er (?:zijn|is) er \d+\./);
    expect(a.effect).not.toContain('realistisch');
    // App texts have no long dashes.
    expect(`${a.title}${a.effect}${a.why}`).not.toMatch(/[–—]/);
  });

  it('names the goal time on the same clock as the card (47:45, not 48 minutes) and keeps the id on the whole minute', () => {
    const [a] = targetTime(inputs({ logs, raceGoals: [race(47.75)] }));
    expect(a.id).toBe('goaltime:race:48');
    expect(a.title).toContain('47:45');
    expect(a.title).not.toContain('48 minuten');
    expect(a.effect).toContain('Voor 47:45 heb je ongeveer');
    expect(a.effect).toContain('Met Liever niet blijft 47:45 staan');
  });

  it('the why does not pin the growth on one study, and says it is the middle of a band', () => {
    const [a] = targetTime(inputs({ logs }));
    expect(a.why).toContain('het midden van een band van 0,3 tot 0,8%');
    expect(a.why).toContain('niet uit één studie');
  });

  it('after Akkoord the proposed time fits: the same goal with that time is no longer asked about', () => {
    const [a] = targetTime(inputs({ logs }));
    const minutes = a.goalTargetTime!.minutes;
    expect(targetTime(inputs({ logs, raceGoals: [race(minutes)] }))).toEqual([]);
  });

  it('careful growth is said in the text and gives a slower proposal', () => {
    const [avg] = targetTime(inputs({ logs }));
    const [careful] = targetTime(inputs({ logs, goalGrowth: 'careful' }));
    expect(careful.effect).toContain('bij voorzichtige groei');
    expect(careful.goalTargetTime!.minutes).toBeGreaterThanOrEqual(avg.goalTargetTime!.minutes);
  });

  it('says nothing without a test, with a goal time inside the band, or without a goal time', () => {
    expect(targetTime(inputs({ logs: [] }))).toEqual([]);
    expect(targetTime(inputs({ logs, raceGoals: [race(53)] }))).toEqual([]);
    expect(targetTime(inputs({ logs, raceGoals: [race(undefined)] }))).toEqual([]);
    expect(targetTime(inputs({ logs, raceGoals: [] }))).toEqual([]);
  });

  it('is never asked again after Liever niet (or Akkoord) for the same goal time', () => {
    expect(targetTime(inputs({ logs, respondedIds: new Set(['goaltime:race:47']) }))).toEqual([]);
  });

  it('a newer test does not ask again after Liever niet: the goal stays the goal', () => {
    const later = [...logs, test('t2', '2026-12-31', 28.5)];
    expect(targetTime(inputs({ logs: later, asOf: '2027-01-01', respondedIds: new Set(['goaltime:race:47']) }))).toEqual([]);
  });

  it('a changed goal time is new: it may ask once more', () => {
    const [a] = targetTime(inputs({ logs, raceGoals: [race(46)], respondedIds: new Set(['goaltime:race:47']) }));
    expect(a.id).toBe('goaltime:race:46');
  });

  it('an old Liever niet (id with the test date) carries over once to the id with the goal time', () => {
    const old = { 'goaltime:race:2026-10-15': { at: '2026-10-16T08:00:00Z' } };
    const carried = carryTargetTimeAnswers(old, [{ id: 'race', updatedAt: '2026-09-17T00:00:00Z', targetMinutes: 47 }]);
    expect(Object.keys(carried ?? {})).toEqual(['goaltime:race:2026-10-15', 'goaltime:race:47']);
    expect(targetTime(inputs({ logs, respondedIds: new Set(Object.keys(carried ?? {})) }))).toEqual([]);
    // The goal changed after the answer: nothing is carried over, so it may ask once.
    expect(carryTargetTimeAnswers(old, [{ id: 'race', updatedAt: '2026-10-18T00:00:00Z', targetMinutes: 47 }])).toBeUndefined();
    // Another goal, or carried over already: nothing to do.
    expect(carryTargetTimeAnswers(old, [{ id: 'other', targetMinutes: 47 }])).toBeUndefined();
    expect(carryTargetTimeAnswers(carried ?? {}, [{ id: 'race', updatedAt: '2026-09-17T00:00:00Z', targetMinutes: 47 }])).toBeUndefined();
  });

  it('says nothing when "Doeltijd aanpassen voorstellen" is off', () => {
    expect(targetTime(inputs({ logs, proposeTargetTime: false }))).toEqual([]);
    // Off by default: the goal time is yours.
    expect(targetTime(inputs({ logs, proposeTargetTime: undefined }))).toEqual([]);
  });

  it('does not act on a test that came out clearly slower than the one before it', () => {
    const bad = [...logs, test('t2', '2026-12-31', 31.5)];
    // With the setting off the test counts, but a doubtful latest test is no ground for advice.
    expect(targetTime(inputs({ logs: bad, asOf: '2027-01-01', askDoubtTest: false }))).toEqual([]);
    // After "Telt mee" it counts and is still doubtful, so there is still no advice.
    expect(targetTime(inputs({ logs: bad, asOf: '2027-01-01', testJudgments: [{ logId: 't2', verdict: 'counts', date: '2027-01-01' }] }))).toEqual([]);
  });

  it('keeps reading the previous test while the slower one waits for an answer', () => {
    const bad = [...logs, test('t2', '2026-12-31', 31.5)];
    expect(targetTime(inputs({ logs: bad, asOf: '2027-01-01' })).map((a) => a.id)).toEqual(['goaltime:race:47']);
  });

  it('leaves a test you marked "Telt niet mee" out', () => {
    const slow = [test('t0', '2026-09-17', 31.5), ...logs];
    const judgments = [{ logId: 't1', verdict: 'ignore' as const, date: '2026-10-16' }];
    // Only the slower test is left, so that one speaks.
    expect(targetTime(inputs({ logs: slow, testJudgments: judgments })).map((a) => a.id)).toEqual(['goaltime:race:47']);
  });

  it('a goal far slower than the test is offered a sharper time', () => {
    const [a] = targetTime(inputs({ logs, raceGoals: [race(80)] }));
    expect(a.title).toContain('ruim langzamer');
    expect(a.goalTargetTime!.minutes).toBeLessThan(80);
  });
});

describe('TARGET-TIME says what it counts on', () => {
  const withEffort = (accepted?: boolean): SessionLog => ({
    ...test('t1', '2026-10-15', 36),
    cardioData: { durationMinutes: 36, distanceKm: 6, source: 'manual' },
    bestEffort: { km: 5, minutes: 27.25, wholeKm: 6, wholeMinutes: 36, ...(accepted ? { accepted } : {}) },
  } as SessionLog);

  it('names the whole run when the best 5 km does not count', () => {
    const plain: SessionLog = { ...test('t1', '2026-10-15', 36), cardioData: { durationMinutes: 36, distanceKm: 6, source: 'manual' } };
    const [a] = targetTime(inputs({ logs: [plain] }));
    expect(a.effect).toContain(': 6 km in 36:00 (hele loop).');
  });

  it('names the best 5 km when that counts', () => {
    const [a] = targetTime(inputs({ logs: [withEffort(true)], raceGoals: [race(40)] }));
    expect(a.effect).toContain(': snelste 5 km in 27:15');
  });

  it('gives no advice on a test whose best 5 km waits for Akkoord', () => {
    expect(targetTime(inputs({ logs: [withEffort(false)] }))).toEqual([]);
  });
});

describe('Akkoord sets the target time and nothing else', () => {
  const goal: TrainingGoal = {
    id: 'race', name: 'Hardloopwedstrijd', status: 'active', targetDate: '2027-03-06', createdAt: 'a', updatedAt: 'a',
    requirements: [
      { id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' },
      { id: 'r2', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 47, unit: 'min' }, discipline: 'running' },
    ],
  };
  it('changes the target time requirement only', () => {
    const next = withTargetMinutes(goal, 53, 'b');
    expect(next.requirements[1].target).toEqual({ amount: 53, unit: 'min' });
    expect(next.requirements[0]).toEqual(goal.requirements[0]);
    expect(next.targetDate).toBe('2027-03-06');
    expect(next.updatedAt).toBe('b');
    // The original is untouched.
    expect(goal.requirements[1].target?.amount).toBe(47);
  });
});

describe('Akkoord on a new goal time', () => {
  it('also changes the filled-in data, which goes before the demand', async () => {
    const { withTargetMinutes } = await import('./goals');
    const { goalDetailsOf } = await import('./goalLabels');
    const g = { id: 'r', name: '10 km', kind: 'run_race', details: { distanceKm: 10, targetMinutes: 47 }, requirements: [{ id: 'q', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 47, unit: 'min' } }] } as unknown as Parameters<typeof withTargetMinutes>[0];
    const next = withTargetMinutes(g, 50, '2026-10-14T12:00:00Z');
    expect(goalDetailsOf(next).targetMinutes).toBe(50);
    expect(next.requirements[0].target?.amount).toBe(50);
  });
});
