// The day comes from `todayISO()` (local time), never from UTC. In winter 22:59 UTC is 23:59 in Amsterdam,
// still the day before the race; 23:00 UTC is 00:00 on the race day.
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { todayISO } from '../../utils/dates';
import { raceDayMoment } from './raceDay';

const goal = {
  id: 'g', name: '10 km', status: 'active', targetDate: '2027-03-06', kind: 'run_race',
  requirements: [{ kind: 'distance', discipline: 'running', target: { amount: 10, unit: 'km' } }],
  createdAt: '', updatedAt: '',
} as TrainingGoal;

afterEach(() => { vi.useRealTimers(); });

describe('a race around 00:00 Europe/Amsterdam', () => {
  it('at 23:59 it is still tomorrow', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-03-05T22:59:00.000Z'));
    expect(raceDayMoment([goal], todayISO())).toMatchObject({ phase: 'before', days: 1 });
  });

  it('at 00:00 it is race day', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-03-05T23:00:00.000Z'));
    expect(raceDayMoment([goal], todayISO())).toMatchObject({ phase: 'today', days: 0 });
  });

  it('at 00:00 the day after the review begins', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-03-06T23:00:00.000Z'));
    // A closed goal. An open one gets the row Afsluiten in that place (goalClosing.ts).
    expect(raceDayMoment([{ ...goal, status: 'completed' }], todayISO())).toMatchObject({ phase: 'after', days: -1 });
  });
});
