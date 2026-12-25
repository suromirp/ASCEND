import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { overFace, targetParts, targetText } from './forgeWorkout/rowText';
import type { WorkoutRow } from './forgeWorkout/workoutRow';

// The plan per set and the "Over" circle. Made-up sets.
const row = (target: WorkoutRow['target'], over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: 'r0', kind: 'work', target, done: false, ...over });

describe('targetParts', () => {
  it('splits the plan into weight and reps, and targetText joins them again', () => {
    const r = row({ weightKg: 27.5, repsLow: 7, repsHigh: 9, rir: 2 });
    expect(targetParts(r)).toEqual({ lead: '27,5 kg ×', reps: '7-9' });
    expect(targetText(r)).toBe('27,5 kg × 7-9');
  });
  it('to failure and open sets get a plus', () => {
    expect(targetParts(row({ weightKg: 30, repsLow: 7, repsHigh: 7, failure: true }))).toEqual({ lead: '30 kg ×', reps: '7+' });
    expect(targetParts(row({ weightKg: 25, repsLow: 11, repsHigh: 11, open: true, rir: 1 }))).toEqual({ lead: '25 kg ×', reps: '11+' });
  });
  it('without weight it says herh., timed and with a hold seconds', () => {
    expect(targetParts(row({ repsLow: 7, repsHigh: 9 }))).toEqual({ lead: '', reps: '7-9 herh.' });
    expect(targetText(row({ repsLow: 7, repsHigh: 9 }))).toBe('7-9 herh.');
    expect(targetParts(row({ repsLow: 1, repsHigh: 1, timedSec: 45 }))).toEqual({ lead: '', reps: '45 sec' });
    expect(targetParts(row({ weightKg: 5, repsLow: 1, repsHigh: 1, holdSec: 10 }))).toEqual({ lead: '5 kg ×', reps: '10 sec' });
  });
  it('with assistance it says assistance and never a minus', () => {
    const assisted = exerciseById('assisted-pull-up');
    if (!assisted) return;
    const { lead } = targetParts(row({ weightKg: -30, repsLow: 9, repsHigh: 11 }), assisted);
    expect(lead).not.toContain('-');
  });
});

describe('overFace', () => {
  const failure = row({ weightKg: 30, repsLow: 7, repsHigh: 7, failure: true, rir: 0 });
  it('is F with to failure as long as the value is 0, also if you filled in 0 yourself', () => {
    expect(overFace(failure, 0)).toBe('F');
  });
  it('an own number above 0 stays a number', () => {
    expect(overFace(failure, 1)).toBe('1');
    expect(overFace(failure, 3)).toBe('3');
  });
  it('an ordinary set always shows the number, 5 and higher as 5+', () => {
    const plain = row({ weightKg: 30, repsLow: 6, repsHigh: 8, rir: 0 });
    expect(overFace(plain, 0)).toBe('0');
    expect(overFace(plain, 2)).toBe('2');
    expect(overFace(plain, 6)).toBe('5+');
  });
  it('an open set with reserve shows the reserve', () => {
    expect(overFace(row({ weightKg: 25, repsLow: 7, repsHigh: 7, open: true, rir: 1 }), 1)).toBe('1');
  });
});
