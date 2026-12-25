import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUP_OPTIONS, readMuscleGroupLabel } from './bodyAreas';

describe('bodyAreas Romp', () => {
  it('names the trunk choice Romp and reads the old value Core as Romp', () => {
    expect(MUSCLE_GROUP_OPTIONS).toContain('Romp');
    expect(MUSCLE_GROUP_OPTIONS as readonly string[]).not.toContain('Core');
    expect(readMuscleGroupLabel('Core')).toBe('Romp');
    expect(readMuscleGroupLabel('Borst')).toBe('Borst');
  });
});
