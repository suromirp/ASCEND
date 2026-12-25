import { describe, expect, it } from 'vitest';
import { resolveExerciseArt, showsDrawing, showsExerciseArt } from './exerciseArtSettings';

describe('resolveExerciseArt', () => {
  it('is by default on muscle map and drawing', () => {
    expect(resolveExerciseArt(undefined)).toBe('beide');
    expect(resolveExerciseArt({})).toBe('beide');
    expect(resolveExerciseArt({ exerciseArt: 'iets geks' })).toBe('beide');
    expect(resolveExerciseArt({ exerciseArt: 3 })).toBe('beide');
  });
  it('reads a valid choice', () => {
    expect(resolveExerciseArt({ exerciseArt: 'spierkaart' })).toBe('spierkaart');
    expect(resolveExerciseArt({ exerciseArt: 'uit' })).toBe('uit');
  });
  it('says what is shown', () => {
    expect(showsDrawing('beide')).toBe(true);
    expect(showsDrawing('spierkaart')).toBe(false);
    expect(showsExerciseArt('spierkaart')).toBe(true);
    expect(showsExerciseArt('uit')).toBe(false);
  });
});
