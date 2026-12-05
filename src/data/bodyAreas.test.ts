import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUP_OPTIONS, readMuscleGroupLabel } from './bodyAreas';

describe('bodyAreas Romp', () => {
  it('noemt de rompkeuze Romp en leest de oude waarde Core als Romp', () => {
    expect(MUSCLE_GROUP_OPTIONS).toContain('Romp');
    expect(MUSCLE_GROUP_OPTIONS as readonly string[]).not.toContain('Core');
    expect(readMuscleGroupLabel('Core')).toBe('Romp');
    expect(readMuscleGroupLabel('Borst')).toBe('Borst');
  });
});
