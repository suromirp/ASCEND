import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../../models/training';
import { addDays } from '../../../utils/dates';
import { directionWeeks } from './directionWeeks';

// Made up. TODAY is a Wednesday, MONDAY the start of its week.
const TODAY = '2027-03-03';
const MONDAY = '2027-03-01';
const log = (day: string, durationMinutes = 100): SessionLog => ({ id: day, templateId: 'run', type: 'cardio', sport: 'running', completedDate: day, completedAt: `${day}T10:00:00Z`, variant: 'full', durationMinutes, source: 'manual' }) as SessionLog;
const weeksAgo = (n: number, from = 0) => addDays(MONDAY, -7 * n + from);
const input = (over: Partial<Parameters<typeof directionWeeks>[0]> = {}) => ({ settings: { direction: 'maintain' }, goals: [], milestones: new Set<string>(), logs: [], templates: [], today: TODAY, ...over });

describe('the weeks of a direction', () => {
  it('gives the six weeks behind you and this one, the oldest first', () => {
    const logs = [...Array.from({ length: 10 }, (_, w) => log(weeksAgo(w + 1), 100 + w)), log(MONDAY, 40)];
    const d = directionWeeks(input({ logs }));
    expect(d?.weeks.map((w) => w.minutes)).toEqual([105, 104, 103, 102, 101, 100, 40]);
    expect(d).toMatchObject({ id: 'maintain', target: 150 });
  });

  it('leaves out a first week that began halfway, and keeps one that began on time', () => {
    expect(directionWeeks(input({ logs: [log(weeksAgo(2, 4)), log(weeksAgo(1))] }))?.weeks).toHaveLength(2);
    expect(directionWeeks(input({ logs: [log(weeksAgo(2, 2)), log(weeksAgo(1))] }))?.weeks).toHaveLength(3);
  });

  it('marks a week with a holiday or an illness, and no other', () => {
    const logs = [1, 2, 3, 4].map((w) => log(weeksAgo(w)));
    const d = directionWeeks(input({ logs, leave: [{ id: 'v', kind: 'no_training', startDate: weeksAgo(3, 5), endDate: weeksAgo(3, 6) }], illness: [{ id: 'z', kind: 'stomach', startDate: weeksAgo(1, 1), endDate: weeksAgo(1, 2) }] }));
    expect(d?.weeks.map((w) => w.off)).toEqual([false, true, false, true, false]);
    expect(directionWeeks(input({ logs, leave: [{ id: 'g', kind: 'no_gym', startDate: weeksAgo(3), endDate: weeksAgo(2) }] }))?.weeks.some((w) => w.off)).toBe(false);
  });

  it('a goal with a day has no week of its own', () => {
    expect(directionWeeks(input({ goals: [{ id: 'g', status: 'active', targetDate: '2027-07-25' }] as never }))).toBeUndefined();
  });
});
