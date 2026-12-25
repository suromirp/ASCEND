import { describe, expect, it } from 'vitest';
import { appendEvents, setCountEvent, unseenCount } from './forgeLogEvents';
import { cleanForgeLog } from './cleanForgeLog';
import type { WorkoutRow } from '../forgeWorkout/workoutRow';

const row: WorkoutRow = { id: 'bench:a1', kind: 'work', target: { repsLow: 8, repsHigh: 10 }, reps: 8, weightKg: 60, done: false };
const ex = { exerciseId: 'bench', name: 'Bankdrukken' };

describe('setCountEvent', () => {
  it('makes an event for an added set with its state', () => {
    const ev = setCountEvent('toegevoegd', ex, row, '4', 1000, 'e1');
    expect(ev).toMatchObject({ kind: 'toegevoegd', set: '4', to: { kg: 60, reps: 8 } });
  });
  it('makes an event for a removed set, without state', () => {
    const ev = setCountEvent('weggehaald', ex, row, '3', 1000, 'e2');
    expect(ev.to).toBeUndefined();
  });
  it('stays after saving and reading, and gives no dot on the button', () => {
    const log = appendEvents([], [setCountEvent('weggehaald', ex, row, '3', 1000, 'e2')]);
    expect(cleanForgeLog(JSON.parse(JSON.stringify(log)))).toHaveLength(1);
    expect(unseenCount(log, 0, [])).toBe(0);
  });
});
