// The milestones are calculated when a training is finished, so a large history has to stay fast. Made up: 1500
// strength trainings over more than eight years and 1800 weighings.
import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../../models/training';
import type { WeightEntry } from '../../../models/metrics';
import { addDays } from '../../../utils/dates';
import { bodyKgOn, newMilestoneRows, reachedMilestones, weightLookup } from './strengthMilestones';

const START = '2018-01-01';
const TODAY = '2026-12-06';

function bigHistory(): { logs: SessionLog[]; weights: WeightEntry[] } {
  const logs: SessionLog[] = [];
  for (let i = 0; i < 1500; i++) {
    const date = addDays(START, i * 2);
    const kg = 40 + Math.floor(i / 10);
    logs.push({
      id: `perf-${i}`, templateId: 'kracht-a', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual',
      strengthData: ['back-squat', 'bench-press', 'deadlift', 'overhead-press', 'barbell-row', 'pull-up', 'leg-press'].map((id, k) => ({
        exerciseId: id, exerciseName: id, sets: [1, 2, 3].map(() => (id === 'pull-up' ? { reps: 3 + (i % 8) } : { reps: 5, weightKg: kg + k * 5 })),
      })),
    } as SessionLog);
  }
  // Weighings in a mixed order, as an import can give them.
  const weights: WeightEntry[] = Array.from({ length: 1800 }, (_, i) => ({ date: addDays(START, (i * 7919) % 3200), kg: 75 + (i % 10), source: 'manual' }));
  return { logs, weights };
}

describe('the milestones with a large history', () => {
  it('calculates 1500 trainings with 1800 weigh-ins well within the time of Gedaan', () => {
    const { logs, weights } = bigHistory();
    const input = { logs, weights, figure: 'man' as const, today: TODAY };
    reachedMilestones(input);
    const t0 = performance.now();
    const rows = reachedMilestones(input);
    const ms = performance.now() - t0;
    expect(rows.length).toBeGreaterThan(5);
    // The limit is wide, for a slow test machine.
    expect(ms).toBeLessThan(300);
  });

  it('searches a weigh-in by binary search and gives the same as the old loop', () => {
    const { weights } = bigHistory();
    const look = weightLookup(weights);
    const slow = (date: string) => {
      let before: WeightEntry | undefined;
      let after: WeightEntry | undefined;
      for (const w of weights) {
        if (w.date <= date) { if (!before || w.date >= before.date) before = w; } else if (!after || w.date < after.date) after = w;
      }
      return (before ?? after)?.kg;
    };
    for (let d = 0; d < 3300; d += 13) {
      const date = addDays('2017-12-01', d);
      expect(look(date), date).toBe(slow(date));
      expect(bodyKgOn(date, weights), date).toBe(slow(date));
    }
  });

  it('newMilestoneRows with a list that already has everything gives nothing', () => {
    const { logs, weights } = bigHistory();
    const input = { logs, weights, figure: 'man' as const, today: TODAY };
    expect(newMilestoneRows(reachedMilestones(input), input)).toEqual([]);
  });
});
