import { describe, expect, it } from 'vitest';
import { EXERCISES, exerciseById } from '../../../data/exercises';
import { newWarmState, noteWorked, warmthOf, warmupKind } from './warmup';

const ex = (id: string) => exerciseById(id)!;

describe('warmupKind: what is warm in this training', () => {
  it('the first heavy exercise of a body part gets the full build-up', () => {
    const s = newWarmState();
    expect(warmupKind(ex('back-squat'), s)).toBe('full');
    noteWorked(s, ex('back-squat'));
    // the upper body is still cold
    expect(warmupKind(ex('bench-press'), s)).toBe('full');
  });

  it('leg press after squat: the same pattern, muscles warm, one ramp-up set', () => {
    const s = newWarmState();
    noteWorked(s, ex('back-squat'));
    expect(warmupKind(ex('leg-press'), s)).toBe('ramp');
  });

  it('a new pattern on warm muscles (RDL after squat, row after bench press) gets a feeler set', () => {
    const legs = newWarmState();
    noteWorked(legs, ex('back-squat'));
    expect(warmupKind(ex('romanian-deadlift'), legs)).toBe('feel');
    const upper = newWarmState();
    noteWorked(upper, ex('bench-press'));
    expect(warmupKind(ex('barbell-row'), upper)).toBe('feel');
    expect(warmupKind(ex('overhead-press'), upper)).toBe('feel');
  });

  it('isolation on warm muscles gets nothing, on cold muscles a light set', () => {
    const s = newWarmState();
    expect(warmupKind(ex('pec-deck-fly'), s)).toBe('light');
    noteWorked(s, ex('bench-press'));
    expect(warmupKind(ex('pec-deck-fly'), s)).toBe('none');
    expect(warmupKind(ex('cable-fly'), s)).toBe('none');
  });

  it('helper muscles count for half: triceps after bench press is warm enough', () => {
    const s = newWarmState();
    noteWorked(s, ex('bench-press'));
    expect(warmthOf({ primary: ['triceps'] }, s)).toBeGreaterThanOrEqual(0.5);
  });

  it('isolation does not warm the body part, a compound exercise does', () => {
    const s = newWarmState();
    noteWorked(s, ex('lateral-raise'));
    expect(s.regions.size).toBe(0);
    expect(warmupKind(ex('bench-press'), s)).toBe('full');
  });
});

describe('noteWorked with warmed off', () => {
  it('a compound exercise without warm-up sets does not make the body part warm', () => {
    const s = newWarmState();
    noteWorked(s, ex('glute-bridge'), false);
    expect(s.regions.size).toBe(0);
    expect(warmupKind(ex('back-squat'), s)).toBe('full');
  });
});

describe('the exercise list', () => {
  it('flyes, pullover, straight-arm pulldown and Kelso shrug are isolation, face pull a shoulder isolation', () => {
    for (const id of ['cable-fly', 'pec-deck-fly', 'low-to-high-cable-fly', 'low-incline-dumbbell-fly', 'straight-arm-pulldown', 'dumbbell-pullover', 'kelso-shrug']) {
      expect(ex(id).pattern).toBe('isolation_upper');
    }
    expect(ex('face-pull').pattern).toBe('isolation_shoulder');
  });
  it('every exercise has a pattern', () => {
    expect(EXERCISES.every((e) => e.pattern.length > 0)).toBe(true);
  });
});
