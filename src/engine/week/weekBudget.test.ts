import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import {
  belowGuideline, budgetFor, budgetText, countedDetail, recentAverage, resolveWeekBudget, strengthCount, weekProgress,
  type CountOptions,
} from './weekBudget';

const OPTS: CountOptions = { doubleHard: true };
// A Monday.
const WEEK = '2026-10-26';

function log(id: string, date: string, over: Partial<SessionLog> = {}): SessionLog {
  return { id, templateId: 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual', ...over } as SessionLog;
}

describe('countedDetail', () => {
  it('counts an easy training as moderate', () => {
    expect(countedDetail(log('a', WEEK), OPTS)).toEqual({ duration: 40, counted: 40, hard: 0 });
  });

  it('counts a hard training double by your own RPE', () => {
    expect(countedDetail(log('a', WEEK, { rpe: 8, durationMinutes: 30 }), OPTS)).toEqual({ duration: 30, counted: 60, hard: 30 });
  });

  it('counts a hard training single when you set it that way', () => {
    expect(countedDetail(log('a', WEEK, { rpe: 8, durationMinutes: 30 }), { doubleHard: false }).counted).toBe(30);
  });

  it('reads without RPE how heavy the training was meant to be', () => {
    const hard = { doubleHard: true, intendedRpe: () => 8 };
    const easy = { doubleHard: true, intendedRpe: () => 4 };
    expect(countedDetail(log('a', WEEK, { durationMinutes: 35 }), hard).counted).toBe(70);
    expect(countedDetail(log('a', WEEK, { durationMinutes: 35 }), easy).counted).toBe(35);
  });

  it('does not count strength, recovery and an empty duration in the minutes', () => {
    expect(countedDetail(log('a', WEEK, { type: 'strength' }), OPTS).counted).toBe(0);
    expect(countedDetail(log('b', WEEK, { type: 'recovery' }), OPTS).counted).toBe(0);
    expect(countedDetail(log('c', WEEK, { durationMinutes: 0 }), OPTS).counted).toBe(0);
  });
});

describe('strengthCount', () => {
  it('counts strength trainings of this week as times, and not the minimum variant', () => {
    const logs = [
      log('a', '2026-10-27', { type: 'strength' }),
      log('b', '2026-10-29', { type: 'strength', variant: 'minimum' }),
      log('c', '2026-10-30', { type: 'strength' }),
      log('d', '2026-10-20', { type: 'strength' }),
      log('e', '2026-11-02', { type: 'strength' }),
    ];
    expect(strengthCount(logs, WEEK)).toBe(2);
  });
});

describe('the day of a log (engine/logDay.ts)', () => {
  // A training from MacroFactor that started on Sunday evening belongs to the planned training of Monday.
  const planned = new Map([['p1', { scheduledDate: '2026-11-02' }]]);
  const late = log('late', '2026-11-01', { type: 'strength', source: 'macrofactor', plannedSessionId: 'p1' });

  it('counts a log on the day of its planned training', () => {
    expect(strengthCount([late], WEEK)).toBe(1);
    expect(strengthCount([late], WEEK, planned)).toBe(0);
    expect(strengthCount([late], '2026-11-02', planned)).toBe(1);
  });

  it('counts the minutes in the same week as Week', () => {
    const run = log('run', '2026-11-01', { source: 'macrofactor', plannedSessionId: 'p1' });
    const budget = { minutes: 150, strength: 2 };
    expect(weekProgress([run], WEEK, budget, { ...OPTS, plannedById: planned }).minutes).toBe(0);
    expect(weekProgress([run], '2026-11-02', budget, { ...OPTS, plannedById: planned }).minutes).toBe(40);
  });
});

describe('weekProgress', () => {
  it('counts minutes and strength apart', () => {
    const logs = [
      log('run', '2026-10-27'),
      log('hill', '2026-10-29', { rpe: 8, durationMinutes: 30 }),
      log('gym', '2026-10-28', { type: 'strength', durationMinutes: 60 }),
      log('old', '2026-10-20', { durationMinutes: 200 }),
    ];
    const p = weekProgress(logs, WEEK, { minutes: 150, strength: 2 }, OPTS);
    expect(p).toMatchObject({ minutes: 100, target: 150, strengthDone: 1, strengthTarget: 2, remaining: 50 });
    expect(p.fraction).toBeCloseTo(100 / 150);
    expect(p.items.map((i) => i.log.id)).toEqual(['run', 'gym', 'hill']);
  });

  it('gives an empty week when there is nothing', () => {
    expect(weekProgress([], WEEK, { minutes: 150, strength: 2 }, OPTS)).toMatchObject({ minutes: 0, strengthDone: 0, fraction: 0, remaining: 150, items: [] });
  });

  it('leaves the ring full above the budget', () => {
    const p = weekProgress([log('a', '2026-10-27', { durationMinutes: 200 })], WEEK, { minutes: 150, strength: 2 }, OPTS);
    expect(p.fraction).toBe(1);
    expect(p.remaining).toBe(0);
  });
});

describe('recentAverage', () => {
  it('calculates the average of the four weeks before', () => {
    const logs = [log('a', '2026-10-20', { durationMinutes: 80 }), log('b', '2026-10-13', { durationMinutes: 120 }), log('now', '2026-10-27', { durationMinutes: 500 })];
    expect(recentAverage(logs, WEEK, OPTS)).toBe(50);
  });

  it('gives nothing without history', () => {
    expect(recentAverage([], WEEK, OPTS)).toBeUndefined();
  });
});

describe('budgetFor', () => {
  it('gives the advice values per direction', () => {
    expect(budgetFor('maintain')).toEqual({ minutes: 150, strength: 2, light: false });
    expect(budgetFor('easy')).toEqual({ minutes: 90, strength: 1, light: false });
    expect(budgetFor('stronger')).toEqual({ minutes: 120, strength: 3, light: false });
  });

  it('builds Fitter worden up from your average and makes the fourth week light', () => {
    const weeks = [1, 2, 3, 4].map((week) => budgetFor('improve', { history: 100, wave: { week, light: week === 4 } }));
    expect(weeks.map((w) => w.minutes)).toEqual([100, 110, 120, 80]);
    expect(weeks.map((w) => w.light)).toEqual([false, false, false, true]);
  });

  it('lets Rustig aan follow no wave, and Fit blijven only a lighter fourth week', () => {
    expect(budgetFor('easy', { wave: { week: 4, light: true } }).minutes).toBe(90);
    expect(budgetFor('maintain', { wave: { week: 4, light: true } }).minutes).toBe(100);
    expect(budgetFor('maintain', { wave: { week: 3, light: false } }).minutes).toBe(150);
  });

  it('takes your own values as basis', () => {
    expect(budgetFor('easy', { choice: { minutes: 120, strength: 2, doubleHard: true } })).toEqual({ minutes: 120, strength: 2, light: false });
    const light = budgetFor('stronger', { choice: { minutes: 160, doubleHard: true }, wave: { week: 4, light: true } });
    expect(light.minutes).toBe(105);
  });

  it('stays under the ceiling of 300 minutes', () => {
    expect(budgetFor('improve', { history: 900, wave: { week: 3, light: false } }).minutes).toBe(300);
  });
});

describe('belowGuideline', () => {
  it('says below the guideline with less than 150 minutes or 2 times strength', () => {
    expect(belowGuideline({ minutes: 150, strength: 2 })).toBe(false);
    expect(belowGuideline({ minutes: 90, strength: 1 })).toBe(true);
    expect(belowGuideline({ minutes: 200, strength: 1 })).toBe(true);
  });
  it('checks only the minutes with strength off', () => {
    expect(belowGuideline({ minutes: 200, strength: 1 }, false)).toBe(false);
    expect(belowGuideline({ minutes: 90, strength: 1 }, false)).toBe(true);
  });
  it('budgetText names only the minutes with strength off', () => {
    expect(budgetText({ minutes: 150, strength: 2 })).toBe('150 min, 2\u00d7 kracht');
    expect(budgetText({ minutes: 150, strength: 2 }, false)).toBe('150 min');
  });
});

describe('resolveWeekBudget', () => {
  it('reads defensively and falls back to the advice', () => {
    expect(resolveWeekBudget(undefined)).toEqual({ doubleHard: true });
    expect(resolveWeekBudget({ minutes: 135, strength: 3, doubleHard: false })).toEqual({ minutes: 135, strength: 3, doubleHard: false });
    expect(resolveWeekBudget({ minutes: 5, strength: 9 })).toEqual({ doubleHard: true });
    expect(resolveWeekBudget({ minutes: 'veel', strength: 2.5 })).toEqual({ doubleHard: true });
    expect(resolveWeekBudget('rommel')).toEqual({ doubleHard: true });
  });
});
