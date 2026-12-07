// ASCEND: de mijlpalen rekenen ook met een grote historie snel genoeg voor het pad van Gedaan (Warden fase 4, punt A).
// Nagemaakte historie: 1500 krachttrainingen over ruim acht jaar en 1800 wegingen.
import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../models/training';
import type { WeightEntry } from '../models/metrics';
import { addDays } from '../utils/dates';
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
  // Wegingen door elkaar, zoals een import ze kan geven.
  const weights: WeightEntry[] = Array.from({ length: 1800 }, (_, i) => ({ date: addDays(START, (i * 7919) % 3200), kg: 75 + (i % 10), source: 'manual' }));
  return { logs, weights };
}

describe('de mijlpalen met een grote historie', () => {
  it('rekent 1500 trainingen met 1800 wegingen ruim binnen de tijd van Gedaan', () => {
    const { logs, weights } = bigHistory();
    const input = { logs, weights, figure: 'man' as const, today: TODAY };
    reachedMilestones(input);
    const t0 = performance.now();
    const rows = reachedMilestones(input);
    const ms = performance.now() - t0;
    expect(rows.length).toBeGreaterThan(5);
    // Was 837 ms voor twee rondes; de grens is ruim voor een trage testmachine.
    expect(ms).toBeLessThan(300);
  });

  it('zoekt een weging binair en geeft hetzelfde als de oude lus', () => {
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

  it('newMilestoneRows met een lijst die al alles heeft geeft niets', () => {
    const { logs, weights } = bigHistory();
    const input = { logs, weights, figure: 'man' as const, today: TODAY };
    expect(newMilestoneRows(reachedMilestones(input), input)).toEqual([]);
  });
});
